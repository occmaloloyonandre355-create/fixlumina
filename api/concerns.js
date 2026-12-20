import { query, tx } from '../lib/db.js'
import { requireLogin, requireRole } from '../lib/auth.js'
import { PHOTO_PATH_SQL } from '../lib/concern-sql.js'
import {
  canAssignConcern,
  canEditConcern,
  canUpdateStatus,
  isValidStatus,
} from '../lib/rules.js'
import {
  route,
  readJson,
  readMultipart,
  isMultipart,
  sendJson,
  sniffImageType,
  toId,
  HttpError,
} from '../lib/http.js'

const MAX_PHOTO_BYTES = 4 * 1024 * 1024 // Vercel functions accept request bodies up to 4.5 MB

const STATUS_LABELS = { received: 'Received', in_progress: 'In progress', resolved: 'Resolved' }

const SELECT_CONCERNS = `
  SELECT concerns.id, concerns.resident_id, concerns.category_id, concerns.assigned_staff_id,
         concerns.title, concerns.description, ${PHOTO_PATH_SQL} AS photo_path,
         concerns.latitude, concerns.longitude, concerns.status,
         concerns.created_at, concerns.updated_at, concerns.resolved_at,
         categories.name AS category_name,
         residents.full_name AS resident_name,
         staff.full_name AS assigned_staff_name
  FROM concerns
  JOIN categories ON categories.id = concerns.category_id
  JOIN users AS residents ON residents.id = concerns.resident_id
  LEFT JOIN users AS staff ON staff.id = concerns.assigned_staff_id`

const ORDER = ' ORDER BY concerns.created_at DESC, concerns.id DESC'

// Check the optional photo. The type is detected from the file's real bytes.
function checkPhoto(file) {
  if (!file) return null
  if (file.buffer.length > MAX_PHOTO_BYTES) throw new HttpError(413, 'Photo must not exceed 4 MB')

  const mime = sniffImageType(file.buffer)
  if (!mime) throw new HttpError(422, 'Only JPEG, PNG, and WebP photos are allowed')
  return { mime, data: file.buffer }
}

// Validate the fields shared by "create" and "edit".
async function readConcernFields(data) {
  const categoryId = toId(data.category_id)
  const title = String(data.title ?? '').trim()
  const description = String(data.description ?? '').trim()
  const latitude = Number(data.latitude)
  const longitude = Number(data.longitude)

  if (!categoryId) throw new HttpError(422, 'A valid category ID is required')
  if (title === '' || title.length > 200) throw new HttpError(422, 'Title is required (maximum 200 characters)')
  if (description === '') throw new HttpError(422, 'Description is required')

  const hasCoordinates =
    data.latitude !== null && data.latitude !== undefined && String(data.latitude).trim() !== '' &&
    data.longitude !== null && data.longitude !== undefined && String(data.longitude).trim() !== ''

  if (
    !hasCoordinates ||
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180
  ) {
    throw new HttpError(422, 'Valid latitude and longitude are required')
  }

  const { rows } = await query('SELECT id FROM categories WHERE id = $1 AND is_active', [categoryId])
  if (!rows[0]) throw new HttpError(422, 'Category not found or inactive')

  return { categoryId, title, description, latitude, longitude }
}

async function savePhoto(client, concernId, photo) {
  await client.query(
    `INSERT INTO concern_photos (concern_id, mime, data) VALUES ($1, $2, $3)
     ON CONFLICT (concern_id) DO UPDATE SET mime = EXCLUDED.mime, data = EXCLUDED.data`,
    [concernId, photo.mime, photo.data]
  )
}

