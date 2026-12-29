import type { CSSProperties } from 'react'
import CUTS from '@/data/photoCuts.json'

// Product photos come flattened on the dark "ink" color, where black garments
// all but vanish. With an outline of the garment it can stand on a backdrop of
// ours instead. Photos uploaded through the admin panel bring their outline
// along and say so in their path (server/src/lib/r2.ts); for the ones from
// before that, scripts/build_photo_cuts.py made a list. A photo with neither,
// one that never had a transparent background, is shown as it is.
const CODE_LENGTH = 8

// FNV-1a, the same as code() in the script.
function code(base: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < base.length; i++) h = Math.imul(h ^ base.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(16).padStart(CODE_LENGTH, '0')
}

const outlineByCode = new Map<string, string>()
for (const [outline, codes] of Object.entries(CUTS as Record<string, string>)) {
  for (let i = 0; i < codes.length; i += CODE_LENGTH) outlineByCode.set(codes.slice(i, i + CODE_LENGTH), outline)
}

export interface PhotoCut {
  // Background class for the box the photo sits in (src/styles/index.css).
  // Next to it, "backdrop-plain" takes the lines away, for thumbnails.
  tile: 'backdrop' | 'bg-ink'
  // For the <img>, which goes inside a "cut-light" and carries one of the
  // classes "photo-air", "photo-cut" or "photo-cut-cover".
  style?: CSSProperties
}

const UPLOADED = /\/uploads\/([0-9a-f-]{36})-cut$/

export function photoCut(base: string | null | undefined): PhotoCut {
  const uploaded = base?.match(UPLOADED)
  if (uploaded) {
    return {
      tile: 'backdrop',
      // From our own address: browsers refuse a mask from another one.
      style: { '--cut': `url(/api/outline/${uploaded[1]}.webp)` } as CSSProperties,
    }
  }
  const outline = base && outlineByCode.get(code(base))
  if (!outline) return { tile: 'bg-ink' }
  return {
    tile: 'backdrop',
    style: { '--cut': `url(/assets/cuts/${outline}.webp)` } as CSSProperties,
  }
}
