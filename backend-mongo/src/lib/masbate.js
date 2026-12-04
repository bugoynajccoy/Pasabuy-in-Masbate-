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

// "Goldilocks, Masbate City" or just "Masbate City"
export const placeLabel = (town, landmark) => [String(landmark || '').trim(), String(town || '').trim()].filter(Boolean).join(', ')
