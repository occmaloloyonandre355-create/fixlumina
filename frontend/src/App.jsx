import { useCallback, useEffect, useState } from 'react'
import { api } from './api.js'
import { formatDate, formatDateTime } from './utils.js'
import {
  ConcernLocationMap,
  FilterTabs,
  StatCard,
  StatusBadge,
} from './components/Common.jsx'
import { ConcernEditForm, ConcernSubmissionForm } from './components/ConcernForms.jsx'
import CategoryManager from './components/CategoryManager.jsx'
import OpenConcernsMap from './components/OpenConcernsMap.jsx'
import StatusHistory from './components/StatusHistory.jsx'

const ROLE_LABELS = { resident: 'Resident', staff: 'Staff', admin: 'Admin' }

const DEMO_ACCOUNTS = [
  { role: 'Resident', email: 'demo.resident@fixlumina.test', password: 'ResidentDemo2026!' },
  { role: 'Staff', email: 'demo.staff@fixlumina.test', password: 'StaffDemo2026!' },
  { role: 'Admin', email: 'demo.admin@fixlumina.test', password: 'AdminDemo2026!' },
]

/* ------------------------------------------------------------------ */
/* Sign in / register                                                  */
/* ------------------------------------------------------------------ */

function LoginForm({ onLogin, onShowRegister }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const result = await api.post('login', { email, password })
      onLogin(result.user)
    } catch (err) {
      setError(err.message)
      setLoading(false)
    }
  }

  return (
    <section className="auth-card">
      <div className="brand-mark">FL</div>
      <p className="eyebrow">COMMUNITY CONCERN REPORTING</p>
      <h1>Welcome to FixLumina</h1>
      <p className="muted">Sign in to report concerns and follow their progress.</p>

      <form onSubmit={submit}>
        <label htmlFor="login-email">Email address</label>
        <input
          id="login-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="username"
          required
        />

        <label htmlFor="login-password">Password</label>
        <input
          id="login-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Enter your password"
          autoComplete="current-password"
          required
        />

        {error && <p className="error">{error}</p>}

        <button className="primary-button full-width" disabled={loading}>
          {loading ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      <div className="demo-accounts">
        <h3>Demo accounts</h3>
        <p className="field-hint">For instructor testing. Select one to fill in the form.</p>
        <div className="demo-buttons">
          {DEMO_ACCOUNTS.map((account) => (
            <button
              key={account.role}
              type="button"
              className="secondary-button small"
              onClick={() => {
                setEmail(account.email)
                setPassword(account.password)
                setError('')
              }}
            >
              {account.role}
            </button>
          ))}
        </div>
      </div>

      <p className="auth-switch">
        Don't have a resident account?{' '}
        <button type="button" className="text-button" onClick={onShowRegister}>
          Create an account
        </button>
      </p>
    </section>
  )
}