// Resident creates a new concern.
async function createConcern(res, user, data, file) {
  const fields = await readConcernFields(data)
  const photo = checkPhoto(file)

  const concernId = await tx(async (client) => {
    const inserted = await client.query(
      `INSERT INTO concerns (resident_id, category_id, title, description, latitude, longitude)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [user.id, fields.categoryId, fields.title, fields.description, fields.latitude, fields.longitude]
    )
    const id = inserted.rows[0].id

    // First entry of the status history.
    await client.query(
      `INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks)
       VALUES ($1, $2, NULL, 'received', 'Concern submitted by resident.')`,
      [id, user.id]
    )

    if (photo) await savePhoto(client, id, photo)
    return id
  })

  sendJson(res, 201, {
    message: 'Concern submitted successfully',
    concern_id: concernId,
    status: 'received',
    photo_path: photo ? `api/photo?id=${concernId}` : null,
  })
}

// Resident edits their own concern while it is still "received".
async function editConcern(res, user, data, file, id) {
  if (user.role !== 'resident') throw new HttpError(403, 'Only residents can edit concern details')

  const fields = await readConcernFields(data)
  const photo = checkPhoto(file)

  await tx(async (client) => {
    const found = await client.query('SELECT * FROM concerns WHERE id = $1 FOR UPDATE', [id])
    const concern = found.rows[0]

    if (!concern) throw new HttpError(404, 'Concern not found')
    if (!canEditConcern(user, concern)) {
      throw new HttpError(403, 'You can only edit your own concerns while their status is received')
    }

    await client.query(
      `UPDATE concerns
       SET category_id = $1, title = $2, description = $3, latitude = $4, longitude = $5, updated_at = now()
       WHERE id = $6`,
      [fields.categoryId, fields.title, fields.description, fields.latitude, fields.longitude, id]
    )

    if (photo) await savePhoto(client, id, photo)
  })

  sendJson(res, 200, { message: 'Concern updated successfully', concern_id: id })
}

// Admin assigns a concern to a staff member.
async function assignConcern(res, user, data, id) {
  if (!canAssignConcern(user)) throw new HttpError(403, 'Only admins can assign concerns')

  const staffId = toId(data.staff_id)
  if (!staffId) throw new HttpError(422, 'A valid staff ID is required')

  const staff = await query(`SELECT id FROM users WHERE id = $1 AND role = 'staff' LIMIT 1`, [staffId])
  if (!staff.rows[0]) throw new HttpError(404, 'Staff account not found')

  const result = await query('UPDATE concerns SET assigned_staff_id = $1, updated_at = now() WHERE id = $2', [
    staffId,
    id,
  ])
  if (result.rowCount === 0) throw new HttpError(404, 'Concern not found')

  sendJson(res, 200, { message: 'Concern assigned successfully' })
}

// Assigned staff (or admin) updates the status and writes a review.
async function updateConcernStatus(res, user, data, id) {
  const result = await tx(async (client) => {
    const found = await client.query('SELECT * FROM concerns WHERE id = $1 FOR UPDATE', [id])
    const concern = found.rows[0]

    if (!concern) throw new HttpError(404, 'Concern not found')
    if (!canUpdateStatus(user, concern)) throw new HttpError(403, 'You cannot update this concern status')

    const newStatus = String(data.status ?? '')
    const remarks = String(data.remarks ?? '').trim()

    if (!isValidStatus(newStatus)) throw new HttpError(422, 'Invalid concern status')

    const oldStatus = concern.status

    if (oldStatus === newStatus) throw new HttpError(409, 'Concern already has this status')

    // Staff cannot re-open a resolved concern.
    if (user.role === 'staff' && oldStatus === 'resolved') {
      throw new HttpError(409, 'A resolved concern cannot be changed by staff')
    }

    // A review is required to close a concern.
    if (newStatus === 'resolved' && remarks === '') {
      throw new HttpError(
        422,
        'Please write a review of the work done before marking the concern as resolved'
      )
    }

    if (remarks.length > 2000) throw new HttpError(422, 'The review must not exceed 2000 characters')

    await client.query(
      `UPDATE concerns
       SET status = $1::text,
           resolved_at = CASE WHEN $1::text = 'resolved' THEN now() ELSE NULL END,
           updated_at = now()
       WHERE id = $2`,
      [newStatus, id]
    )

    await client.query(
      `INSERT INTO status_updates (concern_id, updated_by, old_status, new_status, remarks)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, user.id, oldStatus, newStatus, remarks !== '' ? remarks : null]
    )

    let message = `Your concern "${concern.title}" changed from ${STATUS_LABELS[oldStatus]} to ${STATUS_LABELS[newStatus]}.`
    if (remarks !== '') message += ` Staff review: ${remarks}`

    await client.query('INSERT INTO notifications (user_id, concern_id, message) VALUES ($1, $2, $3)', [
      concern.resident_id,
      id,
      message,
    ])

    return { oldStatus, newStatus }
  })

  sendJson(res, 200, {
    message: 'Concern status updated successfully',
    old_status: result.oldStatus,
    new_status: result.newStatus,
  })
}

export default route(async (req, res) => {
  const user = await requireLogin(req)

  switch (req.method) {
    // GET: concerns according to the user's role.
    case 'GET': {
      let result
      if (user.role === 'admin') {
        result = await query(SELECT_CONCERNS + ORDER)
      } else if (user.role === 'resident') {
        result = await query(SELECT_CONCERNS + ' WHERE concerns.resident_id = $1' + ORDER, [user.id])
      } else if (user.role === 'staff') {
        result = await query(SELECT_CONCERNS + ' WHERE concerns.assigned_staff_id = $1' + ORDER, [user.id])
      } else {
        throw new HttpError(403, 'You do not have permission to view concerns')
      }
      return sendJson(res, 200, { concerns: result.rows })
    }

    // POST: residents submit new concerns, or edit their own (action=edit).
    case 'POST': {
      await requireRole(req, ['resident'])

      let data
      let file = null
      if (isMultipart(req)) {
        const parsed = await readMultipart(req, { maxFileBytes: MAX_PHOTO_BYTES })
        data = parsed.fields
        file = parsed.file
      } else {
        data = await readJson(req)
      }

      if ((data.action ?? '') === 'edit') {
        const id = toId(data.id)
        if (!id) throw new HttpError(422, 'A valid concern ID is required')
        return editConcern(res, user, data, file, id)
      }

      return createConcern(res, user, data, file)
    }

    // PUT: assign staff, or update status.
    case 'PUT': {
      const data = await readJson(req)
      const id = toId(data.id)
      if (!id) throw new HttpError(422, 'A valid concern ID is required')

      const action = data.action ?? ''
      if (action === 'assign') return assignConcern(res, user, data, id)
      if (action === 'status') return updateConcernStatus(res, user, data, id)
      throw new HttpError(422, 'Invalid action. Use assign or status (use POST with action=edit to edit)')
    }

    // DELETE: admins delete a resolved concern.
    case 'DELETE': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const id = toId(data.id)
      if (!id) throw new HttpError(422, 'A valid concern ID is required')

      await tx(async (client) => {
        const found = await client.query('SELECT id, status FROM concerns WHERE id = $1 FOR UPDATE', [id])
        const concern = found.rows[0]
        if (!concern) throw new HttpError(404, 'Concern not found')

        // Business rule: only finished work can be removed.
        if (concern.status !== 'resolved') throw new HttpError(409, 'Only resolved concerns can be deleted')

        // status_updates, notifications and the photo are removed by ON DELETE CASCADE.
        await client.query('DELETE FROM concerns WHERE id = $1', [id])
      })

      return sendJson(res, 200, { message: 'Concern deleted successfully' })
    }

    default:
      throw new HttpError(405, 'Method not allowed')
  }
})
