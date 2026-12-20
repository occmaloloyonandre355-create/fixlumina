// Login sessions: a signed JWT in an HttpOnly cookie (serverless functions have no shared disk for PHP-style sessions).
import { SignJWT, jwtVerify } from 'jose'
import { HttpError } from './http.js'

const COOKIE = 'fl_session'
const MAX_AGE_SECONDS = 60 * 60 * 12 // 12 hours

function secretKey() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 16) {
    throw new HttpError(500, 'Server is not configured. Set the JWT_SECRET environment variable (16+ characters).')
  }
  return new TextEncoder().encode(secret)
}

function isHttps(req) {
  return String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https'
}

function cookieString(req, value, maxAge) {
  const parts = [`${COOKIE}=${value}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`]
  if (isHttps(req)) parts.push('Secure')
  return parts.join('; ')
}

function readCookie(req, name) {
  const header = req.headers.cookie || ''
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return rest.join('=')
  }
  return null
}

export async function authLogin(req, res, user) {
  const token = await new SignJWT({
    full_name: user.full_name,
    email: user.email,
    role: user.role,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(secretKey())

  res.setHeader('Set-Cookie', cookieString(req, token, MAX_AGE_SECONDS))
}

export function authLogout(req, res) {
  res.setHeader('Set-Cookie', cookieString(req, '', 0))
}

export async function authUser(req) {
  const token = readCookie(req, COOKIE)
  if (!token) return null

  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ['HS256'] })
    return {
      id: Number(payload.sub),
      full_name: payload.full_name,
      email: payload.email,
      role: payload.role,
    }
  } catch (err) {
    if (err instanceof HttpError) throw err
    return null
  }
}

export async function requireLogin(req) {
  const user = await authUser(req)
  if (!user) throw new HttpError(401, 'Authentication required')
  return user
}

export async function requireRole(req, allowedRoles) {
  const user = await requireLogin(req)
  if (!allowedRoles.includes(user.role)) {
    throw new HttpError(403, 'You do not have permission to perform this action')
  }
  return user
}
