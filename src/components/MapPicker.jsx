import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import '../styles/form.css'
import { MASBATE_PLACES, PLACE_COORDS, MASBATE_BOUNDS } from '../data/masbate.js'
import GEO from '../data/masbate-geo.json'

// Real map of Masbate province.
//  • Boundaries: official municipality polygons (PSA / NAMRIA via OCHA COD-AB, CC BY-IGO), bundled in masbate-geo.json,
//    so the real coastlines and borders always show, with no API key and no internet.
//  • Backdrop: Satellite (Esri World Imagery) or Street (OpenStreetMap). Neither needs a key. If tiles cannot load,
//    the map falls back to "Plain" (just the real boundaries) by itself.
const MODES = { satellite: 'Satellite', street: 'Street', plain: 'Plain' }
const TILES = {
  satellite: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', maxNativeZoom: 17, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' },
  street: { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', maxNativeZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
}
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

export default function MapPicker({ value, onPick, onClose, title = 'Choose location' }) {
  const box = useRef(null); const map = useRef(null); const geo = useRef(null); const tiles = useRef(null); const labels = useRef(null); const errs = useRef(0)
  const [sel, setSel] = useState(MASBATE_PLACES.includes(value) ? value : '')
  const [mode, setMode] = useState('satellite')
  const [hint, setHint] = useState('')
  const selRef = useRef(sel); selRef.current = sel
  const modeRef = useRef(mode); modeRef.current = mode

  const style = (feature) => {
    const on = feature.properties.name === selRef.current; const plain = modeRef.current === 'plain'; const sat = modeRef.current === 'satellite'
    return {
      color: on ? css('--gh-green') || '#1f883d' : sat ? '#ffffff' : css('--gh-muted') || '#656d76',
      weight: on ? 3 : 1.2, opacity: on ? 1 : sat ? .85 : .9, lineJoin: 'round',
      fillColor: on ? css('--gh-green') || '#1f883d' : css('--gh-canvas') || '#fff',
      fillOpacity: on ? (plain ? .55 : .4) : plain ? 1 : 0.02,
    }
  }

  useEffect(() => {
    const m = L.map(box.current, { minZoom: 8, maxZoom: 16, maxBounds: L.latLngBounds(MASBATE_BOUNDS), maxBoundsViscosity: .9, zoomControl: false, attributionControl: true, zoomSnap: .5 })
    map.current = m
    L.control.zoom({ position: 'bottomright' }).addTo(m)
    m.attributionControl.addAttribution('Boundaries: PSA, NAMRIA via OCHA COD-AB (CC BY-IGO)')
    geo.current = L.geoJSON(GEO, {
      style,
      onEachFeature: (f, layer) => {
        layer.on('click', () => { setSel(f.properties.name); setHint('') })
        layer.on('mouseover', () => f.properties.name !== selRef.current && layer.setStyle({ weight: 2.5, fillOpacity: modeRef.current === 'plain' ? 1 : .15, fillColor: css('--gh-blue') || '#0969da', color: css('--gh-blue') || '#0969da' }))
        layer.on('mouseout', () => geo.current.resetStyle(layer))
        layer.getElement?.()?.setAttribute?.('tabindex', '0')
      },
    }).addTo(m)
    m.fitBounds(geo.current.getBounds(), { padding: [8, 8] })
    labels.current = L.layerGroup()
    MASBATE_PLACES.forEach((name) => L.marker(PLACE_COORDS[name], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'pb-label-pin', html: `<span>${name}</span>`, iconSize: [0, 0] }) }).addTo(labels.current))
    const lab = () => { const show = m.getZoom() >= 10; show ? !m.hasLayer(labels.current) && labels.current.addTo(m) : m.hasLayer(labels.current) && m.removeLayer(labels.current) }
    m.on('zoomend', lab); lab()
    m.on('click', () => setHint('Tap a municipality to select it.'))
    setTimeout(() => { m.invalidateSize(); m.fitBounds(geo.current.getBounds(), { padding: [8, 8] }) }, 80)
    return () => m.remove()
  }, [])

  // backdrop tiles
  useEffect(() => {
    const m = map.current; if (!m) return
    if (tiles.current) { m.removeLayer(tiles.current); tiles.current = null }
    errs.current = 0
    if (mode !== 'plain') {
      const t = TILES[mode]
      tiles.current = L.tileLayer(t.url, { maxZoom: 16, maxNativeZoom: t.maxNativeZoom, attribution: t.attribution, crossOrigin: true })
        .on('tileerror', () => { if (++errs.current === 6) { setHint('Map photos could not load, so this is the plain official map.'); setMode('plain') } })
        .on('tileload', () => { errs.current = 0 })
        .addTo(m)
      tiles.current.bringToBack()
    }
    geo.current?.setStyle(style)
  }, [mode])

  // selection highlight + label highlight
  useEffect(() => {
    geo.current?.setStyle(style)
    geo.current?.eachLayer((l) => l.feature.properties.name === sel && l.bringToFront())
    labels.current?.eachLayer((mk, i) => mk.getElement()?.classList.toggle('on', false))
    labels.current?.eachLayer((mk) => { const el = mk.getElement(); if (el) el.classList.toggle('on', el.textContent === sel) })
  }, [sel, mode])

  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [onClose])

  const focus = (name) => {
    setSel(name); setHint('')
    const l = geo.current?.getLayers().find((x) => x.feature.properties.name === name)
    if (l) map.current.flyToBounds(l.getBounds(), { padding: [30, 30], maxZoom: 12, duration: .6 })
  }

  return createPortal(
    <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-end align-items-md-center justify-content-center" style={{ zIndex: 3000, background: 'rgba(1,4,9,.6)' }} role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pb-sheet w-100 d-flex flex-column" style={{ maxWidth: 640, height: '90vh', maxHeight: 780 }}>
        <div className="pb-handle d-md-none" />
        <div className="d-flex justify-content-between align-items-center px-3 pt-3 pb-2">
          <div><div className="fw-bold fs-5 lh-1">{title}</div><small className="text-secondary">Masbate Province · tap a municipality</small></div>
          <button type="button" className="btn btn-light d-flex align-items-center justify-content-center" style={{ width: 34, height: 34 }} aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <div className="px-3"><div className="pb-quick">{MASBATE_PLACES.map((n) => <button key={n} type="button" onClick={() => focus(n)} className={`btn btn-sm pb-chip ${sel === n ? 'btn-primary' : 'btn-light'}`}>{n}</button>)}</div></div>

        <div className="flex-grow-1 mx-3" style={{ minHeight: 0 }}>
          <div className={`pb-map h-100 w-100 mode-${mode}`}>
            <div ref={box} className="h-100 w-100" />
            <div className="pb-layers" role="group" aria-label="Map style">{Object.entries(MODES).map(([k, t]) => <button key={k} type="button" className={mode === k ? 'on' : ''} onClick={() => { setMode(k); setHint('') }}>{t}</button>)}</div>
          </div>
        </div>

        <div className="p-3">
          <div className="pb-picked mb-2">
            <span className="pb-place-icon" style={sel ? { background: 'var(--gh-green)', borderColor: 'var(--gh-green)', color: '#fff' } : undefined}><svg className="bi bi-md"><use href="/instagram-icons/sprite.svg#bi-geo-alt" /></svg></span>
            <div className="flex-grow-1"><div className="fw-bold">{sel || 'No place selected'}</div><small className="text-secondary">{hint || (sel ? 'Masbate Province' : 'Tap a municipality on the map or pick a name above. Pinch or scroll to zoom.')}</small></div>
          </div>
          <button type="button" className="btn btn-primary w-100 fw-bold py-2" disabled={!sel} onClick={() => { onPick(sel); onClose() }}>Confirm location</button>
        </div>
      </div>
    </div>, document.body)
}
