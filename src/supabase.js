import { useContext } from 'react'
import { createClient } from '@supabase/supabase-js'
import { AuthContext } from './auth-context'

// Where a Google or emailed link was headed if Supabase dropped it on `/` instead.
// Read before createClient, which strips the tokens from the address.
const arrival = window.location.hash + window.location.search
let authArrival = null
if (window.location.pathname === '/') {
  if (/[#&?]type=recovery/.test(arrival)) authArrival = '/reset-password'
  else if (/[#&?](access_token|code)=/.test(arrival)) authArrival = '/auth/callback'
}

// Returns the destination once, so later visits to `/` stay on the landing page.
export function takeAuthArrival() {
  const destination = authArrival
  authArrival = null
  return destination
}

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY,
)

export function signInWithGoogle() {
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/auth/callback`,
      // Always show Google's account chooser instead of reusing the last account.
      queryParams: { prompt: 'select_account' },
    },
  })
}

// One shared subscription; undefined while loading, null when signed out.
export function useSession() {
  return useContext(AuthContext).session
}

export function useAuth() {
  return useContext(AuthContext)
}
