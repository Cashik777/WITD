import { useEffect, useRef, useState } from 'react'

// Shared open/close-on-outside-click/close-on-escape behavior for the
// header's small anchored dropdowns (language, currency, sort, filters).
// `closeOn` is any value that should collapse the panel when it changes —
// pass the route pathname so picking a language (which navigates) closes
// the panel without each call site having to know about `open`.
export function useDropdown<T extends HTMLElement>(closeOn?: unknown) {
  const [open, setOpen] = useState(false)
  const ref = useRef<T>(null)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setOpen(false)
  }, [closeOn])

  return { open, setOpen, ref }
}
