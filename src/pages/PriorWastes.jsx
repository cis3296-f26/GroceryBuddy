import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSession } from '../supabase'
import { useHistoryResource } from '../use-history-resource'
import Sidebar from './Sidebar.jsx'
import './PriorWastes.css'

const PERIODS = [['week', '7 days'], ['month', '30 days'], ['quarter', '90 days'], ['year', '365 days']]
const COLORS = ['#4f936b', '#a8c98c', '#e6c77a', '#d9a16a']
const OUTCOMES = { purchased: 'Purchased', used: 'Used', tossed: 'Tossed', removed: 'Removed' }
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

function Bars({ rows, unit = '%' }) {
  const max = Math.max(1, ...rows.map(([, value]) => value))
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
  const [page, setPage] = useState(1)
  const summaryState = useHistoryResource(owner, `inventory/summary/?period=${period}`)
  const historyState = useHistoryResource(owner, `inventory/history/?page=${page}`)
  const summary = summaryState.data
  const history = historyState.data
  const topWaste = summary?.waste[0]?.[0]
  const busy = summaryState.loading || historyState.loading
  const error = summaryState.error || historyState.error
  const hasActivity = summary?.has_history

  function refresh() { summaryState.refresh(); historyState.refresh() }

  return <div className="dash-shell"><Sidebar /><main className="insights-page app-page">
    <header className="pw-heading app-page-header">
      <div><h1>Prior wastes</h1><p>A little insight into what you buy, use, and toss.</p></div>
      <button type="button" className="app-button app-button-secondary" disabled={busy} onClick={refresh}>{busy ? 'Updating…' : 'Refresh'}</button>
    </header>
    <div className="pw-toolbar">
      <div className="pw-periods" role="group" aria-label="Time period">{PERIODS.map(([key, label]) => <button type="button" key={key} aria-pressed={period === key} className={period === key ? 'is-active' : ''} onClick={() => setPeriod(key)}>{label}</button>)}</div>
      <span className="pw-note">Quantities in grocery units · Periods use UTC</span>
    </div>
    {error && <div role="alert" className="app-notice app-notice-error">{error} <button className="app-button app-button-secondary" onClick={refresh} disabled={busy}>Try again</button></div>}
    {!summary && !summaryState.error && <div className="pw-loading" role="status">Loading your activity…</div>}
    {summary && !hasActivity && <section className="pw-empty-state">
      <span className="pw-empty-icon" aria-hidden="true">↗</span>
      <h2>Your next grocery run starts the story</h2>
      <p>No activity in these {PERIODS.find(([key]) => key === period)[1]}. Add groceries, then mark them Used or Tossed to see your habits here.</p>
      <button className="app-button" onClick={() => navigate('/dashboard', { state: { openEditor: true } })}>Add groceries</button>
    </section>}
    {summary && hasActivity && <>
      <section className="pw-hero" aria-label="Summary"><div className="pw-hero-text">
        <span className="pw-kicker">Food wasted · Last {PERIODS.find(([key]) => key === period)[1]}</span>
        <div className="pw-big">{summary.tossed} <small>{summary.tossed === 1 ? 'unit' : 'units'}</small></div>
        <p>{summary.wasted_share === null ? 'Mark groceries Used or Tossed to start measuring waste.' : `${summary.wasted_share}% of completed groceries were tossed.`}</p>
        {summary.change !== null && <span className={`pw-trend ${summary.change <= 0 ? 'pw-trend--good' : 'pw-trend--bad'}`}>{Math.abs(summary.change)}% {summary.change <= 0 ? 'less' : 'more'} waste than the previous period</span>}
      </div><div className="pw-hero-split">
        {summary.wasted_share !== null && <div className="pw-split-bar" role="img" aria-label={`${summary.used} units used, ${summary.tossed} units tossed`}><span className="pw-split-eaten" style={{ width: `${100 - summary.wasted_share}%` }} /><span className="pw-split-wasted" style={{ width: `${summary.wasted_share}%` }} /></div>}
        <div className="pw-split-legend"><span><i className="pw-dot pw-dot--eaten" />Used <strong>{summary.used}</strong></span><span><i className="pw-dot pw-dot--wasted" />Tossed <strong>{summary.tossed}</strong></span></div>
      </div></section>
      <section className="pw-kpis" aria-label="Key numbers"><article><span>Units purchased</span><strong>{summary.purchased}</strong></article><article><span>Units used</span><strong>{summary.used}</strong></article><article><span>Biggest source of waste</span><strong>{topWaste || '—'}</strong></article></section>
      {(summary.waste.length > 0 || summary.bought.length > 0) && <div className="pw-columns">
        {summary.waste.length > 0 && <section className="pw-card"><h2>Where waste comes from</h2><p>Share of tossed units by category</p><Bars rows={summary.waste} /></section>}
        {summary.bought.length > 0 && <section className="pw-card"><h2>What you buy</h2><p>Share of purchased units by category</p><Bars rows={summary.bought} /></section>}
      </div>}
      {summary.frequent.length > 0 && <section className="pw-card"><h2>Your regulars</h2><p>Most purchased groceries in this period</p><Bars rows={summary.frequent} unit=" units" /></section>}
    </>}
    <section className="pw-card pw-history" aria-labelledby="history-title">
      <div className="pw-history-heading"><div><h2 id="history-title">Grocery history</h2><p>Your activity across all periods, newest first.</p></div>{history?.count > 0 && <span className="pw-count">{history.count} {history.count === 1 ? 'entry' : 'entries'}</span>}</div>
      {!history && !historyState.error && <p role="status" className="pw-loading">Loading history…</p>}
      {history?.count === 0 && <div className="pw-history-empty"><span aria-hidden="true">≡</span><p>New purchases and Used or Tossed items will appear here.</p></div>}
      {history && history.count > 0 && <>
        <div className="pw-table-scroll"><table className="pw-table"><caption className="sr-only">Grocery activity</caption><thead><tr><th scope="col">Grocery</th><th scope="col">Activity</th><th scope="col">Quantity</th><th scope="col">Date</th></tr></thead><tbody>
          {history.results.map(event => <tr key={event.id}><td><strong>{event.name}</strong><small>{event.category}</small></td><td><span className={`pw-outcome pw-outcome--${event.outcome}`}>{OUTCOMES[event.outcome] || event.outcome}</span></td><td>{event.quantity}</td><td><time dateTime={event.occurred_at} title={new Date(event.occurred_at).toLocaleString()}>{dateFormat.format(new Date(event.occurred_at))}</time></td></tr>)}
        </tbody></table></div>
        {history.count > 25 && <nav className="pw-pagination" aria-label="History pages"><span>Page {page} of {Math.ceil(history.count / 25)}</span><div><button type="button" className="app-button app-button-secondary" disabled={page === 1 || historyState.loading} onClick={() => setPage(value => value - 1)}>← Previous</button><button type="button" className="app-button app-button-secondary" disabled={!history.next || historyState.loading} onClick={() => setPage(value => value + 1)}>Next →</button></div></nav>}
      </>}
    </section>
    {hasActivity && <section className="pw-act"><div><h2>Make the most of your groceries</h2><p>{topWaste ? `Try using your ${topWaste.toLowerCase()} items first.` : 'Plan your next meal around what you already have.'}</p></div><div className="pw-act-buttons"><button onClick={() => navigate('/recipes')}>Find recipe ideas</button><button className="is-ghost" onClick={() => navigate('/shoppinglist')}>Plan your list</button></div></section>}
  </main></div>
}
