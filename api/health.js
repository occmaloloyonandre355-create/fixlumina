import { query } from '../lib/db.js'
import { route, sendJson } from '../lib/http.js'

// Check whether the API and database are working.
export default route(async (req, res) => {
  let db = 'ok'
  try {
    await query('SELECT 1')
  } catch (err) {
    console.error(err.message)
    db = 'error'
  }
  sendJson(res, 200, { api: 'ok', db, runtime: process.version, time: new Date().toISOString() })
})
