export const peso = (n) => `₱${Number(n || 0).toLocaleString('en-PH')}`
export const initial = (name) => (name || '?').trim().charAt(0).toUpperCase()
export const fmtDate = (iso) => { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T00:00:00' : iso); return d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' }) }
export function timeAgo(iso) {
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
// Shrinks a chosen photo to a small JPEG data URL so it fits in localStorage.
// Resizes a picked photo in the browser and returns a JPEG data URL.
// Sharp by default: up to 2048 px on the long side at high quality. If the result is bigger than `maxChars`
// (the servers accept up to ~1.5M characters for post and chat photos), quality is lowered a little, then the size, until it fits.
export function readImage(file, max = 2048, { maxChars = 1_200_000, quality = 0.9 } = {}) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onerror = () => reject(new Error('Could not read that image.'))
    r.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('That file is not a valid image.'))
      img.onload = () => {
        let scale = Math.min(1, max / Math.max(img.width, img.height)); let url = ''
        for (let round = 0; round < 6; round++) {
          const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * scale)); c.height = Math.max(1, Math.round(img.height * scale))
          const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height)
          for (let q = quality; q >= 0.55; q -= 0.07) { url = c.toDataURL('image/jpeg', q); if (url.length <= maxChars) return resolve(url) }
          scale *= 0.85 // still too big at the lowest quality: shrink the picture a bit and try again
        }
        reject(new Error('That photo is too large. Try a smaller one.'))
      }
      img.src = r.result
    }
    r.readAsDataURL(file)
  })
}
export const POSTS_CHANGED = 'pb:posts-changed'
export const notifyPostsChanged = () => window.dispatchEvent(new Event(POSTS_CHANGED))
