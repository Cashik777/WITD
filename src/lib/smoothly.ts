import { flushSync } from 'react-dom'

// Changes the page as one movement: what is on screen fades, and the parts both
// sides share glide to their new place (.smoothly in styles/index.css says
// which). A browser that can't, or someone who asked for less motion, simply
// gets the new page.
export function smoothly(change: () => void) {
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (calm || typeof document.startViewTransition !== 'function') {
    change()
    return
  }
  const root = document.documentElement
  root.classList.add('smoothly')
  const transition = document.startViewTransition(async () => {
    flushSync(change)
    // The old picture stays up until the page and its garment are there. A timer,
    // because frames don't tick here.
    const waiting = () =>
      document.querySelector('main > [aria-busy="true"]') ||
      document.querySelector<HTMLImageElement>('.quiz-tile img')?.complete === false
    for (let i = 0; i < 60 && waiting(); i++) {
      await new Promise((r) => window.setTimeout(r, 16))
    }
  })
  // Rejected when a second change cuts in; the page itself is fine then.
  transition.ready.catch(() => {})
  transition.finished.catch(() => {}).then(() => root.classList.remove('smoothly'))
}