function RegisterForm({ onShowLogin }) {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSuccess('')
    setLoading(true)

    try {
      await api.post('register', { full_name: fullName, email, password })
      setSuccess('Registration successful. You can now sign in.')
      setFullName('')
      setEmail('')
      setPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="auth-card">
      <div className="brand-mark">FL</div>
      <p className="eyebrow">JOIN THE COMMUNITY</p>
      <h1>Create a resident account</h1>
      <p className="muted">Register to submit and track community concerns.</p>

      <form onSubmit={submit}>
        <label htmlFor="register-name">Full name</label>
        <input
          id="register-name"
          value={fullName}
          onChange={(event) => setFullName(event.target.value)}
          maxLength={150}
          required
        />

        <label htmlFor="register-email">Email address</label>
        <input
          id="register-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          maxLength={150}
          required
        />

        <label htmlFor="register-password">Password (at least 8 characters)</label>
        <input
          id="register-password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          minLength={8}
          autoComplete="new-password"
          required
        />

        {error && <p className="error">{error}</p>}
        {success && <p className="success">{success}</p>}

        <button className="primary-button full-width" disabled={loading}>
          {loading ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="auth-switch">
        Already registered?{' '}
        <button type="button" className="text-button" onClick={onShowLogin}>
          Sign in
        </button>
      </p>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Shared concern card                                                 */
/* ------------------------------------------------------------------ */

function ConcernCard({
  concern,
  showResident = false,
  showAssignee = false,
  canManageHistory = false,
  children,
}) {
  return (
    <article className="concern-card">
      <div className="concern-heading">
        <div>
          <p className="concern-category">{concern.category_name || 'Community concern'}</p>
          <h3>{concern.title}</h3>
        </div>
        <StatusBadge status={concern.status} />
      </div>

      <p className="concern-description">{concern.description}</p>

      <div className="concern-meta">
        <span>Concern #{concern.id}</span>
        <span>Reported {formatDate(concern.created_at)}</span>
        {showResident && <span>By {concern.resident_name}</span>}
        {showAssignee && (
          <span className={concern.assigned_staff_name ? '' : 'meta-warning'}>
            {concern.assigned_staff_name
              ? `Assigned to ${concern.assigned_staff_name}`
              : 'Not assigned yet'}
          </span>
        )}
      </div>

      {concern.photo_path && (
        <a className="photo-link" href={`/${concern.photo_path}`} target="_blank" rel="noreferrer">
          <img
            className="concern-photo"
            src={`/${concern.photo_path}`}
            alt={`Photo for ${concern.title}`}
            loading="lazy"
          />
          <span>View attached photo</span>
        </a>
      )}

      <ConcernLocationMap concern={concern} />

      {children}

      <StatusHistory
        concernId={concern.id}
        canManage={canManageHistory}
        refreshKey={`${concern.status}-${concern.updated_at}`}
      />
    </article>
  )
}

function EmptyState({ title, text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">◎</div>
      <h3>{title}</h3>
      <p>{text}</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Resident                                                            */
/* ------------------------------------------------------------------ */

function ResidentConcernCard({ concern, onChanged }) {
  const [editing, setEditing] = useState(false)
  const canEdit = concern.status === 'received'

  return (
    <ConcernCard concern={concern} showAssignee>
      <div className="card-actions">
        {canEdit ? (
          <button
            type="button"
            className="secondary-button"
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? 'Close editor' : 'Edit concern'}
          </button>
        ) : (
          <p className="field-hint">
            This concern can no longer be edited because work has already started on it.
          </p>
        )}
      </div>

      {editing && (
        <ConcernEditForm
          concern={concern}
          onCancel={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false)
            await onChanged('Your concern was updated.')
          }}
        />
      )}
    </ConcernCard>
  )
}

function ResidentDashboard({ user }) {
  const [concerns, setConcerns] = useState([])
  const [notifications, setNotifications] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showSubmission, setShowSubmission] = useState(false)
  const [success, setSuccess] = useState('')
  const [refresh, setRefresh] = useState(0)

  const loadDashboard = useCallback(async () => {
    setError('')
    try {
      const [concernData, notificationData] = await Promise.all([
        api.get('concerns'),
        api.get('notifications'),
      ])
      setConcerns(concernData.concerns || [])
      setNotifications(notificationData.notifications || [])
      setRefresh((value) => value + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const openCount = concerns.filter((item) => item.status !== 'resolved').length
  const resolvedCount = concerns.filter((item) => item.status === 'resolved').length

  async function handleSubmitted() {
    setShowSubmission(false)
    setSuccess('Your concern was submitted successfully.')
    await loadDashboard()
  }

  async function handleChanged(message) {
    setSuccess(message || '')
    await loadDashboard()
  }

  return (
    <>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">RESIDENT DASHBOARD</p>
          <h1>Hello, {user.full_name}</h1>
          <p className="muted">Report problems in your community and follow their progress.</p>
        </div>
        {!showSubmission && (
          <button
            className="primary-button"
            onClick={() => {
              setSuccess('')
              setShowSubmission(true)
            }}
          >
            + Add concern
          </button>
        )}
      </div>

      {success && <p className="success">{success}</p>}

      {showSubmission && (
        <ConcernSubmissionForm
          onSubmitted={handleSubmitted}
          onCancel={() => setShowSubmission(false)}
        />
      )}

      <div className="stats-grid">
        <StatCard label="My concerns" value={concerns.length} detail="Total submitted" />
        <StatCard label="Open concerns" value={openCount} detail="Awaiting resolution" />
        <StatCard label="Resolved" value={resolvedCount} detail="Completed concerns" />
        <StatCard label="Notifications" value={notifications.length} detail="Status updates" />
      </div>

      {error && <p className="error">{error}</p>}

      <OpenConcernsMap
        title="My open concerns on the map"
        description="Select a pin to see the concern. Resolved concerns are removed from the map."
        refreshKey={refresh}
      />

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">YOUR REPORTS</p>
            <h2>My concerns</h2>
          </div>
        </div>

        {loading ? (
          <p className="muted">Loading concerns...</p>
        ) : concerns.length === 0 ? (
          <EmptyState
            title="No concerns yet"
            text='Use the "Add concern" button to report your first community concern.'
          />
        ) : (
          <div className="concern-list">
            {concerns.map((concern) => (
              <ResidentConcernCard key={concern.id} concern={concern} onChanged={handleChanged} />
            ))}
          </div>
        )}
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">LATEST UPDATES</p>
            <h2>Notifications</h2>
          </div>
        </div>

        {notifications.length === 0 ? (
          <p className="muted">You don't have any notifications yet.</p>
        ) : (
          <div className="notification-list">
            {notifications.map((item) => (
              <article className="notification-card" key={item.id}>
                <p>{item.message}</p>
                <span>{formatDateTime(item.created_at)}</span>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Staff                                                               */
/* ------------------------------------------------------------------ */

function nextStatusFor(status) {
  return status === 'received' ? 'in_progress' : 'resolved'
}

function StaffConcernCard({ concern, onChanged }) {
  const [nextStatus, setNextStatus] = useState(nextStatusFor(concern.status))
  const [review, setReview] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Keep the form in step with the concern after each update.
  useEffect(() => {
    setNextStatus(nextStatusFor(concern.status))
  }, [concern.status])

  async function updateStatus(event) {
    event.preventDefault()
    setError('')

    if (nextStatus === 'resolved' && review.trim() === '') {
      setError('Please write a review of the work done before marking this concern as resolved.')
      return
    }

    setSaving(true)
    try {
      await api.put('concerns', {
        id: concern.id,
        action: 'status',
        status: nextStatus,
        remarks: review.trim(),
      })
      setReview('')
      await onChanged(
        `"${concern.title}" is now ${nextStatus === 'resolved' ? 'resolved' : 'in progress'}. The resident has been notified.` +
          (nextStatus === 'resolved' ? ' You can find it under the Resolved tab.' : '')
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const needsReview = nextStatus === 'resolved'

  return (
    <ConcernCard concern={concern} showResident>
      {concern.status !== 'resolved' ? (
        <form className="update-form" onSubmit={updateStatus}>
          <label htmlFor={`staff-status-${concern.id}`}>Update status</label>
          <select
            id={`staff-status-${concern.id}`}
            value={nextStatus}
            onChange={(event) => setNextStatus(event.target.value)}
            disabled={saving}
          >
            {concern.status === 'received' && <option value="in_progress">In progress</option>}
            <option value="resolved">Resolved</option>
          </select>

          <label htmlFor={`staff-review-${concern.id}`}>
            {needsReview ? 'Review of the work done (required)' : 'Review / remarks (optional)'}
          </label>
          <textarea
            id={`staff-review-${concern.id}`}
            rows={3}
            value={review}
            onChange={(event) => setReview(event.target.value)}
            maxLength={2000}
            placeholder={
              needsReview
                ? 'Describe what was done to fix the concern...'
                : 'Add a note for the resident, e.g. when the crew will visit...'
            }
            disabled={saving}
          />

          <div className="form-actions">
            <button className="primary-button" disabled={saving}>
              {saving ? 'Saving...' : 'Update status & save review'}
            </button>
          </div>
        </form>
      ) : (
        <p className="field-hint">
          This concern is resolved. Your review is shown in the status history below.
        </p>
      )}

      {error && <p className="error">{error}</p>}
    </ConcernCard>
  )
}

function StaffDashboard({ user }) {
  const [concerns, setConcerns] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('active')
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState('')

  const loadConcerns = useCallback(async () => {
    setError('')
    try {
      const data = await api.get('concerns')
      setConcerns(data.concerns || [])
      setRefresh((value) => value + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadConcerns()
  }, [loadConcerns])

  async function handleChanged(message) {
    setNotice(message || '')
    await loadConcerns()
  }

  const activeCount = concerns.filter((item) => item.status !== 'resolved').length
  const resolvedCount = concerns.length - activeCount

  const visible = concerns.filter((item) => {
    if (filter === 'active') return item.status !== 'resolved'
    if (filter === 'resolved') return item.status === 'resolved'
    return true
  })

  return (
    <>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">STAFF DASHBOARD</p>
          <h1>Welcome, {user.full_name}</h1>
          <p className="muted">Review the community concerns assigned to you and keep residents updated.</p>
        </div>
      </div>

      <div className="stats-grid three">
        <StatCard label="Assigned concerns" value={concerns.length} detail="Total assigned" />
        <StatCard label="Active" value={activeCount} detail="Need attention" />
        <StatCard label="Resolved" value={resolvedCount} detail="Completed" />
      </div>

      {notice && <p className="success" role="status">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <OpenConcernsMap
        title="Where my open concerns are"
        description="Open concerns assigned to you. Select a pin for details."
        refreshKey={refresh}
      />

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">WORK QUEUE</p>
            <h2>Assigned concerns</h2>
          </div>
        </div>

        <FilterTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'active', label: 'Active', count: activeCount },
            { value: 'resolved', label: 'Resolved', count: resolvedCount },
            { value: 'all', label: 'All', count: concerns.length },
          ]}
        />

        {loading ? (
          <p className="muted">Loading concerns...</p>
        ) : visible.length === 0 ? (
          <EmptyState
            title={concerns.length === 0 ? 'No assigned concerns' : 'Nothing here'}
            text={
              concerns.length === 0
                ? 'Concerns assigned to you by the admin will appear here.'
                : 'No concerns match this filter.'
            }
          />
        ) : (
          <div className="concern-list">
            {visible.map((concern) => (
              <StaffConcernCard key={concern.id} concern={concern} onChanged={handleChanged} />
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

function AdminConcernCard({ concern, staff, onChanged }) {
  const [staffId, setStaffId] = useState(
    concern.assigned_staff_id ? String(concern.assigned_staff_id) : ''
  )
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    setStaffId(concern.assigned_staff_id ? String(concern.assigned_staff_id) : '')
  }, [concern.assigned_staff_id])

  async function assignStaff(event) {
    event.preventDefault()
    setError('')

    if (!staffId) {
      setError('Please select a staff member.')
      return
    }

    setSaving(true)
    try {
      await api.put('concerns', {
        id: concern.id,
        action: 'assign',
        staff_id: Number(staffId),
      })
      const member = staff.find((item) => String(item.id) === staffId)
      await onChanged(`Concern #${concern.id} was assigned to ${member ? member.full_name : 'the staff member'}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function deleteConcern() {
    const confirmed = window.confirm(
      `Delete concern #${concern.id} "${concern.title}"? Its photo, status history and notifications will be removed too. This cannot be undone.`
    )
    if (!confirmed) return

    setError('')
    setDeleting(true)

    try {
      await api.delete('concerns', { id: concern.id })
      await onChanged(`Concern #${concern.id} "${concern.title}" was deleted.`)
    } catch (err) {
      setError(err.message)
      setDeleting(false)
    }
  }

  const assigned = Boolean(concern.assigned_staff_id)

  return (
    <ConcernCard concern={concern} showResident showAssignee canManageHistory>
      <form className="update-form" onSubmit={assignStaff}>
        <label htmlFor={`admin-staff-${concern.id}`}>
          {assigned ? 'Reassign to staff' : 'Assign to staff'}
        </label>
        <div className="inline-controls">
          <select
            id={`admin-staff-${concern.id}`}
            value={staffId}
            onChange={(event) => setStaffId(event.target.value)}
            disabled={saving || staff.length === 0}
            required
          >
            <option value="">Select a staff member</option>
            {staff.map((member) => (
              <option key={member.id} value={member.id}>{member.full_name}</option>
            ))}
          </select>
          <button className="primary-button" disabled={saving || staff.length === 0}>
            {saving ? 'Assigning...' : assigned ? 'Reassign' : 'Assign'}
          </button>
        </div>
      </form>

      {staff.length === 0 && (
        <p className="muted">No staff accounts are available to assign.</p>
      )}

      <div className="card-actions between">
        {concern.status === 'resolved' ? (
          <button type="button" className="danger-button" onClick={deleteConcern} disabled={deleting}>
            {deleting ? 'Deleting...' : 'Delete concern'}
          </button>
        ) : (
          <p className="field-hint">A concern can be deleted once it is resolved.</p>
        )}
      </div>

      {error && <p className="error">{error}</p>}
    </ConcernCard>
  )
}

function AdminDashboard() {
  const [concerns, setConcerns] = useState([])
  const [reports, setReports] = useState(null)
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [refresh, setRefresh] = useState(0)
  const [notice, setNotice] = useState('')

  const loadDashboard = useCallback(async () => {
    setError('')
    try {
      const [concernData, reportData, staffData] = await Promise.all([
        api.get('concerns'),
        api.get('reports'),
        api.get('staff'),
      ])

      setConcerns(concernData.concerns || [])
      setReports(reportData)
      setStaff(staffData.staff || [])
      setRefresh((value) => value + 1)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  async function handleChanged(message) {
    setNotice(message || '')
    await loadDashboard()
  }

  const statusTotal = (status) =>
    reports?.by_status?.find((item) => item.status === status)?.total ?? 0

  const count = (predicate) => concerns.filter(predicate).length

  const visible = concerns.filter((item) => {
    if (filter === 'unassigned') return !item.assigned_staff_id && item.status !== 'resolved'
    if (filter === 'all') return true
    return item.status === filter
  })

  return (
    <>
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ADMINISTRATION</p>
          <h1>Admin dashboard</h1>
          <p className="muted">Monitor community reports, assign staff and manage categories.</p>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard label="Total concerns" value={reports?.total_concerns ?? '—'} detail="All submitted reports" />
        <StatCard label="Received" value={statusTotal('received')} detail="New reports" />
        <StatCard label="In progress" value={statusTotal('in_progress')} detail="Being addressed" />
        <StatCard label="Resolved" value={statusTotal('resolved')} detail="Completed reports" />
      </div>

      {notice && <p className="success" role="status">{notice}</p>}
      {error && <p className="error">{error}</p>}

      <OpenConcernsMap
        title="Map of all open concerns"
        description="Every unresolved concern in the community. Select a pin for details."
        refreshKey={refresh}
      />

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ANALYTICS</p>
            <h2>Reports by category</h2>
          </div>
        </div>

        {reports?.by_category?.length ? (
          <div className="category-report">
            {reports.by_category.map((item) => (
              <div className="category-report-row" key={item.category_id}>
                <span>{item.category_name}</span>
                <strong>{item.total}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">Report data is not available yet.</p>
        )}

        <div className="average-card">
          <span>Average resolution time</span>
          <strong>
            {reports?.average_resolution_hours == null
              ? 'Not available yet'
              : `${reports.average_resolution_hours} hours`}
          </strong>
        </div>
      </section>

      <CategoryManager onChanged={loadDashboard} />

      <section className="dashboard-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">SYSTEM OVERVIEW</p>
            <h2>All concerns</h2>
            <p className="muted">Assign each concern to a staff member and remove resolved ones.</p>
          </div>
        </div>

        <FilterTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: 'All', count: concerns.length },
            { value: 'unassigned', label: 'Needs staff', count: count((c) => !c.assigned_staff_id && c.status !== 'resolved') },
            { value: 'received', label: 'Received', count: count((c) => c.status === 'received') },
            { value: 'in_progress', label: 'In progress', count: count((c) => c.status === 'in_progress') },
            { value: 'resolved', label: 'Resolved', count: count((c) => c.status === 'resolved') },
          ]}
        />

        {loading ? (
          <p className="muted">Loading concerns...</p>
        ) : visible.length === 0 ? (
          <EmptyState
            title={concerns.length === 0 ? 'No concerns yet' : 'Nothing here'}
            text={
              concerns.length === 0
                ? 'Submitted community concerns will appear here.'
                : 'No concerns match this filter.'
            }
          />
        ) : (
          <div className="concern-list">
            {visible.map((concern) => (
              <AdminConcernCard
                key={concern.id}
                concern={concern}
                staff={staff}
                onChanged={handleChanged}
              />
            ))}
          </div>
        )}
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* App shell                                                           */
/* ------------------------------------------------------------------ */

export default function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authView, setAuthView] = useState('login')
  const [pageError, setPageError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const [notice, setNotice] = useState('')

  const isStaging = window.location.hostname.includes('-dev.')

  useEffect(() => {
    api.get('me')
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false))
  }, [])

  // The server session ended (for example after a long time away): go back to sign in.
  useEffect(() => {
    function handleExpired() {
      setUser(null)
      setAuthView('login')
      setNotice('Your session has ended. Please sign in again.')
    }

    window.addEventListener('fixlumina:auth-expired', handleExpired)
    return () => window.removeEventListener('fixlumina:auth-expired', handleExpired)
  }, [])

  async function logout() {
    setPageError('')
    setLoggingOut(true)

    try {
      await api.post('logout', {})
      setUser(null)
      setAuthView('login')
      setNotice('')
    } catch (err) {
      setPageError(err.message)
    } finally {
      setLoggingOut(false)
    }
  }

  if (authLoading) {
    return (
      <main className="loading-screen">
        <div className="brand-mark">FL</div>
        <p>Loading FixLumina...</p>
      </main>
    )
  }

  if (!user) {
    return (
      <main className="auth-screen">
        {isStaging && <div className="staging-banner">STAGING — DEVELOPMENT VERSION</div>}
        {notice && <p className="error auth-notice">{notice}</p>}
        {authView === 'register' ? (
          <RegisterForm onShowLogin={() => setAuthView('login')} />
        ) : (
          <LoginForm
            onLogin={(nextUser) => {
              setNotice('')
              setUser(nextUser)
            }}
            onShowRegister={() => setAuthView('register')}
          />
        )}
      </main>
    )
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" onClick={(event) => event.preventDefault()}>
          <span className="brand-mark small">FL</span>
          <span>FixLumina</span>
        </a>

        <div className="account-area">
          <div className="account-details">
            <strong>{user.full_name}</strong>
            <span>{ROLE_LABELS[user.role] || user.role}</span>
          </div>
          <button className="secondary-button" onClick={logout} disabled={loggingOut}>
            {loggingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </header>

      {isStaging && <div className="staging-banner">STAGING — DEVELOPMENT VERSION</div>}

      <main className="dashboard-main">
        {pageError && <p className="error">{pageError}</p>}

        {user.role === 'resident' && <ResidentDashboard user={user} />}
        {user.role === 'staff' && <StaffDashboard user={user} />}
        {user.role === 'admin' && <AdminDashboard />}
        {!['resident', 'staff', 'admin'].includes(user.role) && (
          <p className="error">Your account has an unsupported role.</p>
        )}
      </main>

      <footer className="app-footer">FixLumina Community Concern Reporting System</footer>
    </div>
  )
}
