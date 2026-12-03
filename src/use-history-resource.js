import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api'
import { historyCache } from './history-cache'

export function useHistoryResource(owner, path) {
  // UTC date in the key keeps rolling period summaries fresh after midnight.
  const key = `${owner}:${new Date().toISOString().slice(0, 10)}:${path}`
  const state = useSyncExternalStore(historyCache.subscribe, () => historyCache.snapshot(key))
  useEffect(() => {
    if (owner) historyCache.load(key, () => api(path))
  }, [owner, path, key, state.revision])
  return { ...state, refresh: () => historyCache.load(key, () => api(path), true) }
}
