// Runs the /api functions on your own computer (port 3000), the same files Vercel runs.
//   1. Put DATABASE_URL and JWT_SECRET in .env.local (see .env.example)
//   2. npm run dev:api          (this file)
//   3. npm run dev:frontend     (in a second terminal, then open http://localhost:5173)
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export function loadEnvFiles() {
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
}

export function createApiServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost')
    const match = url.pathname.match(/^\/api\/([a-z-]+)$/)
    const file = match && path.join(root, 'api', `${match[1]}.js`)

    if (!file || !fs.existsSync(file)) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/json')
      return res.end(JSON.stringify({ error: 'Not found' }))
    }

    try {
      // Vercel pre-parses JSON bodies into req.body; do the same here.
      if (String(req.headers['content-type'] || '').startsWith('application/json')) {
        let raw = ''
        for await (const chunk of req) raw += chunk
        try {
          req.body = JSON.parse(raw || '{}')
        } catch {
          req.body = raw
        }
      }
      const mod = await import(pathToFileURL(file).href)
      await mod.default(req, res)
    } catch (err) {
      console.error(err)
      res.statusCode = 500
      res.end('Server error')
    }
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  loadEnvFiles()
  const port = Number(process.env.PORT) || 3000
  createApiServer().listen(port, () => console.log(`API running at http://localhost:${port}/api/health`))
}
