import { supabase } from './supabase'
import { createApiClient } from './api-client'
import { historyCache } from './history-cache'
import { inventoryCache } from './inventory-cache'

const request = createApiClient({ getSession: () => supabase.auth.getSession() })

export async function api(path, options = {}) {
  const result = await request(path, options)
  if (path.startsWith('inventory/') && options.method && options.method !== 'GET') {
    historyCache.invalidate()
    inventoryCache.invalidate()
  }
  return result
}

supabase.auth.onAuthStateChange(event => {
  if (event === 'SIGNED_OUT') { historyCache.clear(); inventoryCache.clear() }
})
