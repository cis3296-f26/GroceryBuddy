import { useEffect, useSyncExternalStore } from 'react'
import { api } from './api'
import { inventoryCache } from './inventory-cache'

export function useInventory(owner) {
  const key = `${owner}:inventory`
  const state = useSyncExternalStore(inventoryCache.subscribe, () => inventoryCache.snapshot(key))
  useEffect(() => {
    if (!owner) return
    inventoryCache.load(key, async () => {
      const items = await api('inventory/items/')
      if (!Array.isArray(items)) throw new Error('The grocery service returned an invalid response.')
      return items
    })
  }, [owner, key, state.revision])
  return {
    items: state.data || [],
    loading: state.data === null && !state.error,
    refreshing: state.loading,
    error: state.error,
    refresh: () => inventoryCache.invalidate(),
  }
}
