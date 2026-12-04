// The only places the app accepts: the 21 municipalities/cities of Masbate province.
// Keep this list identical to backend-mongo/src/lib/masbate.js (the server re-checks every location).
export const MASBATE_PLACES = ['Aroroy', 'Baleno', 'Balud', 'Batuan', 'Cataingan', 'Cawayan', 'Claveria', 'Dimasalang', 'Esperanza', 'Mandaon', 'Masbate City', 'Milagros', 'Mobo', 'Monreal', 'Palanas', 'Pio V. Corpuz', 'Placer', 'San Fernando', 'San Jacinto', 'San Pascual', 'Uson']
export const isMasbate = (town) => MASBATE_PLACES.includes(String(town || '').trim())

// Simple time of day instead of an exact clock time. start/end are Philippine time (UTC+8).
export const SLOTS = {
  morning: { label: 'Morning', hint: '8 AM – 12 PM', start: '08:00', end: '12:00' },
  afternoon: { label: 'Afternoon', hint: '12 – 5 PM', start: '12:00', end: '17:00' },
  evening: { label: 'Evening', hint: '5 – 8 PM', start: '17:00', end: '20:00' },
}
export const isSlot = (s) => Object.prototype.hasOwnProperty.call(SLOTS, s)
// Exact leaving / needed-by time: hourly choices inside a slot, stored as 'HH:MM' next to the slot key.
export const isClock = (c) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(c || ''))
export const slotHours = (k) => { const s = SLOTS[k]; if (!s) return []; const a = +s.start.slice(0, 2), b = +s.end.slice(0, 2); return Array.from({ length: b - a }, (_, i) => `${String(a + i).padStart(2, '0')}:00`) }
export const clockLabel = (c) => { if (!isClock(c)) return ''; let [h, m] = c.split(':').map(Number); const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return `${h}:${String(m).padStart(2, '0')} ${ap}` }

// "Goldilocks, Masbate City" or just "Masbate City"
export const placeLabel = (town, landmark) => [String(landmark || '').trim(), String(town || '').trim()].filter(Boolean).join(', ')

// Label point (lat, lng) of each municipality, computed from the real PSA/NAMRIA boundary polygons in masbate-geo.json.
export const PLACE_COORDS = {"Aroroy": [12.392, 123.3761], "Baleno": [12.4323, 123.4885], "Balud": [12.0468, 123.2451], "Batuan": [12.4164, 123.7519], "Cataingan": [11.996, 123.947], "Cawayan": [12.0398, 123.7579], "Claveria": [12.8713, 123.2362], "Dimasalang": [12.1651, 123.8554], "Esperanza": [11.8296, 124.0021], "Mandaon": [12.2622, 123.3288], "Masbate City": [12.3069, 123.5706], "Milagros": [12.2697, 123.4546], "Mobo": [12.2704, 123.6659], "Monreal": [12.6247, 123.6427], "Palanas": [12.1047, 123.9096], "Pio V. Corpuz": [11.8896, 124.0144], "Placer": [11.95, 123.8582], "San Fernando": [12.4742, 123.72], "San Jacinto": [12.557, 123.6842], "San Pascual": [13.0682, 123.0133], "Uson": [12.1666, 123.7466]}
// Map view that covers the whole province (Masbate, Ticao and Burias islands)
export const MASBATE_BOUNDS = [[11.68, 122.8], [13.22, 124.16]]
