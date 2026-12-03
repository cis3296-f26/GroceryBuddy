import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useSession } from '../supabase'

function AuthCallback() {
  const navigate = useNavigate()
  const session = useSession()
  const [error, setError] = useState('')
  const userId = session?.user?.id
  const meta = session?.user?.user_metadata || {}
  const firstName = (meta.full_name || meta.name || '').split(' ')[0]
  const signedOut = session === null

  useEffect(() => {
    if (signedOut) {
      navigate('/', { replace: true })
      return
    }
    if (!userId) return
    let active = true
    localStorage.setItem('gb_returning', '1')
    // The saved grocery profile decides whether onboarding is still needed.
    api('accounts/profile/')
      .then((profile) => {
        if (!active) return
        if (Object.keys(profile.answers || {}).length) {
          navigate('/dashboard', { replace: true })
        } else {
          navigate('/onboarding', {
            replace: true,
            state: firstName ? { googleName: firstName } : undefined,
          })
        }
      })
      .catch((err) => {
        if (active) setError(err.message)
      })
    return () => {
      active = false
    }
  }, [signedOut, userId, firstName, navigate])

  if (error) {
    return (
      <div role="alert">
        <p>We could not check your grocery profile. {error}</p>
        <button type="button" onClick={() => window.location.reload()}>
          Retry
        </button>{' '}
        <button type="button" onClick={() => navigate('/dashboard', { replace: true })}>
          Go to dashboard
        </button>
      </div>
    )
  }

  return <p role="status">Signing you in…</p>
}

export default AuthCallback
