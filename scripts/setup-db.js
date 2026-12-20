// Creates the tables and sample data in the database named by DATABASE_URL.
//   Windows PowerShell:  $env:DATABASE_URL="postgres://..." ; npm run db:setup
//   Mac / Linux:         DATABASE_URL="postgres://..." npm run db:setup
// You can also keep DATABASE_URL in a .env.local file (see .env.example).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// Tiny .env reader so you do not need an extra package.
for (const name of ['.env.local', '.env']) {
  const file = path.join(root, name)
  if (!fs.existsSync(file)) continue
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '')
    }
  }
}

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
if (!url) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.')
  process.exit(1)
}

const sql = fs.readFileSync(path.join(root, 'database.sql'), 'utf8')
const client = new pg.Client({ connectionString: url })

try {
  await client.connect()
  await client.query(sql)
  const { rows } = await client.query('SELECT (SELECT COUNT(*) FROM users)::int AS users, (SELECT COUNT(*) FROM concerns)::int AS concerns')
  console.log(`Database ready: ${rows[0].users} users, ${rows[0].concerns} sample concerns.`)
} catch (err) {
  console.error('Database setup failed:', err.message)
  process.exitCode = 1
} finally {
  await client.end()
}
