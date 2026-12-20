const API_BASE = '/api/'

// These endpoints answer 401 as part of normal use (wrong password, not signed in yet).
const AUTH_PATHS = ['login', 'me', 'register']

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {})
  const isFormData = options.body instanceof FormData

  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'same-origin',
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok) {
    // The session ended while the person was using the app: send them back to sign in.
    if (response.status === 401 && !AUTH_PATHS.some((name) => path.startsWith(name))) {
      window.dispatchEvent(new Event('fixlumina:auth-expired'))
    }

    throw new Error(data.error || `Request failed (${response.status})`)
  }

  return data
}

export const api = {
  get: (path) => request(path),

  post: (path, body) =>
    request(path, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

  put: (path, body) =>
    request(path, {
      method: 'PUT',
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),

  delete: (path, body) =>
    request(path, {
      method: 'DELETE',
      body: JSON.stringify(body),
    }),
}
