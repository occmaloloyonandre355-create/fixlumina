import { query } from '../lib/db.js'
import { requireLogin } from '../lib/auth.js'
import { route, allowMethods, sendJson, HttpError } from '../lib/http.js'

export default route(async (req, res) => {
  const user = await requireLogin(req)
  allowMethods(req, ['GET'])

  if (user.role !== 'resident') {
    throw new HttpError(403, 'Only residents can view their notifications')
  }

  const { rows } = await query(
    `SELECT id, user_id, concern_id, message, is_read::int AS is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC, id DESC`,
    [user.id]
  )

  sendJson(res, 200, { notifications: rows, total: rows.length })
})
