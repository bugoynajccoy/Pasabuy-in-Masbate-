// Shows a scrollbar thumb only while that element is actually scrolling (the CSS in styles/scroll.css does the rest).
export function initScrollbars() {
  const timers = new WeakMap()
  document.addEventListener('scroll', (e) => {
    const el = e.target === document ? document.documentElement : e.target
    if (!(el instanceof Element)) return
    el.setAttribute('data-scrolling', '')
    clearTimeout(timers.get(el))
    timers.set(el, setTimeout(() => el.removeAttribute('data-scrolling'), 900))
  }, { capture: true, passive: true })
}
