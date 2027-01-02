import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

let openDialogs = 0

// What every drawer and overlay on the site has to do for keyboard and
// screen-reader users: take focus when it opens, keep Tab inside, close on
// Escape, hold the page behind it still, and give focus back afterwards. A
// panel that stays mounted while closed (for its slide-out animation) is made
// inert, so nobody can tab into something they can't see.
export function useDialog<T extends HTMLElement>(open: boolean, onClose: () => void): RefObject<T> {
  const ref = useRef<T>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const panel = ref.current
    if (panel) panel.inert = !open
    if (!open || !panel) return

    const returnTo = document.activeElement as HTMLElement | null
    const visible = () => [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null)
    if (!panel.contains(document.activeElement)) (visible()[0] ?? panel).focus({ preventScroll: true })

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = visible()
      if (items.length === 0) return
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!panel.contains(active) || (e.shiftKey && active === first)) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      } else if (!e.shiftKey && active === last) {
        e.preventDefault()
        first.focus()
      }
    }

    // The scrollbar's width is kept as padding so the page doesn't jump
    // sideways when it disappears. Set straight on the element: as a custom
    // property it made the browser restyle every element on the page.
    const root = document.documentElement
    if (openDialogs++ === 0) {
      const scrollbar = window.innerWidth - root.clientWidth
      root.style.overflow = 'hidden'
      if (scrollbar > 0) root.style.paddingRight = `${scrollbar}px`
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (--openDialogs === 0) {
        root.style.overflow = ''
        root.style.paddingRight = ''
      }
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true })
    }
  }, [open])

  return ref
}
