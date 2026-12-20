import { query, isUniqueViolation } from '../lib/db.js'
import { requireLogin, requireRole } from '../lib/auth.js'
import { route, readJson, sendJson, toId, HttpError } from '../lib/http.js'

const TRUE_VALUES = ['1', 'true', 'on', 'yes']

export default route(async (req, res) => {
  const user = await requireLogin(req)
  const url = new URL(req.url, 'http://localhost')

  switch (req.method) {
    // GET: active categories. Admins can add ?all=1 to include inactive ones.
    case 'GET': {
      let result
      if (user.role === 'admin' && url.searchParams.has('all')) {
        result = await query(
          `SELECT categories.id, categories.name, categories.description,
                  categories.is_active::int AS is_active,
                  (SELECT COUNT(*)::int FROM concerns WHERE concerns.category_id = categories.id) AS concern_count
           FROM categories
           ORDER BY categories.is_active DESC, categories.name ASC`
        )
      } else {
        result = await query(
          `SELECT id, name, description FROM categories WHERE is_active ORDER BY name ASC`
        )
      }
      return sendJson(res, 200, { categories: result.rows })
    }

    // POST: add a category (admin only).
    case 'POST': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const name = String(data.name ?? '').trim()
      const description = String(data.description ?? '').trim()

      if (name === '' || name.length > 100) {
        throw new HttpError(422, 'Category name is required (maximum 100 characters)')
      }

      try {
        const { rows } = await query(
          'INSERT INTO categories (name, description) VALUES ($1, $2) RETURNING id',
          [name, description !== '' ? description : null]
        )
        return sendJson(res, 201, { message: 'Category created successfully', id: rows[0].id })
      } catch (err) {
        if (isUniqueViolation(err)) throw new HttpError(409, 'This category already exists')
        throw err
      }
    }

    // PUT: update a category (admin only). Optional is_active restores or hides it.
    case 'PUT': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const id = toId(data.id)
      const name = String(data.name ?? '').trim()
      const description = String(data.description ?? '').trim()

      if (!id) throw new HttpError(422, 'A valid category ID is required')
      if (name === '' || name.length > 100) {
        throw new HttpError(422, 'Category name is required (maximum 100 characters)')
      }

      const hasActive = Object.prototype.hasOwnProperty.call(data, 'is_active')
      const isActive = hasActive ? TRUE_VALUES.includes(String(data.is_active).toLowerCase()) : null

      try {
        const result = await query(
          `UPDATE categories
           SET name = $1, description = $2, is_active = COALESCE($3::boolean, is_active)
           WHERE id = $4`,
          [name, description !== '' ? description : null, isActive, id]
        )
        if (result.rowCount === 0) throw new HttpError(404, 'Category not found')
        return sendJson(res, 200, { message: 'Category updated successfully' })
      } catch (err) {
        if (isUniqueViolation(err)) throw new HttpError(409, 'This category name already exists')
        throw err
      }
    }

    // DELETE: deactivate a category (admin only). Soft delete keeps old concerns intact.
    case 'DELETE': {
      await requireRole(req, ['admin'])
      const data = await readJson(req)
      const id = toId(data.id)
      if (!id) throw new HttpError(422, 'A valid category ID is required')

      const { rows } = await query('SELECT id, is_active FROM categories WHERE id = $1 LIMIT 1', [id])
      if (!rows[0]) throw new HttpError(404, 'Category not found')
      if (!rows[0].is_active) return sendJson(res, 200, { message: 'Category is already inactive' })

      await query('UPDATE categories SET is_active = FALSE WHERE id = $1', [id])
      return sendJson(res, 200, { message: 'Category deactivated successfully' })
    }

    default:
      throw new HttpError(405, 'Method not allowed')
  }
})
