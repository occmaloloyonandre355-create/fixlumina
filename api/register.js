import bcrypt from 'bcryptjs'
import { query, isUniqueViolation } from '../lib/db.js'
import { route, allowMethods, readJson, sendJson, HttpError } from '../lib/http.js'

export default route(async (req, res) => {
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
})
