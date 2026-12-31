// The server puts a page's first photo into the HTML (server/src/lib/firstPaint.ts)
// so a phone shows it before the app has loaded. This removes it as soon as
// the app shows the same photo itself, or shows anything else.
const PATIENCE_MS = 8000

export function clearFirstPaint(): void {
  document.getElementById('first-paint')?.remove()
}

export function watchFirstPaint(): void {
  const copy = document.querySelector<HTMLImageElement>('#first-paint img')
  if (!copy) return
  // The photo's name, the same in every size.
  const lead = copy.dataset.lead!
  const root = document.getElementById('root')!
  const done = () => {
    root.removeEventListener('load', onLoad, true)
    window.clearTimeout(timer)
    clearFirstPaint()
  }
  const onLoad = (e: Event) => {
    const img = e.target
    // The gallery also has a copy for wide screens, which a phone never shows.
    if (!(img instanceof HTMLImageElement) || !img.src.includes(lead) || img.offsetWidth === 0) return
    // Decoded first, or there would be an empty tile for a moment.
    img.decode().then(done, done)
  }
  const timer = window.setTimeout(done, PATIENCE_MS)
  // "load" doesn't bubble, but it can be caught on the way down.
  root.addEventListener('load', onLoad, true)
}
