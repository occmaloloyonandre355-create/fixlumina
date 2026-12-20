import { query } from '../lib/db.js'
import { requireRole } from '../lib/auth.js'
import { route, allowMethods, sendJson } from '../lib/http.js'

export default route(async (req, res) => {
  await requireRole(req, ['admin'])
  allowMethods(req, ['GET'])

  const { rows } = await query(`SELECT id, full_name FROM users WHERE role = 'staff' ORDER BY full_name ASC`)
  sendJson(res, 200, { staff: rows })
})
