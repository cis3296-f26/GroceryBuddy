import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { supabase, useSession } from '../supabase'
import { api } from '../api'
import { CATEGORIES, freshness } from '../data/dashboardItems'
import GroceryForm from './GroceryForm'
import Sidebar from './Sidebar'
import '../App.css'
import './Dashboard.css'

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function Dashboard() {
  const { state } = useLocation()
  const session = useSession()
  const meta = session?.user?.user_metadata
  const name = state?.answers?.name || (meta?.full_name || meta?.name || '').split(' ')[0]
  const owner = session?.user?.id
  const [inventory, setInventory] = useState({ items: [], loading: true, error: '' })
  const [reload, setReload] = useState(0)
  const [query, setQuery] = useState('')
  const [editor, setEditor] = useState(state?.openEditor ? { item: null } : null)
  const [busyId, setBusyId] = useState(null)
  const [actionError, setActionError] = useState('')
  const [finish, setFinish] = useState(null)
  const [finishQuantity, setFinishQuantity] = useState('1')
  const finishRequest = useRef(null)

  function openFinish(item, outcome) {
    setActionError('')
    setFinish({ item, outcome })
    setFinishQuantity(String(item.quantity))
    finishRequest.current = null
  }
  const editorRef = useRef(null)
  const { items, loading, error } = inventory


  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    api('inventory/items/', { signal: controller.signal }).then(items => {
      if (!Array.isArray(items)) throw new Error('The grocery service returned an invalid response.')
      if (!controller.signal.aborted) setInventory({ items, loading: false, error: '' })
    }).catch(error => {
      if (!controller.signal.aborted) setInventory(previous => ({ ...previous, loading: false, error: error.message }))
    })
    return () => controller.abort()
  }, [owner, reload])

  useEffect(() => {
    if (editor) editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [editor])

  function retry() {
    setInventory(previous => ({ ...previous, loading: true, error: '' }))
    setReload(value => value + 1)
  }

  async function save(payload) {
    const item = editor.item
    const saved = await api(item ? `inventory/items/${item.id}/` : 'inventory/items/', {
      method: item ? 'PATCH' : 'POST', body: payload,
    })
    setInventory(previous => ({ ...previous, items: item
      ? previous.items.map(existing => existing.id === saved.id ? saved : existing)
      : [...previous.items, saved] }))
    setEditor(null)
  }

  async function completeItem(event) {
    event.preventDefault()
    const { item, outcome } = finish
    const quantity = Number(finishQuantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) {
      setActionError('Enter a whole quantity within the amount remaining.')
      return
    }
    setBusyId(item.id)
    setActionError('')
    const signature = `${item.id}:${outcome}:${quantity}`
    if (finishRequest.current?.signature !== signature) {
      finishRequest.current = { signature, request_id: crypto.randomUUID() }
    }
    try {
      await api(`inventory/items/${item.id}/finish/`, { method: 'POST', body: {
        outcome, quantity, request_id: finishRequest.current.request_id,
      } })
      setFinish(null)
      retry()
    } catch (error) { setActionError(error.message) }
    finally { setBusyId(null) }
  }

  async function signOut() {
    setActionError('')
    const { error } = await supabase.auth.signOut()
    if (error) setActionError('Could not sign out. Please try again.')
  }

  const available = items.filter(item => item.quantity > 0)
  const visible = available.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase()))
  const todayCount = available.filter(item => freshness(item) === 'useToday').length

  return <div className="dash-shell">
    <Sidebar setEditor={setEditor} signOut={signOut} addActive={Boolean(editor && !editor.item)} />

    <main className="dash-main">
      <div className="dash-top">
        <div>
          <h1 className="dash-title">{greeting()}{name ? `, ${name}` : ''}</h1>
          <p className="dash-subtitle">{loading ? 'Loading your groceries…' : error ? 'Your grocery inventory could not be loaded.' : `${todayCount} ${todayCount === 1 ? 'item needs' : 'items need'} you today.`}</p>
        </div>
        <div className="dash-tools">
          <input className="dash-search" type="search" placeholder="Search your fridge" aria-label="Search your fridge"
            value={query} onChange={event => setQuery(event.target.value)} />
          <button type="button" className="dash-add" onClick={() => setEditor({ item: null })}>Add item</button>
        </div>
      </div>
      {loading && <p role="status">Loading groceries…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={retry}>Retry</button></p>}
      {actionError && <p role="alert">{actionError}</p>}
      {finish && <div className="delete-modal-overlay"><form className="delete-modal" role="dialog" aria-modal="true" aria-label={`Mark ${finish.item.name} ${finish.outcome}`} onSubmit={completeItem}>
        <h2>Mark {finish.item.name} {finish.outcome}</h2>
        <label>Quantity (of {finish.item.quantity}) <input autoFocus type="number" min="1" max={finish.item.quantity} step="1" value={finishQuantity} disabled={busyId !== null} onChange={event => setFinishQuantity(event.target.value)} /></label>
        {actionError && <p role="alert">{actionError}</p>}
        <button type="button" disabled={busyId !== null} onClick={() => setFinish(null)}>Cancel</button>
        <button type="submit" disabled={busyId !== null}>{busyId !== null ? 'Saving…' : 'Confirm'}</button>
      </form></div>}
      {/* <div ref={editorRef} className="dash-editor-slot">
        {editor && <div className="dash-editor-slide" key={editor.item?.id || 'new'}>
          <GroceryForm item={editor.item} onSave={save} onCancel={() => setEditor(null)} />
        </div>}
      </div> */}
      {editor && (
        <GroceryForm
          item={editor.item}
          onSave={save}
          onCancel={() => setEditor(null)}
          />
        
      )}

      {!loading && !error && available.length === 0 && <p role="status">Your inventory is empty. Add your first grocery item.</p>}
      {!loading && !error && available.length > 0 && visible.length === 0 && <p role="status">No groceries match your search.</p>}
      <div className="dash-columns" aria-busy={loading}>
        {CATEGORIES.map(category => {
          const list = visible.filter(item => freshness(item) === category.key)
          return <section key={category.key} className={`dash-column tone-${category.tone}`} aria-label={category.label}>
            <div className="dash-column-head">
              <span className="dash-chip">{category.label}</span>
              <span className="dash-count">{loading || error ? '—' : list.length}</span>
            </div>
            {list.map(item => <article className="dash-card" key={item.id}>
              <div className="dash-card-body">
                <span className="dash-card-icon" aria-hidden="true">🛒</span>
                <div>
                  <h3>{item.name}</h3>
                  <p>{item.storage_location} · {item.category} · Quantity: {item.quantity}</p>
                  <p>Purchased: {item.purchase_date}</p>
                  <p>{item.expiration_date ? `Expires: ${item.expiration_date}` : 'Expiration date not set'}</p>
                </div>
              </div>
              <div className="dash-card-actions">
                <button type="button" className="dash-used" disabled={busyId !== null} onClick={() => setEditor({ item })} aria-label={`Edit ${item.name}`}>Edit</button>
                <button type="button" className="dash-used" disabled={busyId !== null} onClick={() => openFinish(item, 'used')} aria-label={`Mark ${item.name} used`}>Used</button>
                <button type="button" className="dash-tossed" disabled={busyId !== null} onClick={() => openFinish(item, 'tossed')} aria-label={`Mark ${item.name} tossed`}>{busyId === item.id ? 'Removing…' : 'Tossed'}</button>
              </div>
            </article>)}
          </section>
        })}
      </div>
    </main>
  </div>
}

export default Dashboard
