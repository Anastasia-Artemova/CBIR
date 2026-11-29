import { useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/session'
import { RegisterForm } from './RegisterForm'
import './LoginPage.css'

export function LoginPage() {
  const { login } = useAuth()
  const [mode, setMode] = useState<'login' | 'register'>('login') // which form is shown
  const [message, setMessage] = useState('') // e.g. "Account created"
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('Enter your username and password.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await login({ username: username.trim(), password })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Try again.')
      setSubmitting(false)
    }
  }

  // called by RegisterForm after the account was created
  function handleCreated(newUsername: string) {
    setUsername(newUsername)
    setPassword('')
    setError(null)
    setMessage('Account created. You can sign in now.')
    setMode('login')
  }

  return (
    <div className="login">
      <aside className="login__panel" aria-hidden="true">
        <div className="login__brand">
          <span className="login__mark" />
          <span>Radiomics Search</span>
        </div>
        <div className="login__scan">
          <div className="login__ring login__ring--outer" />
          <div className="login__ring login__ring--mid" />
          <div className="login__lesion" />
          <div className="login__crosshair" />
        </div>
        <p className="login__tagline">
          Find similar tumours across studies by combining radiomic features with learned image
          embeddings.
        </p>
      </aside>

      <main className="login__main">
        {mode === 'register' && <RegisterForm onCreated={handleCreated} onCancel={() => setMode('login')} />}

        {mode === 'login' && (
          <form className="login__form" onSubmit={handleSubmit} noValidate>
            <h1>Sign in</h1>
            <p className="login__subtitle">Sign in with your account.</p>

            {message !== '' && <p className="login__success">{message}</p>}

            <label className="field">
              <span>Username</span>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                autoFocus
              />
            </label>

            <label className="field">
              <span>Password</span>
              <div className="field__password">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting}
                />
                <button
                  type="button"
                  className="field__toggle"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            {error && (
              <p className="login__error" role="alert">
                {error}
              </p>
            )}

            <button type="submit" className="login__submit" disabled={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </button>

            <p className="login__note">
              No account yet?{' '}
              <button
                type="button"
                className="login__link"
                onClick={() => {
                  setMessage('')
                  setError(null)
                  setMode('register')
                }}
              >
                Create account
              </button>
            </p>
          </form>
        )}
      </main>
    </div>
  )
}
