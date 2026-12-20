// The four account endpoints (login, logout, me, register). They live in one serverless function
// (api/auth.js) to stay under Vercel's per-deployment function limit on the free plan.
import bcrypt from 'bcryptjs'
import { query, isUniqueViolation } from './db.js'
import { authLogin, authLogout, authUser, requireLogin } from './auth.js'
import { allowMethods, readJson, sendJson, HttpError } from './http.js'

// A throwaway hash so a wrong email takes as long to reject as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10)

export async function login(req, res) {
  allowMethods(req, ['POST'])

  const data = await readJson(req)
  const email = String(data.email ?? '').trim().toLowerCase()
  const password = String(data.password ?? '')

  if (email === '' || password === '') {
    throw new HttpError(422, 'Email and password are required')
  }

  const { rows } = await query(
    'SELECT id, full_name, email, password_hash, role FROM users WHERE email = $1 LIMIT 1',
    [email]
  )
  const user = rows[0]

  // PHP wrote "$2y$" bcrypt hashes; they are identical to "$2b$", so normalise the prefix.
  const hash = (user ? user.password_hash : DUMMY_HASH).replace(/^\$2y\$/, '$2b$')
  const ok = await bcrypt.compare(password, hash)

  if (!user || !ok) {
    throw new HttpError(401, 'Invalid email or password')
  }

  await authLogin(req, res, user)

  sendJson(res, 200, {
    message: 'Login successful',
    user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role },
  })
}

export async function logout(req, res) {
  allowMethods(req, ['POST'])
  await requireLogin(req)
  authLogout(req, res)
  sendJson(res, 200, { message: 'Logout successful' })
}

export async function me(req, res) {
  allowMethods(req, ['GET'])
  const user = await authUser(req)
  if (!user) throw new HttpError(401, 'Authentication required')
  sendJson(res, 200, { message: 'User authenticated', user })
}

export async function register(req, res) {
  allowMethods(req, ['POST'])

  const data = await readJson(req)
  const fullName = String(data.full_name ?? '').trim()
  const email = String(data.email ?? '').trim().toLowerCase()
  const password = String(data.password ?? '')

  if (fullName === '' || fullName.length > 150) {
    throw new HttpError(422, 'Full name is required (maximum 150 characters)')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 150) {
    throw new HttpError(422, 'Please provide a valid email address')
  }
  if (password.length < 8) {
    throw new HttpError(422, 'Password must be at least 8 characters')
  }

  const passwordHash = await bcrypt.hash(password, 10)

  try {
    await query(
      `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, 'resident')`,
      [fullName, email, passwordHash]
    )
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, 'This email address is already registered')
    throw err
  }

  sendJson(res, 201, { message: 'Registration successful' })
}
