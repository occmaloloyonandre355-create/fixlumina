// End-to-end test of the whole API against a real Postgres database.
//   DATABASE_URL=postgres://... npm run test:api
// It starts the API locally, runs through login, logout, upload, add/edit/update/resolve, roles and
// the admin features, and prints PASS or FAIL for each check. It RESETS the database (runs database.sql first).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { createApiServer } from './dev-server.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
process.env.JWT_SECRET = process.env.JWT_SECRET || 'local-test-secret-please-change-0123456789'

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL first (a throwaway database: this test resets it).')
  process.exit(1)
}

// 1. Reset the database.
const setup = new pg.Client({ connectionString: process.env.DATABASE_URL })
await setup.connect()
await setup.query(fs.readFileSync(path.join(root, 'database.sql'), 'utf8'))
await setup.end()

// 2. Serve /api/<name> with the real handler files, the way Vercel does.
const server = createApiServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const BASE = `http://127.0.0.1:${server.address().port}/api/`

// A tiny "browser": keeps the session cookie between calls.
function client() {
  let cookie = ''
  async function call(method, endpoint, body) {
    const headers = {}
    let payload
    if (body instanceof FormData) payload = body
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json'
      payload = JSON.stringify(body)
    }
    if (cookie) headers.Cookie = cookie
    const response = await fetch(BASE + endpoint, { method, headers, body: payload })
    const set = response.headers.get('set-cookie')
    if (set) {
      const pair = set.split(';')[0]
      cookie = pair.endsWith('=') ? '' : pair
    }
    const type = response.headers.get('content-type') || ''
    const data = type.includes('json') ? await response.json() : Buffer.from(await response.arrayBuffer())
    return { status: response.status, data, type, headers: response.headers, set }
  }
  return {
    get: (e) => call('GET', e),
    post: (e, b) => call('POST', e, b ?? {}),
    put: (e, b) => call('PUT', e, b),
    del: (e, b) => call('DELETE', e, b),
    clearCookie: () => { cookie = '' },
    hasCookie: () => Boolean(cookie),
  }
}

let passed = 0
let failed = 0
function check(name, condition, extra = '') {
  if (condition) { passed++; console.log(`  PASS  ${name}`) }
  else { failed++; console.log(`  FAIL  ${name} ${extra}`) }
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)])

function concernForm({ title = 'Pothole near the school', category_id = 2, photo, photoType = 'image/png', photoName = 'p.png', extra = {} } = {}) {
  const form = new FormData()
  form.append('category_id', String(category_id))
  form.append('title', title)
  form.append('description', 'Deep hole in the road')
  form.append('latitude', '8.4551')
  form.append('longitude', '124.6322')
  for (const [k, v] of Object.entries(extra)) form.append(k, v)
  if (photo) form.append('photo', new Blob([photo], { type: photoType }), photoName)
  return form
}

