// Small helpers shared by every API function: JSON in/out, errors, multipart parsing.
import Busboy from 'busboy'

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

// Wrap a handler so thrown HttpErrors become JSON responses and anything else is a safe 500.
export function route(handler) {
  return async function wrapped(req, res) {
    try {
      await handler(req, res)
    } catch (err) {
      if (err instanceof HttpError) {
        return sendJson(res, err.status, { error: err.message })
      }
      console.error(err)
      return sendJson(res, 500, { error: 'Server error' })
    }
  }
}

export function allowMethods(req, methods) {
  if (!methods.includes(req.method)) {
    throw new HttpError(405, 'Method not allowed')
  }
}

export async function readJson(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body
  }
  let raw = ''
  if (typeof req.body === 'string') {
    raw = req.body
  } else if (Buffer.isBuffer(req.body)) {
    raw = req.body.toString('utf8')
  } else {
    for await (const chunk of req) raw += chunk
  }
  try {
    const data = JSON.parse(raw || '{}')
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

export function isMultipart(req) {
  return String(req.headers['content-type'] || '').toLowerCase().startsWith('multipart/form-data')
}

// Parse a multipart form: returns { fields, file } where file is { buffer, mime, filename } or null.
export function readMultipart(req, { maxFileBytes }) {
  return new Promise((resolve, reject) => {
    let busboy
    try {
      busboy = Busboy({ headers: req.headers, limits: { files: 1, fileSize: maxFileBytes, fields: 30 } })
    } catch {
      return reject(new HttpError(422, 'Invalid multipart request body'))
    }

    const fields = {}
    let file = null
    let tooLarge = false

    busboy.on('field', (name, value) => {
      fields[name] = value
    })

    busboy.on('file', (name, stream, info) => {
      const chunks = []
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('limit', () => {
        tooLarge = true
      })
      stream.on('end', () => {
        if (name === 'photo' && (chunks.length > 0 || info.filename)) {
          file = { buffer: Buffer.concat(chunks), mime: info.mimeType, filename: info.filename }
        }
      })
    })

    busboy.on('error', () => reject(new HttpError(422, 'Invalid multipart request body')))
    busboy.on('close', () => {
      if (tooLarge) {
        return reject(new HttpError(413, 'Photo must not exceed 4 MB'))
      }
      if (file && file.buffer.length === 0) file = null
      resolve({ fields, file })
    })

    req.pipe(busboy)
  })
}

// PHP's FILTER_VALIDATE_INT for ids: a positive whole number or null.
export function toId(value) {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 1 ? value : null
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim())
    return Number.isSafeInteger(n) && n >= 1 ? n : null
  }
  return null
}

// Detect the real image type from the first bytes (not from the file name or the browser's claim).
export function sniffImageType(buffer) {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg'
  if (
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png'
  }
  if (
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}
