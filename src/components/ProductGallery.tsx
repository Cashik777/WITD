import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { photoSrcSet, productImage } from '@/lib/productImage'
import { preload } from '@/lib/cardImage'
import { photoCut } from '@/lib/photoCut'
import { sameShot, type ProductPhoto } from '@/lib/productPhotos'
import { useLocale } from '@/hooks/useLocale'
import { useDialog } from '@/hooks/useDialog'
import { useFractal } from '@/hooks/useFractal'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import type { Product } from '@/types/product'
import { trackEvent } from '@/lib/track'
import { ArrowIcon, CloseIcon, ExpandIcon } from './icons'

// Larger than other image contexts on the site — both the desktop hover
// zoom and the mobile pinch zoom scale this same loaded image up to ~2.2x,
// so it needs real headroom above its on-screen display size to stay sharp.
const GALLERY_WIDTH = 1400
const GALLERY_HEIGHT = 1750

// Source photos are 2000x2000px (Lanczos-upscaled + unsharp-masked from the
// original 1000x1000 Printful mockups — see scripts/upscale_products.py —
// since Printful's own API/dashboard both cap mockup exports at 1000px).
// That doubles the real sampling headroom a zoom can draw on before the
// browser's own interpolation becomes visible, so these caps sit close to
// the original pre-mitigation values again.
const MOBILE_MAX_ZOOM = 2.2
const DOUBLE_TAP_ZOOM = 2

// How far (as a fraction of the viewport width) a mobile swipe has to travel
// before release counts as "go to the next/previous photo" rather than
// snapping back to the one you started on.
const SWIPE_COMMIT_RATIO = 0.18
// How many pixels of movement decide whether a touch is a horizontal swipe
// (page the gallery) or a vertical one (scroll the page) in the first
// place — see the gesture-commit comment on the track's touch handlers.
const AXIS_COMMIT_PX = 8

// The hidden one of the two layouts (phone, desktop) asks for the same file as
// the visible one, so nothing is downloaded twice. The server preloads by this
// too: see GALLERY_PHOTO in server/src/lib/ssrRouteHandler.ts.
// The 900 pixel file is ready on the server and looks the same on a phone as
// the largest one, which is twice as heavy: that one comes when somebody zooms.
const PHOTO_SIZES = '(min-width: 768px) 450px, (min-resolution: 2.5dppx) 66vw, 100vw'

// Photos on a model and close-ups fill their frame; a garment on its own needs room around it.
const needsAir = (photo: ProductPhoto) => !['worn', 'wornBack', 'closeup', 'fabric', 'label', 'packaging'].includes(photo.view)

// Plays when asked to: nothing moves by itself, and nothing is downloaded before.
function GalleryVideo({ photo, label }: { photo: ProductPhoto; label: string }) {
  return (
    <video
      src={photo.video}
      poster={productImage(photo.base, 600, 750)}
      controls
      muted
      loop
      playsInline
      preload="none"
      aria-label={label}
      className="w-full h-full shrink-0 aspect-[4/5] object-contain bg-ink"
    />
  )
}

const srcSet = (base: string) => photoSrcSet(base, 600, 900, GALLERY_WIDTH)
const galleryImage = (base: string) => ({ src: productImage(base, 900, 1125), srcSet: srcSet(base), sizes: PHOTO_SIZES })

// The other colors' version of the photo on screen, fetched one after another
// once the colors come into view, so a color shows the moment it is chosen and
// nobody who never gets that far downloads them. Other
// shots than the first only for somebody who does change colors.
function useOtherColors(shown: ProductPhoto[], active: number, others: ProductPhoto[][]) {
  const imagesKey = shown.map((p) => p.base).join('|')
  const first = useRef(imagesKey)
  const changed = useRef(false)
  if (first.current !== imagesKey) changed.current = true
  useEffect(() => {
    const line = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection
    if (line?.saveData || /2g/.test(line?.effectiveType ?? '') || (active > 0 && !changed.current)) return
    const waiting = [...new Set(others.map((photos) => photos[sameShot(shown, active, photos)]).flatMap((p) => (p && !p.video ? [p.base] : [])))]
    let stopped = false
    const next = async (): Promise<void> => {
      const base = waiting.shift()
      if (!base || stopped) return
      await preload(galleryImage(base))
      return next()
    }
    const begin = () => {
      for (let line = 0; line < 3; line++) void next()
    }
    let id: number | undefined
    const choices = document.getElementById('color-selector')
    const seen = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        seen.disconnect()
        id = window.setTimeout(begin, 300)
      },
      { rootMargin: '0px 0px 60px' }
    )
    if (choices) seen.observe(choices)
    return () => {
      stopped = true
      seen.disconnect()
      window.clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagesKey, active])
}

