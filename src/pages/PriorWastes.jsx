import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../supabase'
import Sidebar from './Sidebar.jsx'
import './PriorWastes.css'

const PERIODS = [['week', '7 days'], ['month', '30 days'], ['quarter', '90 days'], ['year', '365 days']]
const COLORS = ['#4f936b', '#a8c98c', '#e6c77a', '#d9a16a']
function Bars({ rows, unit = '%' }) {
  const max = Math.max(1, ...rows.map(([, value]) => value))
  if (!rows.length) return <p>No activity recorded for this period.</p>
  return <ul className="pw-bars">{rows.map(([name, value], index) => <li key={name}>
    <span className="pw-bar-name">{name}</span>
    <span className="pw-bar-track"><span style={{ width: `${value / max * 100}%`, background: COLORS[index % COLORS.length] }} /></span>
    <strong>{value}{unit}</strong>
  </li>)}</ul>
}
export default function PriorWastes() {
  const navigate = useNavigate()
  const owner = useSession()?.user?.id
  const [period, setPeriod] = useState('month')
  const [summary, setSummary] = useState(null)
  const [history, setHistory] = useState(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      api(`inventory/summary/?period=${period}`, { signal: controller.signal }),
      api(`inventory/history/?page=${page}`, { signal: controller.signal }),
    ]).then(([data, events]) => {
      if (!controller.signal.aborted) { setSummary(data); setHistory(events); setError('') }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [owner, period, page, reload])
  const topWaste = summary?.waste[0]?.[0]
  return <div className="dash-shell"><Sidebar /><main className="insights-page">
    <header className="pw-heading"><div><h1>Prior wastes</h1><p>Understand your habits, waste less, save more.</p></div>
      <div className="pw-periods" role="group" aria-label="Time period">{PERIODS.map(([key, label]) => <button type="button" key={key} aria-pressed={period === key} className={period === key ? 'is-active' : ''} onClick={() => { setPeriod(key); setSummary(null) }}>{label}</button>)}</div>
    </header>
    <p className="pw-sample">Quantities count grocery units, such as cartons or bags, rather than pounds. Periods include today and use UTC dates. Tracking begins when history is enabled; earlier purchases and outcomes are unavailable.</p>
    {error && <p role="alert">{error} <button onClick={() => setReload(value => value + 1)}>Retry</button></p>}
    {!summary && !error && <p role="status">Loading your history…</p>}
    {summary && <>
      {!summary.has_history && <p role="status">No activity in this period. Add groceries or mark an item Used or Tossed to start tracking.</p>}
      <section className="pw-hero" aria-label="Summary"><div className="pw-hero-text">
        <span className="pw-kicker">Food wasted in the last {PERIODS.find(([key]) => key === period)[1]}</span>
        <div className="pw-big">{summary.tossed} <small>units</small></div>
        <p>{summary.wasted_share === null ? 'No Used/Tossed outcomes recorded yet.' : `${summary.wasted_share}% of units marked Used or Tossed were wasted.`}</p>
        <p>{summary.change === null ? 'No previous-period waste baseline available.' : `${Math.abs(summary.change)}% ${summary.change <= 0 ? 'less' : 'more'} waste than the previous equal-length period.`}</p>
      </div><div className="pw-hero-split"><div className="pw-split-legend"><span>Eaten <strong>{summary.used} units</strong></span><span>Wasted <strong>{summary.tossed} units</strong></span></div></div></section>
      <section className="pw-kpis" aria-label="Key numbers"><article><span>Units purchased</span><strong>{summary.purchased}</strong></article><article><span>Units used</span><strong>{summary.used}</strong></article><article><span>Biggest source of waste</span><strong>{topWaste || 'No waste recorded'}</strong></article></section>
      <div className="pw-columns"><section className="pw-card"><h2>Where waste comes from</h2><p>Share of wasted units by category</p><Bars rows={summary.waste} /></section><section className="pw-card"><h2>What you buy</h2><p>Share of recorded purchased units by category</p><Bars rows={summary.bought} /></section></div>
      <section className="pw-card"><h2>Most frequently bought</h2><p>Recorded units purchased</p><Bars rows={summary.frequent} unit=" units" /></section>
    </>}
    <section className="pw-card"><h2>Your grocery history</h2><p>All recorded activity, newest first.</p>
      {history?.results.length === 0 && <p>No history recorded yet.</p>}
      {history && <><ul>{history.results.map(event => <li key={event.id}>{event.name} · {event.outcome} · {event.quantity} units · {event.category} · {new Date(event.occurred_at).toLocaleString()} (purchased {event.purchase_date})</li>)}</ul>
        <div className="pw-act-buttons"><button disabled={page === 1} onClick={() => { setHistory(null); setPage(value => value - 1) }}>Previous</button><span>Page {page}</span><button disabled={!history.next} onClick={() => { setHistory(null); setPage(value => value + 1) }}>Next</button></div></>}
    </section>
    <section className="pw-act"><div><h2>Waste less next week</h2><p>{topWaste ? `Try using your ${topWaste.toLowerCase()} items first.` : 'Cook what expires first and plan your next grocery trip.'}</p></div><div className="pw-act-buttons"><button onClick={() => navigate('/recipes')}>Cook what expires first</button><button className="is-ghost" onClick={() => navigate('/shoppinglist')}>Plan a smarter list</button></div></section>
  </main></div>
}
