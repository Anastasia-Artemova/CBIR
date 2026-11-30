import { expireSession, getToken } from '../auth/session'
import { apiConfig } from './config'

async function callBackend(path: string, options: RequestInit) {
  const headers = new Headers(options.headers)
  const token = getToken()
  if (token) headers.set('Authorization', 'Bearer ' + token)

  let response: Response
  try {
    response = await fetch(apiConfig.backendUrl + path, { ...options, headers: headers })
  } catch {
    throw new Error(`No answer from ${path}. Check that Tailscale is on.`)
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (response.status === 401) {
    expireSession()
    throw new Error('Your session has expired. Please sign in again.')
  }

  if (!response.ok) {
    let detail = response.statusText
    if (data && typeof data.detail === 'string') detail = data.detail
    else if (data && data.detail) detail = JSON.stringify(data.detail)
    throw new Error(`${path} failed (error ${response.status}): ${detail}`)
  }
  return data
}

export function getJson(path: string) {
  return callBackend(path, { method: 'GET' })
}

export function postJson(path: string, body: object) {
  return callBackend(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export function postForm(path: string, form: FormData) {
  return callBackend(path, { method: 'POST', body: form })
}

export async function getFile(path: string, filename: string): Promise<File> {
  const token = getToken()
  let response: Response
  try {
    response = await fetch(apiConfig.backendUrl + path, {
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    })
  } catch {
    throw new Error(`No answer from ${path}. Check that Tailscale is on.`)
  }

  if (response.status === 401) {
    expireSession()
    throw new Error('Your session has expired. Please sign in again.')
  }
  if (!response.ok) {
    throw new Error(`${path} failed (error ${response.status}).`)
  }

  const blob = await response.blob()
  return new File([blob], filename)
}
