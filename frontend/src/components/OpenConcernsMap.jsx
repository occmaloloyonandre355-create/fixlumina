import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { api } from '../api.js'
import { defaultMapCenter, formatDate, getCoordinates } from '../utils.js'
import { OSM_ATTRIBUTION, OSM_TILES, StatusBadge, pinIcon } from './Common.jsx'

function FitToPins({ points }) {
  const map = useMap()

  useEffect(() => {
    if (points.length === 0) return

    if (points.length === 1) {
      map.setView(points[0], 16)
      return
    }

    map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 17 })
  }, [map, points])

  return null
}

// Dashboard map of unresolved concerns. The API limits it to what the
// signed-in person may see (admin: all, staff: assigned, resident: own).
export default function OpenConcernsMap({ title, description, refreshKey }) {
  const [concerns, setConcerns] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    api.get('open-concerns')
      .then((data) => {
        if (!active) return
        setConcerns(data.concerns || [])
        setError('')
      })
      .catch((err) => active && setError(err.message))
      .finally(() => active && setLoading(false))

    return () => {
      active = false
    }
  }, [refreshKey])

  const pins = useMemo(
    () =>
      concerns
        .map((concern) => ({ concern, position: getCoordinates(concern) }))
        .filter((item) => item.position),
    [concerns]
  )

  const points = useMemo(() => pins.map((item) => item.position), [pins])

  return (
    <section className="dashboard-section" aria-label="Map of open concerns">
      <div className="section-heading">
        <div>
          <p className="eyebrow">MAP PREVIEW</p>
          <h2>{title}</h2>
          {description && <p className="muted">{description}</p>}
        </div>
        <span className="count-chip">{loading ? '…' : `${pins.length} open`}</span>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="map-legend">
        <span><i className="legend-dot pin-received" /> Received</span>
        <span><i className="legend-dot pin-in_progress" /> In progress</span>
      </div>

      <div className="concern-map dashboard-map">
        <MapContainer center={defaultMapCenter} zoom={14} scrollWheelZoom={false} className="leaflet-map">
          <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILES} />
          <FitToPins points={points} />

          {pins.map(({ concern, position }) => (
            <Marker key={concern.id} position={position} icon={pinIcon(concern.status)}>
              <Popup>
                <div className="map-popup">
                  <strong>{concern.title}</strong>
                  <p>{concern.category_name} · {formatDate(concern.created_at)}</p>
                  <StatusBadge status={concern.status} />
                  <p className="map-popup-text">
                    {concern.description.length > 120
                      ? `${concern.description.slice(0, 120)}…`
                      : concern.description}
                  </p>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      </div>

      {!loading && !error && pins.length === 0 && (
        <p className="field-hint empty-map-note">There are no open concerns to show on the map.</p>
      )}
    </section>
  )
}
