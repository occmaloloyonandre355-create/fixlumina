import { query } from '../lib/db.js'
import { requireLogin } from '../lib/auth.js'
import { canViewConcern } from '../lib/rules.js'
import { route, allowMethods, toId, HttpError } from '../lib/http.js'

// Serves a concern's photo, but only to people allowed to see that concern.
export default route(async (req, res) => {
  const user = await requireLogin(req)
  allowMethods(req, ['GET'])

  const url = new URL(req.url, 'http://localhost')
  const id = toId(url.searchParams.get('id'))
  if (!id) throw new HttpError(422, 'A valid concern ID is required')

  const { rows } = await query(
    `SELECT concerns.resident_id, concerns.assigned_staff_id, concerns.status, cp.mime, cp.data
     FROM concerns
     JOIN concern_photos cp ON cp.concern_id = concerns.id
     WHERE concerns.id = $1`,
    [id]
  )
  const photo = rows[0]
  if (!photo) throw new HttpError(404, 'Photo not found')
  if (!canViewConcern(user, photo)) throw new HttpError(403, 'You cannot view this photo')

  res.statusCode = 200
  res.setHeader('Content-Type', photo.mime)
  res.setHeader('Content-Length', photo.data.length)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  // The URL carries a version (?v=), so a changed photo gets a new URL.
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable')
  res.end(photo.data)
})
