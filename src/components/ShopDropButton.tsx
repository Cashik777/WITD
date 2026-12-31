import { useEffect, useRef, useState } from 'react'
import { LL } from './LL'
import { useLocale } from '@/hooks/useLocale'

// The "Shop the Drop" CTA (Hero's own, and the mobile sticky bar that
// replaces it once the Hero scrolls out of view) periodically — and
// instantly on desktop hover — morphs its label into the WITD eye motif,
// glances around, blinks, and morphs back. Echoes the mark's "observer"
// concept (see WitdSymbol.tsx) instead of sitting as plain static text — the
// look-around reads as actually noticing you, a small performance rather
// than a split-second blink. A slow blink, not a wink: the brand voice is
// mysterious/premium, not cute. The label stays in the DOM (just invisible)
// so it reserves the button's real size — the eye overlays it, so swapping
// never reflows layout. First play fires soon after mount (not after a full
// idle wait) so a visitor who scrolls past quickly still catches it once —
// this is also how it ever plays on mobile: deliberately NOT wired to
// onTouchStart, since a touchstart listener on the link is exactly what
// makes iOS Safari treat the first tap as a hover and eat it, requiring a
// second tap to actually navigate. The CTA firing on the first tap, every
// time, matters more than it playing a touch-triggered replay.
const FIRST_PLAY_DELAY_MS = 3000
const IDLE_INTERVAL_MS = 9000
const MORPH_MS = 220
const LOOK_TRANSITION_MS = 160
const BLINK_MS = 120
const EYE_HOLD_MS = 260

type PupilPos = { x: number; y: number }
type PupilState = PupilPos & { closed: boolean }
const CENTER: PupilPos = { x: 0, y: 0 }

// Hero: a level side-to-side glance. Sticky mobile bar (passed by the
// caller): upper-left/upper-right, so it reads as looking up toward the
// page it's sitting below, not just sideways.
export const LOOK_SIDE_TO_SIDE: PupilPos[] = [
  { x: -4, y: 0 },
  { x: 4, y: 0 },
]
export const LOOK_UP_SWEEP: PupilPos[] = [
  { x: -4, y: -3 },
  { x: 4, y: -3 },
]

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
          transform: `translate(${pupil.x}px, ${pupil.y}px) scaleY(${pupil.closed ? 0.1 : 1})`,
          transformOrigin: 'center',
        }}
      />
    </svg>
  )
}

export function ShopDropButton({
  className,
  lookPath = LOOK_SIDE_TO_SIDE,
}: {
  className?: string
  lookPath?: PupilPos[]
}) {
  const { t } = useLocale()
  const [showEye, setShowEye] = useState(false)
  const [pupil, setPupil] = useState<PupilState>({ ...CENTER, closed: false })
  const cyclingRef = useRef(false)
  const timeoutsRef = useRef<number[]>([])

  const playCycle = () => {
    if (cyclingRef.current) return
    cyclingRef.current = true
    const timeouts = timeoutsRef.current
    const after = (ms: number, fn: () => void) => timeouts.push(window.setTimeout(fn, ms))

    setShowEye(true)
    let t = MORPH_MS
    for (const pos of lookPath) {
      after(t, () => setPupil({ ...pos, closed: false }))
      t += LOOK_TRANSITION_MS + 110
    }
    after(t, () => setPupil({ ...CENTER, closed: false })) // back to center
    t += LOOK_TRANSITION_MS + 80
    after(t, () => setPupil({ ...CENTER, closed: true })) // blink
    t += BLINK_MS
    after(t, () => setPupil({ ...CENTER, closed: false })) // eyes open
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
    let firstPlay: number | undefined
    if (!reduceMotion) {
      firstPlay = window.setTimeout(() => {
        playCycle()
        interval = window.setInterval(playCycle, IDLE_INTERVAL_MS)
      }, FIRST_PLAY_DELAY_MS)
    }
    return () => {
      if (firstPlay) window.clearTimeout(firstPlay)
      if (interval) window.clearInterval(interval)
      timeouts.forEach((id) => window.clearTimeout(id))
    }
  }, [])

  return (
    <LL
      to="/shop"
      className={`relative inline-flex items-center justify-center overflow-hidden ${className ?? ''}`}
      onMouseEnter={playCycle}
    >
      {/* Holds the button's size. Only the visible copy below is read out. */}
      <span className="opacity-0" aria-hidden="true">{t('hero.shopDrop')}</span>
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
