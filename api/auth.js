// One function for /api/login, /api/logout, /api/me and /api/register (see vercel.json rewrites).
import { login, logout, me, register } from '../lib/auth-handlers.js'
import { route, HttpError } from '../lib/http.js'

const OPERATIONS = { login, logout, me, register }

export default route(async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const last = url.pathname.split('/').filter(Boolean).pop()
  const op = Object.hasOwn(OPERATIONS, last) ? last : url.searchParams.get('op')

  if (!op || !Object.hasOwn(OPERATIONS, op)) {
    throw new HttpError(404, 'Not found')
  }
  await OPERATIONS[op](req, res)
})
