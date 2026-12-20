import { useEffect, useState } from 'react'
import { MapContainer, TileLayer } from 'react-leaflet'
import { api } from '../api.js'
import { defaultMapCenter, getCoordinates } from '../utils.js'
import { LocationPicker, OSM_ATTRIBUTION, OSM_TILES } from './Common.jsx'

const MAX_PHOTO_BYTES = 15 * 1024 * 1024 // what a person may pick; it is shrunk before upload
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 // the server limit (Vercel accepts requests up to 4.5 MB)
const MAX_EDGE = 1600 // pixels on the longest side

// Phone photos are often 3-8 MB. Shrink them in the browser so the upload always fits.
async function shrinkPhoto(file) {
  if (file.size <= 1024 * 1024 && /^image\/(jpeg|png|webp)$/.test(file.type)) return file

  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file

  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)

  const context = canvas.getContext('2d')
  context.fillStyle = '#ffffff' // PNGs with transparency would turn black as JPEG
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()

  for (const quality of [0.82, 0.7, 0.55]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (blob && blob.size <= MAX_UPLOAD_BYTES) {
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
    }
  }
  return file
}

// One form for both "create" and "edit". Pass `concern` to edit an existing one.
function ConcernForm({ concern, onDone, onCancel }) {
  const isEdit = Boolean(concern)
  const idPrefix = isEdit ? `edit-${concern.id}` : 'new'

  const [categories, setCategories] = useState([])
  const [categoryId, setCategoryId] = useState(isEdit ? String(concern.category_id || '') : '')
  const [title, setTitle] = useState(isEdit ? concern.title || '' : '')
  const [description, setDescription] = useState(isEdit ? concern.description || '' : '')
  const [position, setPosition] = useState(() => (isEdit && getCoordinates(concern)) || defaultMapCenter)
  const [photo, setPhoto] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    api.get('categories')
      .then((data) => {
        if (!active) return
        const items = data.categories || []
        setCategories(items)

        // Preselect the first category, or fall back to it if the concern's category was removed.
        setCategoryId((current) =>
          current && items.some((item) => String(item.id) === current)
            ? current
            : items.length ? String(items[0].id) : ''
        )
      })
      .catch((err) => active && setError(err.message))

    return () => {
      active = false
    }
  }, [])

  async function submit(event) {
    event.preventDefault()
    setError('')

    if (!categoryId) {
      setError('Please select a concern category.')
      return
    }

    if (photo && photo.size > MAX_PHOTO_BYTES) {
      setError('The selected photo must not exceed 15 MB.')
      return
    }

    setLoading(true)
    let uploadPhoto = photo
    try {
      if (photo) uploadPhoto = await shrinkPhoto(photo)
    } catch {
      uploadPhoto = photo
    }

    if (uploadPhoto && uploadPhoto.size > MAX_UPLOAD_BYTES) {
      setError('This photo is too large to upload. Please choose a smaller one.')
      setLoading(false)
      return
    }

    const formData = new FormData()
    formData.append('category_id', categoryId)
    formData.append('title', title.trim())
    formData.append('description', description.trim())
    formData.append('latitude', String(position[0]))
    formData.append('longitude', String(position[1]))
    if (uploadPhoto) formData.append('photo', uploadPhoto)

    if (isEdit) {
      // Edits are sent as POST with action=edit so the photo can travel in the same form.
      formData.append('id', String(concern.id))
      formData.append('action', 'edit')
    }

    try {
      await api.post('concerns', formData)
      await onDone()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="submission-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{isEdit ? 'EDIT YOUR REPORT' : 'NEW COMMUNITY REPORT'}</p>
          <h2>{isEdit ? `Edit concern #${concern.id}` : 'Submit a concern'}</h2>
          <p className="muted">
            {isEdit
              ? 'You can edit this concern while its status is Received.'
              : 'Describe the issue and mark its location on the map.'}
          </p>
        </div>
      </div>

      <form className="concern-form" onSubmit={submit}>
        <label htmlFor={`${idPrefix}-category`}>Category</label>
        <select
          id={`${idPrefix}-category`}
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
          required
          disabled={loading || categories.length === 0}
        >
          <option value="">Select a category</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>{category.name}</option>
          ))}
        </select>

        <label htmlFor={`${idPrefix}-title`}>Concern title</label>
        <input
          id={`${idPrefix}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={200}
          placeholder="e.g. Broken streetlight near the barangay hall"
          required
        />

        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea
          id={`${idPrefix}-description`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={4}
          placeholder="Describe the issue and nearby landmarks..."
          required
        />

        <div className="map-field-heading">
          <div>
            <label>{isEdit ? 'Update concern location' : 'Pin the concern location'}</label>
            <p className="muted">Click anywhere on the map to place or move the marker.</p>
          </div>
          <span className="map-coordinate">{position[0].toFixed(6)}, {position[1].toFixed(6)}</span>
        </div>

        <div className="concern-map">
          <MapContainer center={position} zoom={15} scrollWheelZoom className="leaflet-map">
            <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILES} />
            <LocationPicker position={position} onSelect={setPosition} />
          </MapContainer>
        </div>

        {isEdit && concern.photo_path && (
          <p className="field-hint">
            Current photo:{' '}
            <a href={`/${concern.photo_path}`} target="_blank" rel="noreferrer">View attached photo</a>
          </p>
        )}

        <label htmlFor={`${idPrefix}-photo`}>
          {isEdit ? 'Replace attached photo (optional)' : 'Attach a photo (optional)'}
        </label>
        <input
          id={`${idPrefix}-photo`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setPhoto(event.target.files?.[0] || null)}
          disabled={loading}
        />
        <p className="field-hint">
          Accepted formats: JPG, PNG, or WebP, up to 15 MB. Large photos are shrunk automatically.
          {isEdit && ' Leave this empty to keep the current photo.'}
        </p>
        {photo && <p className="field-hint">Selected: {photo.name}</p>}

        {error && <p className="error">{error}</p>}

        <div className="form-actions">
          <button type="button" className="secondary-button" onClick={onCancel} disabled={loading}>
            Cancel
          </button>
          <button className="primary-button" disabled={loading || categories.length === 0}>
            {loading
              ? (isEdit ? 'Saving changes...' : 'Submitting...')
              : (isEdit ? 'Save changes' : 'Submit concern')}
          </button>
        </div>
      </form>
    </section>
  )
}

export function ConcernSubmissionForm({ onSubmitted, onCancel }) {
  return <ConcernForm onDone={onSubmitted} onCancel={onCancel} />
}

export function ConcernEditForm({ concern, onSaved, onCancel }) {
  return <ConcernForm concern={concern} onDone={onSaved} onCancel={onCancel} />
}
