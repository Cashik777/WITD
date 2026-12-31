import type { CSSProperties, ReactNode } from 'react'
import type { ThemeId } from '@/lib/themes'

// One drawing per idea, built from the same few parts as the hero's orbits:
// thin rings, arcs, and a single solid point standing for the observer.
// currentColor throughout, so they take the color of whatever they sit in.
const MARKS: Record<ThemeId, ReactNode> = {
  // The point rises over a horizon.
  awakening: (
    <>
      <path d="M8 42h48M16 42a16 16 0 0132 0M8 50h48" />
      <circle cx="32" cy="17" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // It has left through the gap in the ring.
  freedom: (
    <>
      <path d="M43 17.5A18 18 0 1050 34" />
      <circle cx="52" cy="13" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // Rings of past and future; the point is where they touch.
  time: (
    <>
      <circle cx="32" cy="22" r="14" />
      <circle cx="32" cy="46" r="10" />
      <circle cx="32" cy="36" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // The same ring seen twice, only one of them real.
  illusion: (
    <>
      <circle cx="25" cy="32" r="16" />
      <circle cx="39" cy="32" r="16" strokeDasharray="2 5" />
      <circle cx="25" cy="32" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // Three rings, one shared centre.
  unity: (
    <>
      <circle cx="32" cy="24" r="14" />
      <circle cx="25" cy="37" r="14" />
      <circle cx="39" cy="37" r="14" />
      <circle cx="32" cy="32.5" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // One path that becomes two.
  choice: (
    <>
      <path d="M32 56V36M32 36C32 24 14 24 14 9M32 36c0-12 18-12 18-27" />
      <circle cx="32" cy="36" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // A square turning into a circle.
  transformation: (
    <>
      <path d="M12 32V12h20M32 52a20 20 0 0020-20" />
      <path d="M32 12a20 20 0 0120 20M32 52H12V32" strokeDasharray="2 5" />
      <circle cx="32" cy="32" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // The eye.
  observer: (
    <>
      <path d="M6 32c8-12 17-17 26-17s18 5 26 17c-8 12-17 17-26 17S14 44 6 32z" />
      <circle cx="32" cy="32" r="9" />
      <circle cx="32" cy="32" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // Everything spreads out from one point.
  consciousness: (
    <>
      <circle cx="32" cy="32" r="9" />
      <circle cx="32" cy="32" r="16" opacity=".7" />
      <circle cx="32" cy="32" r="23" opacity=".4" />
      <circle cx="32" cy="32" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
  // Two halves held level.
  balance: (
    <>
      <path d="M9 32h46M14 32a18 18 0 0136 0" />
      <path d="M14 32a18 18 0 0036 0" strokeDasharray="2 5" />
      <circle cx="32" cy="32" r="3.5" fill="currentColor" stroke="none" />
    </>
  ),
}

export function ThemeSymbol({ theme, className = 'w-12 h-12', style }: { theme: ThemeId; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      {MARKS[theme]}
    </svg>
  )
}
