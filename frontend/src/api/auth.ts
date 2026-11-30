import { apiConfig } from './config'

export type User = {
  id: string
  username: string
  email: string
}
export type LoginResponse = {
  token: string
  user: User
}

export type Credentials = {
  username: string
  password: string
}

export type NewAccount = {
  username: string
  email: string
  password: string
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const data = await response.json()
    if (typeof data.detail === 'string') return data.detail
    if (Array.isArray(data.detail) && data.detail.length > 0) return data.detail[0].msg
  } catch {
  }
  return fallback
}

const NO_SERVER = 'Cannot reach the server. Check that Tailscale is on and try again.'

export async function register(account: NewAccount): Promise<void> {
  let response: Response
  try {
    response = await fetch(apiConfig.backendUrl + '/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(account),
    })
  } catch {
    throw new Error(NO_SERVER)
  }

  if (response.status === 409) throw new Error('This username or email is already registered.')
  if (!response.ok) throw new Error(await readError(response, 'Could not create the account.'))
}

async function getMe(token: string): Promise<User> {
  const response = await fetch(apiConfig.backendUrl + '/auth/me', {
    headers: { Authorization: 'Bearer ' + token },
  })
  if (!response.ok) throw new Error('Could not load your account.')
  return response.json()
}

export async function login(credentials: Credentials): Promise<LoginResponse> {
  const form = new URLSearchParams()
  form.append('username', credentials.username)
  form.append('password', credentials.password)

  let response: Response
  try {
    response = await fetch(apiConfig.backendUrl + '/auth/login', { method: 'POST', body: form })
  } catch {
    throw new Error(NO_SERVER)
  }

  if (response.status === 401) throw new Error('Incorrect username or password.')
  if (!response.ok) throw new Error(await readError(response, 'Sign-in failed. Try again.'))

  const data = await response.json()
  const token: string = data.access_token
  const user = await getMe(token)
  return { token: token, user: user }
}
