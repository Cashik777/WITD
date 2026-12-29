// The homepage's first screen. Which garment it shows is chosen in the admin
// panel (Homepage tab). This file only says which media exists for it.
//
// To swap in a film later, add a `video` to that product's entry: it plays
// muted and looped with the garment photo as its poster, and visitors who ask
// their device for less motion (or less data) keep the photo.
export interface HeroMedia {
  // Cut-outs with a transparent background, made from the product's own
  // photos. `{w}` stands for each of the widths below.
  front: string
  back?: string
  widths: number[]
  width: number
  height: number
  video?: { desktop: string; mobile?: string }
}

export const HERO_MEDIA: Record<string, HeroMedia> = {
  'ancient-dream': {
    front: '/assets/hero/ancient-dream-front-{w}.webp',
    back: '/assets/hero/ancient-dream-back-{w}.webp',
    widths: [520, 820, 1240],
    width: 1400,
    height: 1506,
  },
}

// Must match `imagesizes` in server/src/lib/ssrRouteHandler.ts, which tells
// the browser about this image before any of the page's own code has loaded.
export const HERO_SIZES = '(min-width: 768px) min(46vw, 640px), min(86vw, 35svh)'