// Desktop-only hover zoom: follows the cursor instead of just scaling from
// the center, so whatever part of the garment you're pointing at is what
// gets magnified — a flat center-zoom would usually magnify the wrong spot.
// Clicking opens the full-screen viewer.
function ZoomableImage({ base, alt, air, onClick }: { base: string; alt: string; air: boolean; onClick: () => void }) {
  const { t } = useLocale()
  const [zoomed, setZoomed] = useState(false)
  const [origin, setOrigin] = useState('50% 50%')

  const onMouseMove = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 100
    const y = ((e.clientY - rect.top) / rect.height) * 100
    setOrigin(`${x}% ${y}%`)
  }

  return (
    <button
      type="button"
      aria-label={t('gallery.openNamed', { name: alt })}
      className={`block w-full aspect-[4/5] ${photoCut(base).tile} overflow-hidden cursor-zoom-in`}
      onMouseEnter={() => setZoomed(true)}
      onMouseLeave={() => setZoomed(false)}
      onMouseMove={onMouseMove}
      onClick={onClick}
    >
      <span className="cut-light">
        <img
          src={productImage(base, 900, 1125)}
          srcSet={srcSet(base)}
          // Magnified, it needs every pixel the file has.
          sizes={zoomed ? '1400px' : PHOTO_SIZES}
          width={GALLERY_WIDTH}
          height={GALLERY_HEIGHT}
          alt={alt}
          fetchPriority="high"
          className={`w-full h-full object-cover ${air ? 'photo-air' : ''} transition-transform duration-300 ease-out`}
          style={{ ...photoCut(base).style, transform: zoomed ? 'scale(2.2)' : 'scale(1)', transformOrigin: origin }}
        />
      </span>
    </button>
  )
}

