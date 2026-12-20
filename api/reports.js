import { query } from '../lib/db.js'
import { requireLogin } from '../lib/auth.js'
import { route, allowMethods, sendJson, HttpError } from '../lib/http.js'

export default route(async (req, res) => {
  const user = await requireLogin(req)
  allowMethods(req, ['GET'])

  if (user.role !== 'admin') {
    throw new HttpError(403, 'Only admins can view reports')
  }

  const [total, byCategory, byStatus, average] = await Promise.all([
    query('SELECT COUNT(*)::int AS total FROM concerns'),
    query(
      `SELECT categories.id AS category_id, categories.name AS category_name, COUNT(concerns.id)::int AS total
       FROM categories
       LEFT JOIN concerns ON concerns.category_id = categories.id
       GROUP BY categories.id, categories.name
       ORDER BY categories.name ASC`
    ),
    query(`SELECT status, COUNT(*)::int AS total FROM concerns GROUP BY status ORDER BY status ASC`),
    query(
      `SELECT ROUND(AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600)::numeric, 2) AS average_resolution_hours
       FROM concerns
       WHERE status = 'resolved' AND resolved_at IS NOT NULL`
    ),
  ])

  sendJson(res, 200, {
    total_concerns: total.rows[0].total,
    by_category: byCategory.rows,
    by_status: byStatus.rows,
    average_resolution_hours: average.rows[0].average_resolution_hours,
  })
})
