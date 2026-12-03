import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithGoogle, supabase } from '../supabase'
import './AuthDialog.css'

// mode is 'signup' or 'signin'
function AuthDialog({ mode, onModeChange, onClose }) {
  const navigate = useNavigate()
  const dialog = useRef(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const signingUp = mode === 'signup'
  const verb = signingUp ? 'Sign up' : 'Sign in'

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  async function google() {
    setError('')
    const { error: failure } = await signInWithGoogle()
    if (failure) setError(failure.message)
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const credentials = { email: email.trim(), password }
      const { data, error: failure } = signingUp
        ? await supabase.auth.signUp({
            ...credentials,
            options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
          })
        : await supabase.auth.signInWithPassword(credentials)
      if (failure) setError(failure.message)
      // The callback page sends the user to onboarding or the dashboard.
      else if (data.session) navigate('/auth/callback')
      else setNotice('Check your email for a confirmation link. If you already have an account, sign in instead.')
    } catch {
      setError('Could not reach the sign-in service. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function forgotPassword() {
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Enter your email above first.')
      return
    }
    setBusy(true)
    try {
      const { error: failure } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (failure) setError(failure.message)
      else setNotice('If that email has an account, a reset link is on its way.')
    } catch {
      setError('Could not reach the sign-in service. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function switchMode() {
    setError('')
    setNotice('')
    onModeChange(signingUp ? 'signin' : 'signup')
  }

  return (
    <dialog ref={dialog} className="auth-dialog" aria-labelledby="auth-title" onClose={onClose}>
      <button type="button" className="auth-close" aria-label="Close" onClick={onClose}>×</button>
      <h2 id="auth-title">{signingUp ? 'Create your account' : 'Welcome back'}</h2>
      <button type="button" className="auth-google" onClick={google}>
        {verb} with Google
      </button>
      <p className="auth-divider"><span>or use email</span></p>
      <form onSubmit={submit}>
        <label>
          Email
          <input type="email" autoComplete="email" required value={email}
            onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Password
          <input type="password" required minLength={signingUp ? 8 : undefined}
            autoComplete={signingUp ? 'new-password' : 'current-password'} value={password}
            onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        <button type="submit" className="auth-submit" disabled={busy}>
          {busy ? 'Please wait…' : `${verb} with email`}
        </button>
      </form>
      {!signingUp && (
        <p className="auth-switch">
          <button type="button" disabled={busy} onClick={forgotPassword}>Forgot password?</button>
        </p>
      )}
      <p className="auth-switch">
        {signingUp ? 'Already have an account?' : 'New here?'}{' '}
        <button type="button" onClick={switchMode}>{signingUp ? 'Sign in' : 'Sign up'}</button>
      </p>
    </dialog>
  )
}

export default AuthDialog
