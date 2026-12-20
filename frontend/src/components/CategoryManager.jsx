import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'

function CategoryRow({ category, onChanged, onMessage }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(category.name)
  const [description, setDescription] = useState(category.description || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const active = Number(category.is_active) === 1

  async function run(action) {
    setError('')
    setBusy(true)

    try {
      const message = await action()
      onMessage(message)
      setEditing(false)
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function save(event) {
    event.preventDefault()
    run(async () => {
      await api.put('categories', { id: category.id, name, description })
      return `Category "${name.trim()}" updated.`
    })
  }

  function remove() {
    const warning = Number(category.concern_count) > 0
      ? `"${category.name}" is used by ${category.concern_count} concern(s). Existing concerns keep it, but residents will no longer be able to choose it. Delete it?`
      : `Delete the category "${category.name}"?`

    if (!window.confirm(warning)) return

    run(async () => {
      await api.delete('categories', { id: category.id })
      return `Category "${category.name}" deleted.`
    })
  }

  function restore() {
    run(async () => {
      await api.put('categories', {
        id: category.id,
        name: category.name,
        description: category.description || '',
        is_active: true,
      })
      return `Category "${category.name}" restored.`
    })
  }

  return (
    <li className={`category-item${active ? '' : ' inactive'}`}>
      {editing ? (
        <form className="inline-form" onSubmit={save}>
          <label htmlFor={`cat-name-${category.id}`}>Name</label>
          <input
            id={`cat-name-${category.id}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
            disabled={busy}
          />
          <label htmlFor={`cat-desc-${category.id}`}>Description</label>
          <input
            id={`cat-desc-${category.id}`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={busy}
          />
          <div className="form-actions">
            <button type="button" className="secondary-button small" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </button>
            <button className="primary-button small" disabled={busy}>
              {busy ? 'Saving...' : 'Save category'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="category-info">
            <strong>{category.name}</strong>
            {!active && <span className="status-badge status-inactive">Deleted</span>}
            {category.description && <p className="muted">{category.description}</p>}
            <span className="field-hint">{category.concern_count} concern(s)</span>
          </div>

          <div className="category-actions">
            <button type="button" className="secondary-button small" onClick={() => setEditing(true)} disabled={busy}>
              Edit
            </button>
            {active ? (
              <button type="button" className="danger-button small" onClick={remove} disabled={busy}>
                Delete
              </button>
            ) : (
              <button type="button" className="primary-button small" onClick={restore} disabled={busy}>
                Restore
              </button>
            )}
          </div>
        </>
      )}

      {error && <p className="error">{error}</p>}
    </li>
  )
}

// Admin-only: create, read, update and delete concern categories.
export default function CategoryManager({ onChanged }) {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    try {
      const data = await api.get('categories?all=1')
      setCategories(data.categories || [])
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  async function afterChange() {
    await load()
    if (onChanged) await onChanged()
  }

  async function create(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setAdding(true)

    try {
      await api.post('categories', { name, description })
      setMessage(`Category "${name.trim()}" added.`)
      setName('')
      setDescription('')
      await afterChange()
    } catch (err) {
      setError(err.message)
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="dashboard-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">MANAGE</p>
          <h2>Concern categories</h2>
          <p className="muted">Residents choose from these categories when reporting a concern.</p>
        </div>
      </div>

      <form className="category-add" onSubmit={create}>
        <div>
          <label htmlFor="category-name">New category name</label>
          <input
            id="category-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="e.g. Garbage collection"
            required
            disabled={adding}
          />
        </div>
        <div>
          <label htmlFor="category-description">Description (optional)</label>
          <input
            id="category-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What kind of concerns belong here?"
            disabled={adding}
          />
        </div>
        <button className="primary-button" disabled={adding}>
          {adding ? 'Adding...' : '+ Add category'}
        </button>
      </form>

      {message && <p className="success">{message}</p>}
      {error && <p className="error">{error}</p>}

      {loading ? (
        <p className="muted">Loading categories...</p>
      ) : (
        <ul className="category-list">
          {categories.map((category) => (
            <CategoryRow
              key={category.id}
              category={category}
              onChanged={afterChange}
              onMessage={setMessage}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
