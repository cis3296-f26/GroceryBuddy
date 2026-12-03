import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, useSession } from '../supabase'
import './AuthDialog.css'

// Reached from the emailed reset link, which signs the user in first.
function ResetPassword() {
  const navigate = useNavigate()
  const session = useSession()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password !== repeat) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const { error: failure } = await supabase.auth.updateUser({ password })
      if (failure) setError(failure.message)
      else navigate('/auth/callback', { replace: true })
    } catch {
      setError('Could not reach the sign-in service. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-dialog auth-page">
      {!session ? (
        <>
          <h2>Link expired</h2>
          <p>This reset link is invalid or has expired. Request a new one from Sign in.</p>
          <a href="/">Back to GroceryBuddy</a>
        </>
      ) : (
        <>
          <h2>Choose a new password</h2>
          <form onSubmit={submit}>
            <label>
              New password
              <input type="password" autoComplete="new-password" required minLength={8}
                value={password} onChange={(event) => setPassword(event.target.value)} />
            </label>
            <label>
              Repeat new password
              <input type="password" autoComplete="new-password" required minLength={8}
                value={repeat} onChange={(event) => setRepeat(event.target.value)} />
            </label>
            {error && <p className="auth-error" role="alert">{error}</p>}
            <button type="submit" className="auth-submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save password'}
            </button>
          </form>
        </>
      )}
    </div>
  )
}

export default ResetPassword