// Mobile pinch-to-zoom + double-tap, confined to the photo itself. Swiping
// between photos and scrolling the page are both handled one level up, by
// the track in ProductGallery — this component only ever calls
// preventDefault for a gesture that's actually zooming or panning a zoomed
// photo, so it never competes with that.
function MobileZoomableImage({
  base,
  alt,
  isActive,
  onZoomChange,
  hidden = false,
  priority = false,
  fit = 'cover',
  air = false,
  file,
}: {
  base: string
  alt: string
  isActive: boolean
  onZoomChange: (zoomed: boolean) => void
  // A loop clone or an off-screen slide: not there for a screen reader.
  hidden?: boolean
  priority?: boolean
  fit?: 'cover' | 'contain'
  air?: boolean
  // Shown as it is: a print without its garment.
  file?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  // Magnified once, it gets every pixel the file has.
  const [magnified, setMagnified] = useState(false)
  const state = useRef({ scale: 1, x: 0, y: 0 })
  const gesture = useRef({
    mode: 'none' as 'none' | 'pinch' | 'pan',
    startDist: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    panStartX: 0,
    panStartY: 0,
    lastTapTime: 0,
    lastTapX: 0,
    lastTapY: 0,
  })

  const apply = (animated = false) => {
    const img = imgRef.current
    if (!img) return
    img.style.transition = animated ? 'transform 200ms ease-out' : 'none'
    img.style.transform = `translate(${state.current.x}px, ${state.current.y}px) scale(${state.current.scale})`
    const zoomed = state.current.scale > 1.01
    if (zoomed) setMagnified(true)
    onZoomChange(zoomed)
  }

  const reset = (animated: boolean) => {
    state.current = { scale: 1, x: 0, y: 0 }
    apply(animated)
  }

  // Swiping away from this slide (or switching color) should land the next
  // view at 1x, not however the last person left it zoomed.
  useEffect(() => {
    if (!isActive) reset(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return

    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    const clamp = (x: number, y: number, s: number, rect: DOMRect) => {
      const maxX = (rect.width * (s - 1)) / 2
      const maxY = (rect.height * (s - 1)) / 2
      return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) }
    }

    const onTouchStart = (e: TouchEvent) => {
      const g = gesture.current
      const s = state.current
      if (e.touches.length === 2) {
        e.preventDefault()
        g.mode = 'pinch'
        g.startDist = dist(e.touches)
        g.startScale = s.scale
        g.startX = s.x
        g.startY = s.y
        return
      }
      if (e.touches.length !== 1) return
      const touch = e.touches[0]
      const now = Date.now()
      const isDoubleTap =
        now - g.lastTapTime < 300 && Math.hypot(touch.clientX - g.lastTapX, touch.clientY - g.lastTapY) < 30
      if (isDoubleTap) {
        g.lastTapTime = 0
        const rect = el.getBoundingClientRect()
        if (s.scale > 1) {
          reset(true)
        } else {
          const tx = (rect.width / 2 - (touch.clientX - rect.left)) * (DOUBLE_TAP_ZOOM - 1)
          const ty = (rect.height / 2 - (touch.clientY - rect.top)) * (DOUBLE_TAP_ZOOM - 1)
          const c = clamp(tx, ty, DOUBLE_TAP_ZOOM, rect)
          state.current = { scale: DOUBLE_TAP_ZOOM, x: c.x, y: c.y }
          apply(true)
        }
        return
      }
      g.lastTapTime = now
      g.lastTapX = touch.clientX
      g.lastTapY = touch.clientY

      if (s.scale > 1) {
        e.preventDefault()
        g.mode = 'pan'
        g.panStartX = touch.clientX - s.x
        g.panStartY = touch.clientY - s.y
      } else {
        g.mode = 'none'
      }
    }

    const onTouchMove = (e: TouchEvent) => {
      const g = gesture.current
      const s = state.current
      if (g.mode === 'pinch' && e.touches.length === 2) {
        e.preventDefault()
        const rect = el.getBoundingClientRect()
        const newScale = Math.min(MOBILE_MAX_ZOOM, Math.max(1, g.startScale * (dist(e.touches) / g.startDist)))
        const c = clamp(g.startX, g.startY, newScale, rect)
        state.current = { scale: newScale, x: c.x, y: c.y }
        apply()
      } else if (g.mode === 'pan' && e.touches.length === 1) {
        e.preventDefault()
        const touch = e.touches[0]
        const rect = el.getBoundingClientRect()
        const c = clamp(touch.clientX - g.panStartX, touch.clientY - g.panStartY, s.scale, rect)
        state.current = { ...s, x: c.x, y: c.y }
        apply()
      }
    }

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) return
      gesture.current.mode = 'none'
      if (state.current.scale <= 1.02) reset(true)
    }

    el.addEventListener('touchstart', onTouchStart, { passive: false })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: false })
    el.addEventListener('touchcancel', onTouchEnd, { passive: false })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div ref={containerRef} className={`w-full h-full shrink-0 overflow-hidden ${fit === 'cover' ? photoCut(base).tile : ''}`}>
      <span className={file ? 'contents' : 'cut-light'}>
        <img
          ref={imgRef}
          src={file ?? productImage(base, 900, 1125)}
          srcSet={file ? undefined : srcSet(base)}
          // Full screen can be magnified, so there it asks for the largest file.
          sizes={fit === 'contain' || magnified ? '1400px' : PHOTO_SIZES}
          alt={hidden ? '' : alt}
          aria-hidden={hidden || undefined}
          fetchPriority={priority ? 'high' : 'low'}
          className={`w-full h-full ${fit === 'cover' ? 'object-cover' : 'object-contain'} ${file ? '' : air ? 'photo-air' : 'photo-cut'}`}
          style={file ? undefined : photoCut(base).style}
          draggable={false}
        />
      </span>
    </div>
  )
}

// A piece photographed on somebody in another color than the chosen one.
function OtherColor({ photo }: { photo: ProductPhoto }) {
  const { t } = useLocale()
  const { colorLabel } = useFilterLabels()
  if (!photo.otherColor) return null
  return (
    <span className="absolute left-2 bottom-2 z-[1] bg-ink/80 px-2 py-1 text-xs text-paper pointer-events-none">
      {t('gallery.otherColor', { color: colorLabel(photo.otherColor) })}
    </span>
  )
}

