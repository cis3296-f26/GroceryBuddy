// Memory-only cache: never persist account activity in browser storage.
export function createResourceCache({ ttl = 300000, now = Date.now } = {}) {
  const entries = new Map()
  const listeners = new Set()
  const notify = () => listeners.forEach(listener => listener())
  function entry(key) {
    if (!entries.has(key)) entries.set(key, { data: null, error: '', loading: false, updatedAt: 0, revision: 0 })
    return entries.get(key)
  }
  return {
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
    snapshot: entry,
    async load(key, request, force = false) {
      const previous = entry(key)
      if (previous.loading || (!force && previous.data && now() - previous.updatedAt < ttl)) return
      const pending = { ...previous, loading: true, error: '' }
      entries.set(key, pending)
      notify()
      try {
        const data = await request()
        if (entries.get(key) !== pending) return
        entries.set(key, { ...pending, data, loading: false, updatedAt: now() })
      } catch (error) {
        if (entries.get(key) !== pending) return
        entries.set(key, { ...pending, loading: false, error: error.message || 'Could not load your activity.' })
      }
      notify()
    },
    invalidate() {
      for (const [key, value] of entries) entries.set(key, { ...value, loading: false, updatedAt: -Infinity, revision: value.revision + 1 })
      notify()
    },
    clear() { entries.clear(); notify() },
  }
}
