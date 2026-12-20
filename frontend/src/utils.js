export const defaultMapCenter = [8.4542, 124.6319]

export const STATUS_LABELS = {
  received: 'Received',
  in_progress: 'In progress',
  resolved: 'Resolved',
}

// Returns [latitude, longitude] when the concern has a valid location, otherwise null.
export function getCoordinates(concern) {
  if (!concern) return null

  const { latitude, longitude } = concern
  if (latitude === null || latitude === undefined || latitude === '') return null
  if (longitude === null || longitude === undefined || longitude === '') return null

  const lat = Number(latitude)
  const lng = Number(longitude)

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null

  return [lat, lng]
}

export function parseDate(value) {
  if (!value) return null
  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(value) {
  const date = parseDate(value)
  return date ? date.toLocaleDateString() : ''
}

export function formatDateTime(value) {
  const date = parseDate(value)
  return date
    ? date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
    : ''
}
