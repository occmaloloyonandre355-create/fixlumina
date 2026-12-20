import { query } from '../lib/db.js'
import { requireLogin, requireRole } from '../lib/auth.js'
import { isValidStatus } from '../lib/rules.js'
import { route, readJson, sendJson, toId, HttpError } from '../lib/http.js'

export default route(async (req, res) => {
  const user = await requireLogin(req)
  const url = new URL(req.url, 'http://localhost')

  switch (req.method) {
    // GET: status history of one concern.
    case 'GET': {
      const concernId = toId(url.searchParams.get('concern_id'))
      if (!concernId) throw new HttpError(422, 'A valid concern ID is required')

      const { rows: found } = await query(
        'SELECT id, resident_id, assigned_staff_id FROM concerns WHERE id = $1 LIMIT 1',
        [concernId]
      )
      const concern = found[0]
      if (!concern) throw new HttpError(404, 'Concern not found')

      if (user.role === 'resident' && Number(concern.resident_id) !== Number(user.id)) {
        throw new HttpError(403, 'You cannot view this concern history')
      }
      if (user.role === 'staff' && Number(concern.assigned_staff_id) !== Number(user.id)) {
        throw new HttpError(403, 'You cannot view this concern history')
      }
      if (!['resident', 'staff', 'admin'].includes(user.role)) {
        throw new HttpError(403, 'You do not have permission to view history')
      }

      const { rows } = await query(
        `SELECT su.id, su.concern_id, su.old_status, su.new_status, su.remarks, su.created_at,
                users.full_name AS updated_by_name, users.role AS updated_by_role
         FROM status_updates su
         JOIN users ON users.id = su.updated_by
         WHERE su.concern_id = $1
         ORDER BY su.created_at DESC, su.id DESC`,
        [concernId]
      )
      return sendJson(res, 200, { concern_id: concernId, history: rows })
    }

    // PUT: correct a history record (admin only). Does not change the concern's current status.
    case 'PUT': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const id = toId(data.id)
      const newStatus = String(data.new_status ?? '')
      const remarks = String(data.remarks ?? '').trim()

      if (!id) throw new HttpError(422, 'A valid status update ID is required')
      if (!isValidStatus(newStatus)) throw new HttpError(422, 'Invalid concern status')

      const result = await query('UPDATE status_updates SET new_status = $1, remarks = $2 WHERE id = $3', [
        newStatus,
        remarks !== '' ? remarks : null,
        id,
      ])
      if (result.rowCount === 0) throw new HttpError(404, 'Status update not found')
      return sendJson(res, 200, { message: 'Status update edited successfully' })
    }

    // DELETE: remove a history record (admin only).
    case 'DELETE': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const id = toId(data.id)
      if (!id) throw new HttpError(422, 'A valid status update ID is required')

      const result = await query('DELETE FROM status_updates WHERE id = $1', [id])
      if (result.rowCount === 0) throw new HttpError(404, 'Status update not found')
      return sendJson(res, 200, { message: 'Status update deleted successfully' })
    }

    default:
      throw new HttpError(405, 'Method not allowed')
  }
})
