import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { STATUS_LABELS, formatDateTime } from '../utils.js'
import { StatusBadge } from './Common.jsx'

function HistoryEntry({ entry, canManage, onChanged }) {
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState(entry.new_status)
  const [remarks, setRemarks] = useState(entry.remarks || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event) {
    event.preventDefault()
    setError('')
    setBusy(true)

    try {
      await api.put('status-history', {
        id: entry.id,
        new_status: status,
        remarks,
      })
      setEditing(false)
      await onChanged()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!window.confirm('Delete this status update record? This cannot be undone.')) return

    setError('')
    setBusy(true)

    try {
      await api.delete('status-history', { id: entry.id })
      await onChanged()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  const isStaffReview = entry.updated_by_role === 'staff' && entry.remarks

  return (
    <li className="timeline-item">
      <div className="timeline-heading">
        {entry.old_status ? (
          <span className="timeline-change">
            <StatusBadge status={entry.old_status} />
            <span aria-hidden="true">→</span>
            <StatusBadge status={entry.new_status} />
          </span>
        ) : (
          <span className="timeline-change">
            <strong>Submitted</strong>
            <StatusBadge status={entry.new_status} />
          </span>
        )}
        <span className="timeline-date">{formatDateTime(entry.created_at)}</span>
      </div>

      <p className="timeline-by">
        {entry.updated_by_name} <span className="role-tag">{entry.updated_by_role}</span>
      </p>

      {!editing && entry.remarks && (
        <div className="review-box">
          <span className="review-label">{isStaffReview ? 'Staff review' : 'Note'}</span>
          <p>{entry.remarks}</p>
        </div>
      )}

      {editing && (
        <form className="inline-form" onSubmit={save}>
          <label htmlFor={`history-status-${entry.id}`}>Status</label>
          <select
            id={`history-status-${entry.id}`}
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            disabled={busy}
          >
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <label htmlFor={`history-remarks-${entry.id}`}>Review / note</label>
          <textarea
            id={`history-remarks-${entry.id}`}
            rows={3}
            value={remarks}
            onChange={(event) => setRemarks(event.target.value)}
            disabled={busy}
          />

          <div className="form-actions">
            <button type="button" className="secondary-button small" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </button>
            <button className="primary-button small" disabled={busy}>
              {busy ? 'Saving...' : 'Save record'}
            </button>
          </div>
        </form>
      )}

      {canManage && !editing && (
        <div className="timeline-actions">
          <button type="button" className="text-button" onClick={() => setEditing(true)} disabled={busy}>
            Edit record
          </button>
          <button type="button" className="text-button danger-text" onClick={remove} disabled={busy}>
            Delete record
          </button>
        </div>
      )}

      {error && <p className="error">{error}</p>}
    </li>
  )
}

// Status updates of one concern: who changed the status, when, and the staff review.
export default function StatusHistory({ concernId, canManage = false, refreshKey }) {
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await api.get(`status-history?concern_id=${concernId}`)
      setHistory(data.history || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [concernId])

  useEffect(() => {
    if (open) load()
  }, [open, load, refreshKey])

  return (
    <div className="history-panel">
      <button
        type="button"
        className="text-button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        {open ? 'Hide status history' : 'View status history & reviews'}
      </button>

      {open && (
        <div className="history-body">
          {loading && !history && <p className="muted">Loading history...</p>}
          {error && <p className="error">{error}</p>}
          {history && history.length === 0 && (
            <p className="muted">No status updates have been recorded yet.</p>
          )}
          {history && history.length > 0 && (
            <ol className="timeline">
              {history.map((entry) => (
                <HistoryEntry key={entry.id} entry={entry} canManage={canManage} onChanged={load} />
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  )
}
