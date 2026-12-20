import bcrypt from 'bcryptjs'
import { query } from '../lib/db.js'
import { authLogin } from '../lib/auth.js'
import { route, allowMethods, readJson, sendJson, HttpError } from '../lib/http.js'

// A throwaway hash so a wrong email takes as long to reject as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10)

export default route(async (req, res) => {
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
})