// Which photo is on screen, in words. Most pieces carry their artwork on the
// back, and a row of dots never told anybody that there was a back to see.
function ViewTabs({ photos, active, onSelect }: { photos: ProductPhoto[]; active: number; onSelect: (i: number) => void }) {
  const { t } = useLocale()
  if (photos.length < 2) return null
  // Words stop working once several photos show the same thing.
  if (photos.length > 3) {
    return (
      <div className="flex justify-center gap-2 pt-3 min-w-0" role="group" aria-label={t('gallery.views')}>
        {photos.map((photo, i) => (
          <button
            key={photo.video ?? photo.base}
            type="button"
            onClick={() => onSelect(i)}
            aria-pressed={active === i}
            aria-label={`${t(`product.view.${photo.view}`)} (${i + 1}/${photos.length})`}
            className={`relative w-14 min-w-0 shrink aspect-[4/5] ${photoCut(photo.base).tile} backdrop-plain border transition-colors ${
              active === i ? 'border-paper' : 'border-line hover:border-mist'
            }`}
          >
            <span className="cut-light">
              <img src={productImage(photo.base, 96, 120)} alt="" style={photoCut(photo.base).style} className={`w-full h-full object-cover ${needsAir(photo) ? 'photo-air' : ''}`} />
            </span>
            {photo.video && (
              <svg viewBox="0 0 24 24" aria-hidden="true" className="absolute inset-0 m-auto w-7 h-7 rounded-full bg-ink/80 text-paper">
                <path d="M9.5 7.5v9l7-4.5z" fill="currentColor" />
              </svg>
            )}
          </button>
        ))}
      </div>
    )
  }
  return (
    <div className="flex justify-center" role="group" aria-label={t('gallery.views')}>
      {photos.map((photo, i) => (
        <button
          key={photo.video ?? photo.base}
          type="button"
          onClick={() => onSelect(i)}
          aria-pressed={active === i}
          className={`h-11 px-5 text-sm border-b transition-colors ${
            active === i ? 'border-paper text-paper' : 'border-line text-mist hover:text-paper'
          }`}
        >
          {t(`product.view.${photo.view}`)}
        </button>
      ))}
    </div>
  )
}

