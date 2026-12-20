// Postgres connection (Neon / Vercel Postgres). Works with the pooled connection string.
import pg from 'pg'
import { HttpError } from './http.js'

// NUMERIC (latitude, longitude, averages) and BIGINT come back as numbers, not strings.
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)))
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)))

let pool

function getPool() {
  if (pool) return pool

  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!connectionString) {
    throw new HttpError(500, 'Database is not configured. Set the DATABASE_URL environment variable.')
  }

  pool = new pg.Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  })

  pool.on('error', (err) => console.error('Idle database client error', err.message))
  return pool
}

// Run one query: const { rows } = await query('SELECT ... WHERE id = $1', [id])
export function query(text, params = []) {
  return getPool().query(text, params)
}

// Run several queries as one all-or-nothing transaction.
export async function tx(work) {
  const client = await getPool().connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (err) {
    try {
      await client.query('ROLLBACK')
    } catch {
      /* ignore rollback failure */
    }
    throw err
  } finally {
    client.release()
  }
}

export const isUniqueViolation = (err) => err && err.code === '23505'
