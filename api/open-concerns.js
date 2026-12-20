import { query } from '../lib/db.js'
import { requireLogin } from '../lib/auth.js'
import { PHOTO_PATH_SQL } from '../lib/concern-sql.js'
import { route, allowMethods, sendJson, HttpError } from '../lib/http.js'

// Unresolved concerns, limited to what this user may see:
// admins see every open concern, residents only their own, staff only the ones assigned to them.
export default route(async (req, res) => {
  const user = await requireLogin(req)
  allowMethods(req, ['GET'])

  let sql = `SELECT concerns.id, concerns.title, concerns.description,
                    ${PHOTO_PATH_SQL} AS photo_path,
                    concerns.latitude, concerns.longitude, concerns.status, concerns.created_at,
                    categories.name AS category_name
             FROM concerns
             JOIN categories ON categories.id = concerns.category_id
             WHERE concerns.status IN ('received', 'in_progress')`
  const params = []

  if (user.role === 'resident') {
    params.push(user.id)
    sql += ` AND concerns.resident_id = $${params.length}`
  } else if (user.role === 'staff') {
    params.push(user.id)
    sql += ` AND concerns.assigned_staff_id = $${params.length}`
  } else if (user.role !== 'admin') {
    throw new HttpError(403, 'You do not have permission to view concerns')
  }

  sql += ' ORDER BY concerns.created_at DESC, concerns.id DESC'

  const { rows } = await query(sql, params)
  sendJson(res, 200, { concerns: rows, total: rows.length })
})
