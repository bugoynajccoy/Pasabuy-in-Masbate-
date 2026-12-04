import { useState } from 'react'
import { MASBATE_PLACES } from '../data/masbate.js'
import MapPicker from './MapPicker.jsx'
import '../styles/form.css'

// Location = tap the card, pick a municipality on the Masbate map, plus an optional landmark such as "Goldilocks".
// Controlled: pass town/place + onTown/onPlace.  Uncontrolled (plain <form>): pass nameTown/namePlace + defaultTown/defaultPlace (a hidden input carries the value).
// noLandmark hides the landmark box (used for the profile location).
export default function PlacePicker({ label, town, place, onTown, onPlace, nameTown, namePlace, defaultTown = '', defaultPlace = '', landmarkHint = 'Landmark or store (optional)', noLandmark = false }) {
  const controlled = !!onTown
  const [inner, setInner] = useState(MASBATE_PLACES.includes(defaultTown) ? defaultTown : '')
  const [open, setOpen] = useState(false)
  const v = controlled ? (town || '') : inner
  const pick = (name) => (controlled ? onTown(name) : setInner(name))
  return (
    <div className="w-100 mb-2">
      <label className="form-label pb-label mb-1">{label}</label>
      <button type="button" className={`pb-place ${v ? 'has' : ''}`} onClick={() => setOpen(true)} aria-label={`${label}: ${v || 'choose on map'}`}>
        <span className="pb-place-icon"><svg className="bi bi-md"><use href="/instagram-icons/sprite.svg#bi-geo-alt" /></svg></span>
        <span className="flex-grow-1">
          <span className="d-block fw-bold">{v || 'Choose on map'}</span>
          <small className="text-secondary">{v ? 'Masbate · tap to change' : 'Tap to open the map'}</small>
        </span>
        <span className="pb-place-go" aria-hidden="true">›</span>
      </button>
      {!controlled && nameTown && <input type="hidden" name={nameTown} value={inner} />}
      {!noLandmark && <input className="form-control pb-field mt-1" name={namePlace} maxLength={60} placeholder={landmarkHint} aria-label={`${label} landmark`}
        {...(controlled ? { value: place || '', onChange: (e) => onPlace(e.target.value) } : { defaultValue: defaultPlace })} />}
      {open && <MapPicker value={v} title={label} onPick={pick} onClose={() => setOpen(false)} />}
    </div>
  )
}
