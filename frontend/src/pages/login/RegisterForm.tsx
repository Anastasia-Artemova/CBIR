import { useState, type FormEvent } from 'react'
import { register } from '../../api/auth'

type Props = {
  onCreated: (username: string) => void 
  onCancel: () => void
}

// "Create account" form
export function RegisterForm({ onCreated, onCancel }: Props) {
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeatPassword, setRepeatPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false) 
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()

    if (username.trim().length < 3) {
      setError('The username needs at least 3 characters.')
      return
    }
    if (!email.includes('@')) {
      setError('Enter a valid email address.')
      return
    }
    if (password.length < 15) {
      setError('The password needs at least 15 characters.')
      return
    }
    if (password !== repeatPassword) {
      setError('The two passwords are not the same.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      await register({ username: username.trim(), email: email.trim(), password: password })
      onCreated(username.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the account.')
      setSubmitting(false)
    }
  }

  return (
    <form className="login__form" onSubmit={handleSubmit} noValidate>
      <h1>Create account</h1>
      <p className="login__subtitle">After creating your account you can sign in.</p>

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
        <span>Email</span>
        <input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={submitting}
        />
      </label>

      <label className="field">
        <span>Password (at least 15 characters)</span>
        <div className="field__password">
          <input
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
          />
          <button
            type="button"
            className="field__toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </label>

      <label className="field">
        <span>Repeat password</span>
        <input
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          value={repeatPassword}
          onChange={(e) => setRepeatPassword(e.target.value)}
          disabled={submitting}
        />
      </label>

      {error !== '' && (
        <p className="login__error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="login__submit" disabled={submitting}>
        {submitting ? 'Creating account…' : 'Create account'}
      </button>

      <p className="login__note">
        Already have an account?{' '}
        <button type="button" className="login__link" onClick={onCancel}>
          Sign in
        </button>
      </p>
    </form>
  )
}
