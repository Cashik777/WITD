import { useEffect, useRef, useState } from 'react'
import { LL } from './LL'
import { useLocale } from '@/hooks/useLocale'

// The hero's main CTA periodically — and instantly on hover/tap — morphs its
// label into the WITD eye motif, glances left then right, blinks, and morphs
// back. Echoes the mark's "observer" concept (see WitdSymbol.tsx) instead of
// sitting as plain static text — the look-around reads as actually noticing
// you, a deliberate little performance rather than a split-second blink. A
// slow blink, not a wink: the brand voice is mysterious/premium, not cute.
// The label stays in the DOM (just invisible) so it reserves the button's
// real size — the eye overlays it, so swapping never reflows layout.
const IDLE_INTERVAL_MS = 6000
const MORPH_MS = 220
const LOOK_SHIFT = 4
const LOOK_TRANSITION_MS = 160
const BLINK_MS = 120
const EYE_HOLD_MS = 260

type PupilState = { x: number; closed: boolean }
const PUPIL_CENTER: PupilState = { x: 0, closed: false }

function EyeIcon({ pupil, className }: { pupil: PupilState; className?: string }) {
  return (
    <svg viewBox="0 0 48 28" className={className} aria-hidden="true">
      <path
        d="M2 14C9 4 18 1 24 1s15 3 22 13c-7 10-16 13-22 13S9 24 2 14Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle
        cx="24"
        cy="14"
        r="5.5"
        fill="currentColor"
        style={{
          transition: `transform ${LOOK_TRANSITION_MS}ms ease`,
          transform: `translateX(${pupil.x}px) scaleY(${pupil.closed ? 0.1 : 1})`,
          transformOrigin: 'center',
        }}
      />
    </svg>
  )
}

export function ShopDropButton({ className }: { className?: string }) {
  const { t } = useLocale()
  const [showEye, setShowEye] = useState(false)
  const [pupil, setPupil] = useState<PupilState>(PUPIL_CENTER)
  const cyclingRef = useRef(false)
  const timeoutsRef = useRef<number[]>([])

  const playCycle = () => {
    if (cyclingRef.current) return
    cyclingRef.current = true
    const timeouts = timeoutsRef.current
    const after = (ms: number, fn: () => void) => timeouts.push(window.setTimeout(fn, ms))

    setShowEye(true)
    let t = MORPH_MS
    after(t, () => setPupil({ x: -LOOK_SHIFT, closed: false })) // look left
    t += LOOK_TRANSITION_MS + 110
    after(t, () => setPupil({ x: LOOK_SHIFT, closed: false })) // look right
    t += LOOK_TRANSITION_MS + 110
    after(t, () => setPupil({ x: 0, closed: false })) // back to center
    t += LOOK_TRANSITION_MS + 80
    after(t, () => setPupil({ x: 0, closed: true })) // blink
    t += BLINK_MS
    after(t, () => setPupil({ x: 0, closed: false })) // eyes open
    t += EYE_HOLD_MS
    after(t, () => {
      setShowEye(false)
      cyclingRef.current = false
    })
  }

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const timeouts = timeoutsRef.current
    let interval: number | undefined
    if (!reduceMotion) {
      interval = window.setInterval(playCycle, IDLE_INTERVAL_MS)
    }
    return () => {
      if (interval) window.clearInterval(interval)
      timeouts.forEach((id) => window.clearTimeout(id))
    }
  }, [])

  return (
    <LL
      to="/shop"
      className={`relative inline-flex items-center justify-center overflow-hidden ${className ?? ''}`}
      onMouseEnter={playCycle}
      onTouchStart={playCycle}
    >
      <span className="opacity-0">{t('hero.shopDrop')}</span>
      <span
        className="absolute inset-0 flex items-center justify-center transition-all duration-200"
        style={{ opacity: showEye ? 0 : 1, transform: showEye ? 'scale(0.75)' : 'scale(1)' }}
      >
        {t('hero.shopDrop')}
      </span>
      <span
        className="absolute inset-0 flex items-center justify-center transition-all duration-200"
        style={{ opacity: showEye ? 1 : 0, transform: showEye ? 'scale(1)' : 'scale(0.75)' }}
      >
        <EyeIcon pupil={pupil} className="w-7 h-auto" />
      </span>
    </LL>
  )
}
