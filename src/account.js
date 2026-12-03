import { api } from './api'
import { supabase } from './supabase'

export async function signOutAccount() {
  await api('accounts/signout/', { method: 'POST', body: {} })
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
  localStorage.removeItem('groceryBuddyAnswers')
}

export async function deleteAccount() {
  await api('accounts/delete/', { method: 'DELETE', body: { confirmation: 'DELETE' } })
  await supabase.auth.signOut({ scope: 'local' })
  localStorage.removeItem('groceryBuddyAnswers')
}
