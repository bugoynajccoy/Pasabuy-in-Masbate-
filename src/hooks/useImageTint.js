import { useEffect, useState } from 'react'

// YouTube-style card tint: the average color of an image, used as the card's hover background.
// Sampling happens on a separate, hidden Image so the visible <img> is never affected by CORS rules.
// If the image can't be read (remote host without CORS headers), the caller falls back to a neutral tint.
const cache = new Map()
const ALPHA = 0.3 // medium tint: strong enough to see, low enough to keep the text readable

function sample(src) {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 1 // shrinking to 1px averages the whole picture
        const ctx = c.getContext('2d', { willReadFrequently: true })
        ctx.drawImage(img, 0, 0, 1, 1)
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
        resolve(`rgba(${r}, ${g}, ${b}, ${ALPHA})`)
      } catch { resolve(null) } // tainted canvas
    }
    img.onerror = () => resolve(null)
    img.src = src
  })
}

export default function useImageTint(src, fallback = null, enabled = true) {
  const [tint, setTint] = useState(() => (src && cache.get(src)) || null)
  useEffect(() => {
    if (!src) { setTint(null); return }
    if (!enabled) return undefined // wait until the card is near the screen
    if (cache.has(src)) { setTint(cache.get(src)); return }
    let alive = true
    sample(src).then((t) => { cache.set(src, t); if (alive) setTint(t) })
    return () => { alive = false }
  }, [src, enabled])
  return tint || fallback
}