try {
  const anon = client()
  const resident = client()
  const staff = client()
  const admin = client()
  const other = client()
  let r

  console.log('\nHealth and login')
  r = await anon.get('health')
  check('health: api and db ok', r.status === 200 && r.data.api === 'ok' && r.data.db === 'ok')
  r = await anon.get('concerns')
  check('concerns without login is 401', r.status === 401)
  r = await anon.post('login', { email: 'demo.resident@fixlumina.test', password: 'wrong-password' })
  check('wrong password is 401', r.status === 401)
  r = await anon.post('login', { email: 'nobody@x.test', password: 'whatever12' })
  check('unknown email is 401', r.status === 401)
  r = await anon.post('login', { email: '', password: '' })
  check('empty login is 422', r.status === 422)
  r = await resident.post('login', { email: 'demo.resident@fixlumina.test', password: 'ResidentDemo2026!' })
  check('resident logs in (PHP bcrypt hash works)', r.status === 200 && r.data.user.role === 'resident')
  check('session cookie is HttpOnly', /HttpOnly/i.test(r.set || '') && /SameSite=Lax/i.test(r.set || ''))
  r = await staff.post('login', { email: 'demo.staff@fixlumina.test', password: 'StaffDemo2026!' })
  check('staff logs in', r.status === 200 && r.data.user.role === 'staff')
  r = await admin.post('login', { email: 'demo.admin@fixlumina.test', password: 'AdminDemo2026!' })
  check('admin logs in', r.status === 200 && r.data.user.role === 'admin')
  r = await resident.get('me')
  check('me returns the signed-in user', r.status === 200 && r.data.user.email === 'demo.resident@fixlumina.test')

  console.log('\nRegister')
  r = await other.post('register', { full_name: 'Second Resident', email: 'second@example.test', password: 'short' })
  check('short password rejected (422)', r.status === 422)
  r = await other.post('register', { full_name: 'Second Resident', email: 'not-an-email', password: 'longenough1' })
  check('bad email rejected (422)', r.status === 422)
  r = await other.post('register', { full_name: 'Second Resident', email: 'second@example.test', password: 'longenough1' })
  check('registration works (201)', r.status === 201)
  r = await other.post('register', { full_name: 'Second Resident', email: 'SECOND@example.test', password: 'longenough1' })
  check('duplicate email is 409', r.status === 409)
  r = await other.post('login', { email: 'second@example.test', password: 'longenough1' })
  check('new resident can log in (hash created here)', r.status === 200)

  console.log('\nCategories')
  r = await resident.get('categories')
  check('resident sees 4 active categories', r.status === 200 && r.data.categories.length === 4)
  r = await resident.post('categories', { name: 'Hack' })
  check('resident cannot add a category (403)', r.status === 403)
  r = await admin.post('categories', { name: 'Waste collection', description: 'Missed garbage pickup' })
  check('admin adds a category (201)', r.status === 201 && r.data.id > 0)
  const newCat = r.data.id
  r = await admin.post('categories', { name: 'Waste collection' })
  check('duplicate category is 409', r.status === 409)
  r = await admin.put('categories', { id: newCat, name: 'Garbage collection', description: 'Updated' })
  check('admin edits a category', r.status === 200)
  r = await admin.del('categories', { id: newCat })
  check('admin deletes (deactivates) a category', r.status === 200)
  r = await admin.get('categories?all=1')
  const inactive = r.data.categories.find((c) => c.id === newCat)
  check('admin list shows it inactive with a count', inactive && inactive.is_active === 0 && inactive.concern_count === 0)
  r = await admin.put('categories', { id: newCat, name: 'Garbage collection', is_active: true })
  check('admin restores the category', r.status === 200)
  r = await admin.get('categories?all=1')
  check('restored category is active (1)', r.data.categories.find((c) => c.id === newCat).is_active === 1)
  r = await admin.put('categories', { id: 99999, name: 'x' })
  check('editing a missing category is 404', r.status === 404)

  console.log('\nAdd concern with a photo')
  r = await resident.post('concerns', concernForm({ title: '', photo: PNG }))
  check('empty title rejected (422)', r.status === 422)
  r = await resident.post('concerns', concernForm({ category_id: 9999 }))
  check('unknown category rejected (422)', r.status === 422)
  r = await resident.post('concerns', concernForm({ photo: Buffer.from('this is not an image at all'), photoName: 'fake.png' }))
  check('fake image (text renamed .png) rejected (422)', r.status === 422)
  r = await resident.post('concerns', concernForm({ photo: Buffer.concat([PNG, Buffer.alloc(4.2 * 1024 * 1024)]) }))
  check('photo over 4 MB rejected (413)', r.status === 413)
  r = await resident.post('concerns', concernForm({ photo: PNG }))
  check('resident submits a concern with a photo (201)', r.status === 201 && r.data.status === 'received')
  const cid = r.data.concern_id
  r = await resident.get('concerns')
  const mine = r.data.concerns.find((c) => c.id === cid)
  check('concern is listed with category, resident name and photo_path', mine && mine.category_name === 'Road Damage' && mine.resident_name && mine.photo_path?.startsWith('api/photo?id='))
  check('latitude is a number', typeof mine.latitude === 'number')
  const photoUrl = mine.photo_path
  r = await resident.get(photoUrl.replace(/^api\//, ''))
  check('owner downloads the photo (same bytes, image/png)', r.status === 200 && r.type.includes('image/png') && Buffer.compare(r.data, PNG) === 0)
  r = await anon.get(photoUrl.replace(/^api\//, ''))
  check('photo needs login (401)', r.status === 401)
  r = await other.get(photoUrl.replace(/^api\//, ''))
  check("another resident cannot see the photo (403)", r.status === 403)
  r = await admin.get(photoUrl.replace(/^api\//, ''))
  check('admin can see the photo', r.status === 200)
  r = await other.get('concerns')
  check("another resident cannot see this concern in their list", r.status === 200 && !r.data.concerns.some((c) => c.id === cid))
  r = await resident.get(`status-history?concern_id=${cid}`)
  check('first history entry written on submit', r.status === 200 && r.data.history.length === 1 && r.data.history[0].new_status === 'received')

  console.log('\nEdit concern')
  r = await other.post('concerns', concernForm({ extra: { action: 'edit', id: String(cid), title: 'Hijack' } }))
  check("another resident cannot edit it (403)", r.status === 403)
  r = await resident.post('concerns', concernForm({ title: 'Pothole near the school (edited)', photo: JPEG, photoType: 'image/jpeg', photoName: 'p.jpg', extra: { action: 'edit', id: String(cid) } }))
  check('owner edits title and replaces the photo', r.status === 200)
  r = await resident.get('concerns')
  const edited = r.data.concerns.find((c) => c.id === cid)
  check('edit is saved and the photo URL changed or kept valid', edited.title.endsWith('(edited)') && edited.photo_path)
  r = await resident.get(edited.photo_path.replace(/^api\//, ''))
  check('new photo is served as JPEG', r.status === 200 && r.type.includes('image/jpeg'))
  r = await resident.post('concerns', concernForm({ title: 'Edit without photo', extra: { action: 'edit', id: String(cid) } }))
  r = await resident.get('concerns')
  check('editing without a photo keeps the old photo', r.data.concerns.find((c) => c.id === cid).photo_path)
  r = await resident.post('concerns', { action: 'edit', id: cid, category_id: 1, title: 'JSON edit', description: 'd', latitude: 8.45, longitude: 124.63 })
  check('edit also works with JSON', r.status === 200)

  console.log('\nRoles')
  r = await resident.put('concerns', { action: 'assign', id: cid, staff_id: 2 })
  check('resident cannot assign (403)', r.status === 403)
  r = await resident.put('concerns', { action: 'status', id: cid, status: 'resolved', remarks: 'x' })
  check('resident cannot change status (403)', r.status === 403)
  r = await resident.del('concerns', { id: cid })
  check('resident cannot delete (403)', r.status === 403)
  r = await staff.post('concerns', concernForm())
  check('staff cannot submit concerns (403)', r.status === 403)
  r = await resident.get('reports')
  check('resident cannot see reports (403)', r.status === 403)
  r = await resident.get('staff')
  check('resident cannot list staff (403)', r.status === 403)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'in_progress' })
  check('staff cannot update a concern not assigned to them (403)', r.status === 403)

  console.log('\nAdmin assigns, staff updates, resident is notified')
  r = await admin.get('staff')
  const staffId = r.data.staff[0].id
  check('admin sees the staff list', r.status === 200 && staffId > 0)
  r = await admin.put('concerns', { action: 'assign', id: cid, staff_id: 9999 })
  check('assigning to a missing staff account is 404', r.status === 404)
  r = await admin.put('concerns', { action: 'assign', id: cid, staff_id: staffId })
  check('admin assigns the concern', r.status === 200)
  r = await staff.get('concerns')
  check('staff now sees it (and only assigned ones)', r.data.concerns.some((c) => c.id === cid) && r.data.concerns.every((c) => c.assigned_staff_id === staffId))
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'banana' })
  check('invalid status is 422', r.status === 422)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'received' })
  check('same status is 409', r.status === 409)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'in_progress', remarks: 'Crew is on the way' })
  check('staff sets In progress', r.status === 200 && r.data.old_status === 'received' && r.data.new_status === 'in_progress')
  r = await resident.post('concerns', concernForm({ extra: { action: 'edit', id: String(cid) } }))
  check('resident cannot edit once it is In progress (403)', r.status === 403)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'resolved', remarks: '   ' })
  check('resolving without a review is 422', r.status === 422)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'resolved', remarks: 'Hole filled and compacted.' })
  check('staff resolves with a review', r.status === 200)
  r = await staff.put('concerns', { action: 'status', id: cid, status: 'in_progress' })
  check('staff cannot re-open a resolved concern (409)', r.status === 409)
  r = await resident.get('notifications')
  const note = r.data.notifications.find((n) => n.concern_id === cid && n.message.includes('Resolved'))
  check('resident was notified, with the review text', note && note.message.includes('Hole filled and compacted.') && note.is_read === 0)
  r = await staff.get('notifications')
  check('staff cannot read notifications (403)', r.status === 403)
  r = await resident.get(`status-history?concern_id=${cid}`)
  check('history shows 3 entries with who did it', r.data.history.length === 3 && r.data.history[0].updated_by_role === 'staff')
  r = await other.get(`status-history?concern_id=${cid}`)
  check("another resident cannot read this history (403)", r.status === 403)

  console.log('\nMap and reports')
  r = await resident.get('open-concerns')
  check('resident map shows only own open concerns', r.status === 200 && r.data.concerns.every((c) => c.status !== 'resolved'))
  r = await other.get('open-concerns')
  check('other resident map is empty', r.status === 200 && r.data.total === 0)
  r = await admin.get('open-concerns')
  check('admin map shows all open concerns (2 sample)', r.status === 200 && r.data.total === 2)
  r = await admin.get('reports')
  check('reports: totals, by category, by status', r.status === 200 && r.data.total_concerns === 4 && r.data.by_category.length === 5 && r.data.by_status.length === 3)
  check('reports: average resolution hours is a number', typeof r.data.average_resolution_hours === 'number')

  console.log('\nAdmin edits history, deletes concerns')
  r = await admin.get(`status-history?concern_id=${cid}`)
  const entry = r.data.history[0]
  r = await admin.put('status-history', { id: entry.id, new_status: 'resolved', remarks: 'Corrected review' })
  check('admin edits a history record', r.status === 200)
  r = await resident.put('status-history', { id: entry.id, new_status: 'received' })
  check('resident cannot edit history (403)', r.status === 403)
  r = await admin.del('status-history', { id: entry.id })
  check('admin deletes a history record', r.status === 200)
  r = await admin.del('status-history', { id: entry.id })
  check('deleting it again is 404', r.status === 404)
  r = await admin.get('concerns')
  const inProgress = r.data.concerns.find((c) => c.status === 'in_progress')
  r = await admin.del('concerns', { id: inProgress.id })
  check('cannot delete a concern that is not resolved (409)', r.status === 409)
  r = await admin.del('concerns', { id: cid })
  check('admin deletes a resolved concern', r.status === 200)
  r = await resident.get(photoUrl.replace(/^api\//, ''))
  check('its photo is gone too (404)', r.status === 404)
  r = await resident.get('notifications')
  check('its notifications cascaded away', !r.data.notifications.some((n) => n.concern_id === cid))

  console.log('\nLogout')
  r = await resident.post('logout')
  check('logout succeeds and clears the cookie', r.status === 200 && /Max-Age=0/.test(r.set || ''))
  r = await resident.get('me')
  check('after logout, me is 401', r.status === 401)
  r = await resident.get('concerns')
  check('after logout, concerns is 401', r.status === 401)
  r = await anon.post('logout')
  check('logout without a session is 401', r.status === 401)
  const bad = client()
  bad.clearCookie()
  r = await bad.get('categories')
  check('no cookie means no access', r.status === 401)
} catch (err) {
  failed++
  console.error('\nTEST CRASHED:', err)
} finally {
  server.close()
  console.log(`\n${passed} passed, ${failed} failed`)
  process.exit(failed === 0 ? 0 : 1)
}