function FullScreenViewer({
  photos,
  altFor,
  active,
  close = false,
  ground,
  onSelect,
  onClose,
}: {
  photos: ProductPhoto[]
  altFor: (photo: ProductPhoto) => string
  active: number
  // Opens already magnified on the chest or upper back, where the artwork is.
  close?: boolean
  // Set when it shows the prints alone: the color of the garment behind them.
  ground?: string
  onSelect: (i: number) => void
  onClose: () => void
}) {
  const { t } = useLocale()
  const ref = useDialog<HTMLDivElement>(true, onClose)
  const [magnified, setMagnified] = useState(close)
  const [origin, setOrigin] = useState(close ? '50% 38%' : '50% 50%')
  const opened = useRef(active)
  const pinched = useRef(false)
  const touchStart = useRef<{ x: number; y: number } | null>(null)
  const photo = photos[active]
  const step = (delta: number) => onSelect((active + delta + photos.length) % photos.length)

  useEffect(() => {
    if (opened.current !== active) setMagnified(false)
    opened.current = active
  }, [active])

  const aim = (e: MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    setOrigin(`${((e.clientX - rect.left) / rect.width) * 100}% ${((e.clientY - rect.top) / rect.height) * 100}%`)
  }

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label={t(ground ? 'gallery.artworkViewer' : 'gallery.viewer')}
      tabIndex={-1}
      className={`fixed inset-0 z-[70] ${ground ? '' : `${photoCut(photo.base).tile} backdrop-tall`} flex flex-col outline-none`}
      style={ground ? { backgroundColor: ground } : undefined}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') step(1)
        if (e.key === 'ArrowLeft') step(-1)
      }}
    >
      <button type="button" onClick={onClose} aria-label={t('common.close')} className="absolute top-2 right-2 z-10 p-3 bg-ink/80 text-paper">
        <CloseIcon />
      </button>
      <div className="absolute left-2 top-10">
        <OtherColor photo={photo} />
      </div>
      <div
        className={`flex-1 min-h-0 overflow-hidden ${ground ? 'px-5 pt-16 pb-6 md:p-16' : ''} ${magnified ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
        onClick={(e) => {
          aim(e)
          setMagnified((m) => !m)
        }}
        onMouseMove={aim}
        onTouchStart={(e) => {
          touchStart.current = e.touches.length === 1 && !pinched.current ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
        }}
        onTouchEnd={(e) => {
          // A tap must not also count as the mouse's click-to-magnify; fingers
          // have pinch and double-tap for that.
          if (e.cancelable) e.preventDefault()
          const from = touchStart.current
          if (!from || pinched.current || photos.length < 2) return
          const dx = e.changedTouches[0].clientX - from.x
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - from.y)) step(dx < 0 ? 1 : -1)
        }}
      >
        <div
          className="w-full h-full transition-transform duration-300 ease-out"
          style={{ transform: magnified ? 'scale(2.2)' : 'none', transformOrigin: origin }}
        >
          <MobileZoomableImage
            key={photo.base}
            base={photo.base}
            file={photo.file}
            alt={altFor(photo)}
            isActive
            fit="contain"
            onZoomChange={(z) => {
              pinched.current = z
            }}
          />
        </div>
      </div>
      {photos.length > 1 && (
        <div className="shrink-0 flex items-center justify-center gap-2 bg-black py-2">
          <button type="button" onClick={() => step(-1)} aria-label={t('common.previousPhoto')} className="p-3 text-paper">
            <ArrowIcon direction="left" />
          </button>
          <ViewTabs photos={photos} active={active} onSelect={onSelect} />
          <button type="button" onClick={() => step(1)} aria-label={t('common.nextPhoto')} className="p-3 text-paper">
            <ArrowIcon direction="right" />
          </button>
        </div>
      )}
      {ground && (
        <button type="button" onClick={onClose} className="shrink-0 h-12 bg-black text-sm text-paper underline underline-offset-4">
          {t('gallery.backToGarment')}
        </button>
      )}
    </div>
  )
}

// `art` is the piece whose drawing goes behind the photos (hooks/useFractal.ts);
// every photo box below picks it up from the outer element.
export function ProductGallery({
  photos,
  otherColors = [],
  name,
  colorName,
  art,
  artwork,
  prints = [],
  ground = '#141412',
}: {
  photos: ProductPhoto[]
  // The photos of every other color, to have them ready.
  otherColors?: ProductPhoto[][]
  name: string
  colorName: string
  art: Pick<Product, 'slug' | 'tags'>
  // The photo "View artwork" opens on; no button without one.
  artwork?: string
  // The prints without the garment. "View artwork" shows these when there are any.
  prints?: ProductPhoto[]
  // What stands behind them: the color of the garment.
  ground?: string
}) {
  const { t } = useLocale()
  const artRef = useFractal<HTMLDivElement>(art)
  const images = photos.map((p) => p.video ?? p.base)
  // Full screen and the photos next to the large one; videos stand at the end.
  const stills = photos.filter((p) => !p.video)
  const imagesKey = images.join('|')
  const { colorLabel } = useFilterLabels()
  const altFor = (photo: ProductPhoto) =>
    t('gallery.alt', { name, color: photo.otherColor ? colorLabel(photo.otherColor) : colorName, view: t(`product.view.${photo.view}`) })
  const [viewer, setViewer] = useState<'photo' | 'artwork' | null>(null)
  const viewerOpen = viewer !== null
  const [printSide, setPrintSide] = useState(0)
  const [active, setActive] = useState(0)
  useOtherColors(photos, active, otherColors)
  const viewportRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const zoomedRef = useRef(false)

  // Mobile swipe loops in either direction, matching the desktop arrows
  // (which already wrap — see goTo below; reported directly that stopping
  // dead at the last photo felt broken there too before). The sliding
  // track is padded with one clone of the last photo before the first and
  // one clone of the first photo after the last, so swiping past a real
  // end lands on its clone; once that slide's animation finishes, the
  // track silently snaps (no transition) to the matching real slide, which
  // looks pixel-identical, so the loop is invisible.
  const hasLoop = images.length > 1
  const [trackPos, setTrackPos] = useState(hasLoop ? 1 : 0)
  const trackPosRef = useRef(trackPos)
  trackPosRef.current = trackPos

  const realIndexOf = (pos: number) => {
    if (!hasLoop) return pos
    if (pos <= 0) return images.length - 1
    if (pos >= images.length + 1) return 0
    return pos - 1
  }

  const setTrackTransform = (pos: number, dragPx: number, animated: boolean) => {
    const track = trackRef.current
    const viewport = viewportRef.current
    if (!track || !viewport) return
    const widthPx = viewport.clientWidth || 1
    const dragPercent = (dragPx / widthPx) * 100
    track.style.transition = animated ? 'transform 250ms ease-out' : 'none'
    track.style.transform = `translateX(calc(${-pos * 100}% + ${dragPercent}%))`
  }

  // Another color shows the same shot, so whoever looks at it on a person sees
  // the person change clothes. Another piece starts from its first photo. The
  // mobile track is kept in sync.
  const before = useRef({ slug: art.slug, photos })
  useEffect(() => {
    const stay = before.current.slug === art.slug ? sameShot(before.current.photos, active, photos) : 0
    before.current = { slug: art.slug, photos }
    setActive(stay)
    const startPos = images.length > 1 ? stay + 1 : 0
    setTrackPos(startPos)
    setTrackTransform(startPos, 0, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imagesKey])

  // Plays the slide to wherever trackPos now points (a real slide, or —
  // mid-loop — a clone), then, only for a clone position, silently rebases
  // to the real slide it's standing in for once that slide finishes.
  useEffect(() => {
    setTrackTransform(trackPos, 0, true)
    if (!hasLoop || (trackPos !== 0 && trackPos !== images.length + 1)) return
    const settledPos = trackPos === 0 ? images.length : 1
    const id = window.setTimeout(() => {
      setTrackTransform(settledPos, 0, false)
      setTrackPos(settledPos)
    }, 260)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackPos])

  // The mobile track used to rely on native overflow-x-auto scroll-snap,
  // with touch-action telling the browser which axis to hand it versus the
  // page's own vertical scroll. In practice that axis guess was exactly
  // that — a guess — and felt inconsistent (reported directly: "sometimes
  // it works, sometimes I just drag the photo"). This instead commits to an
  // axis explicitly, in JS, the first moment a touch has moved more than
  // AXIS_COMMIT_PX: mostly-horizontal movement takes over the gesture to
  // page between photos (and calls preventDefault from then on so the page
  // doesn't also try to scroll); mostly-vertical movement does nothing at
  // all here, leaving the browser's native page scroll completely
  // unobstructed for the rest of that gesture. Once a zoomed photo is
  // panning (zoomedRef, set by MobileZoomableImage), this track ignores
  // touches entirely and lets that component handle them on its own.
  useEffect(() => {
    const el = viewportRef.current
    if (!el) return

    const gesture = { mode: 'none' as 'none' | 'horizontal' | 'vertical', startX: 0, startY: 0, lastDx: 0 }

    const onTouchStart = (e: TouchEvent) => {
      if (zoomedRef.current || e.touches.length !== 1) {
        gesture.mode = 'none'
        return
      }
      // A swipe fast enough to start again before the previous one's 260ms
      // clone-settle timer (below) has fired left trackPos sitting on a
      // clone — rebase it to the real slide it mirrors right now, updating
      // the ref synchronously so this (native, not React-scheduled) handler
      // always sees a real position. Without this, a quick run of swipes in
      // one direction could walk trackPos past the single clone on that
      // side into a loop-array slot with no slide in it at all — the "photo
      // stops loading / won't swipe anymore" reported directly after
      // swiping right many times then left a few.
      if (hasLoop && (trackPosRef.current === 0 || trackPosRef.current === images.length + 1)) {
        const settled = trackPosRef.current === 0 ? images.length : 1
        trackPosRef.current = settled
        setTrackTransform(settled, 0, false)
        setTrackPos(settled)
      }
      gesture.mode = 'none'
      gesture.startX = e.touches[0].clientX
      gesture.startY = e.touches[0].clientY
      gesture.lastDx = 0
    }

    const onTouchMove = (e: TouchEvent) => {
      if (zoomedRef.current || e.touches.length !== 1) return
      const dx = e.touches[0].clientX - gesture.startX
      const dy = e.touches[0].clientY - gesture.startY

      if (gesture.mode === 'none' && (Math.abs(dx) > AXIS_COMMIT_PX || Math.abs(dy) > AXIS_COMMIT_PX)) {
        gesture.mode = Math.abs(dx) > Math.abs(dy) ? 'horizontal' : 'vertical'
      }
      if (gesture.mode === 'horizontal') {
        e.preventDefault()
        gesture.lastDx = dx
        setTrackTransform(trackPosRef.current, dx, false)
      }
      // mode === 'vertical': untouched on purpose — the browser scrolls the page.
    }

    const onTouchEnd = () => {
      if (gesture.mode !== 'horizontal') return
      const el2 = viewportRef.current
      const widthPx = el2?.clientWidth || 1
      const ratio = gesture.lastDx / widthPx
      const current = trackPosRef.current
      let next = current
      if (hasLoop) {
        if (ratio < -SWIPE_COMMIT_RATIO) next = current + 1
        else if (ratio > SWIPE_COMMIT_RATIO) next = current - 1
        // Belt and suspenders alongside the onTouchStart rebase above: never
        // step further than the one clone on either side exists for.
        next = Math.max(0, Math.min(images.length + 1, next))
      }
      gesture.mode = 'none'
      if (next !== current) {
        setTrackPos(next)
        setActive(realIndexOf(next))
      } else {
        setTrackTransform(current, 0, true)
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd, { passive: true })
    el.addEventListener('touchcancel', onTouchEnd, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images.length])

  // Wraps at both ends (arrows have no page-number readout, so a dead stop
  // at the last photo reads as "broken button," not "end of list") — same
  // reasoning the mobile track's loop above follows. Desktop swaps the
  // single visible image directly rather than sliding a track, so it just
  // needs to keep the (hidden, but still mounted) mobile track's position
  // in step in case the viewport is resized into mobile layout later.
  const goTo = (delta: number) => {
    const next = (active + delta + images.length) % images.length
    setActive(next)
    const nextPos = hasLoop ? next + 1 : next
    setTrackPos(nextPos)
    setTrackTransform(nextPos, 0, false)
  }

  const show = (index: number) => {
    // Turning the garment over, front to back or the other way.
    const sides = [photos[active]?.view, photos[index]?.view]
    if (sides[0] !== sides[1] && sides.every((v) => v === 'front' || v === 'back')) trackEvent('flip_product', 'gallery')
    setActive(index)
    const pos = hasLoop ? index + 1 : index
    setTrackPos(pos)
  }
  const onKeyDown = (e: KeyboardEvent) => {
    if (viewerOpen || images.length < 2) return
    if (e.key === 'ArrowRight') goTo(1)
    if (e.key === 'ArrowLeft') goTo(-1)
  }
  // A color change renders once with the new photos before the effect above
  // resets `active`, and the new color may have fewer of them.
  const current = photos[active] ?? photos[0]
  if (!current) return <div className="aspect-[4/5] bg-ink" />

  const artworkAt = photos.findIndex((p) => p.base === artwork)
  const artworkButton = (prints.length > 0 || artworkAt >= 0) && (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={() => {
          if (prints.length > 0) setPrintSide(0)
          else show(artworkAt)
          setViewer('artwork')
          trackEvent('view_artwork', art.slug)
        }}
        className="mt-1 h-11 px-4 text-sm text-paper underline underline-offset-4 hover:text-paper/70"
      >
        {t('gallery.viewArtwork')}
      </button>
    </div>
  )
  const beside = [1, 2].slice(0, stills.length - 1).map((step) => (active + step) % stills.length)

  return (
    <div ref={artRef} onKeyDown={onKeyDown}>
      {/* Mobile: swipeable track. aspect-[4/5] matches the photos' own ratio
          (GALLERY_WIDTH/HEIGHT above), so nothing is cropped off. */}
      <div className="md:hidden">
        <div className="relative">
          <div ref={viewportRef} className="w-full overflow-hidden aspect-[4/5] bg-ink">
            <div ref={trackRef} className="flex w-full h-full">
              {(hasLoop ? [photos[photos.length - 1], ...photos, photos[0]] : photos).map((photo, i) => photo.video && trackPos === i ? (
                <GalleryVideo key={`${photo.video}-${i}`} photo={photo} label={altFor(photo)} />
              ) : (
                <MobileZoomableImage
                  key={`${photo.base}-${i}`}
                  base={photo.base}
                  alt={altFor(photo)}
                  air={needsAir(photo)}
                  isActive={trackPos === i}
                  hidden={trackPos !== i}
                  priority={i === (hasLoop ? 1 : 0)}
                  onZoomChange={(z) => {
                    zoomedRef.current = z
                  }}
                />
              ))}
            </div>
          </div>
          <OtherColor photo={current} />
          {!current.video && (
            <button
              type="button"
              onClick={() => setViewer('photo')}
              aria-label={t('gallery.open')}
              className="absolute right-0 bottom-0 w-11 h-11 flex items-center justify-center text-paper"
            >
              <ExpandIcon className="w-5 h-5" />
            </button>
          )}
        </div>
        <ViewTabs photos={photos} active={active} onSelect={show} />
        {artworkButton}
      </div>

      {/* Desktop: one photo at a time. Sticky, so the photo stays in view
          while the taller info column scrolls past it. 116px = the
          announcement bar (36px) + header (80px) above it (Header.tsx). The
          width is also held back by the window's height, so photo and view
          tabs always fit on screen together. On a wide screen the next photos
          stand beside it (.gallery-* in styles/index.css). */}
      <div className="gallery-desk hidden md:flex gap-4 items-start md:sticky md:top-[132px]">
        <div className="gallery-main">
          <div className="relative">
            <OtherColor photo={current} />
            {current.video ? (
              <GalleryVideo key={current.video} photo={current} label={altFor(current)} />
            ) : (
              <ZoomableImage base={current.base} air={needsAir(current)} alt={altFor(current)} onClick={() => setViewer('photo')} />
            )}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => goTo(-1)}
                  aria-label={t('common.previousPhoto')}
                  className="absolute left-0 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center text-paper/80 hover:text-paper"
                >
                  <ArrowIcon direction="left" />
                </button>
                <button
                  type="button"
                  onClick={() => goTo(1)}
                  aria-label={t('common.nextPhoto')}
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center text-paper/80 hover:text-paper"
                >
                  <ArrowIcon direction="right" />
                </button>
              </>
            )}
          </div>
          <ViewTabs photos={photos} active={active} onSelect={show} />
          {artworkButton}
        </div>
        <div className={`gallery-side ${beside.length === 1 ? 'gallery-side-one' : ''} hidden min-[1400px]:flex flex-1 min-w-0 flex-col gap-4`}>
          {beside.map((i) => (
            <button
              key={i}
              type="button"
              onClick={() => show(i)}
              aria-label={altFor(photos[i])}
              className={`relative block w-full aspect-[4/5] overflow-hidden ${photoCut(photos[i].base).tile}`}
            >
              <span className="cut-light">
                <img
                  src={productImage(photos[i].base, 600, 750)}
                  srcSet={srcSet(photos[i].base)}
                  sizes="320px"
                  loading="lazy"
                  alt=""
                  style={photoCut(photos[i].base).style}
                  className={`w-full h-full object-cover ${needsAir(photos[i]) ? 'photo-air' : ''}`}
                />
              </span>
              <OtherColor photo={photos[i]} />
            </button>
          ))}
        </div>
      </div>

      {viewer === 'artwork' && prints.length > 0 ? (
        <FullScreenViewer
          photos={prints}
          altFor={(print) =>
            `${t('gallery.artworkAlt', { name })}: ${t(`product.view.${print.view}`)}${print.words ? `. ${t('gallery.reads', { words: print.words })}` : ''}`
          }
          active={printSide}
          ground={ground}
          onSelect={setPrintSide}
          onClose={() => setViewer(null)}
        />
      ) : viewer && (
        <FullScreenViewer
          photos={stills}
          altFor={altFor}
          active={active}
          close={viewer === 'artwork'}
          onSelect={show}
          onClose={() => setViewer(null)}
        />
      )}
    </div>
  )
}
