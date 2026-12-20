import { useState } from 'react'
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { STATUS_LABELS, getCoordinates } from '../utils.js'

// Pins are drawn with CSS, so the map does not depend on any image files.
export function pinIcon(status = 'received') {
  return L.divIcon({
    className: `map-pin pin-${status}`,
    html: '<span></span>',
    iconSize: [26, 28],
    iconAnchor: [13, 28],
    popupAnchor: [0, -26],
  })
}

export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
export const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

export function LocationPicker({ position, onSelect }) {
  useMapEvents({
    click(event) {
      onSelect([event.latlng.lat, event.latlng.lng])
    },
  })

  return position ? <Marker position={position} icon={pinIcon('received')} /> : null
}

export function StatCard({ label, value, detail }) {
  return (
    <article className="stat-card">
      <p className="stat-label">{label}</p>
      <strong className="stat-value">{value}</strong>
      <p className="stat-detail">{detail}</p>
    </article>
  )
}

export function StatusBadge({ status }) {
  return (
    <span className={`status-badge status-${status}`}>
      {STATUS_LABELS[status] || status}
    </span>
  )
}

export function FilterTabs({ value, onChange, options }) {
  return (
    <div className="filter-tabs" role="tablist">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          className={`filter-tab${value === option.value ? ' active' : ''}`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined && <span className="filter-count">{option.count}</span>}
        </button>
      ))}
    </div>
  )
}

// Small map showing where one concern was reported. It opens on request so a
// long list of concerns does not load dozens of maps at once.
export function ConcernLocationMap({ concern }) {
  const [open, setOpen] = useState(false)
  const position = getCoordinates(concern)

  if (!position) {
    return (
      <p className="field-hint location-missing">
        Location coordinates are not available for this concern.
      </p>
    )
  }

  return (
    <div className="concern-location">
      <div className="concern-location-heading">
        <button
          type="button"
          className="text-button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          {open ? 'Hide location map' : 'Show location map'}
        </button>
        <span className="map-coordinate">
          {position[0].toFixed(6)}, {position[1].toFixed(6)}
        </span>
      </div>

      {open && (
        <div className="concern-map concern-location-map">
          <MapContainer center={position} zoom={16} scrollWheelZoom={false} className="leaflet-map">
            <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILES} />
            <Marker position={position} icon={pinIcon(concern.status)} />
          </MapContainer>
        </div>
      )}
    </div>
  )
}
