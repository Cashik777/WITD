import { useEffect, useRef, useState } from 'react'
import { LL } from './LL'
import { ShopDropButton } from './ShopDropButton'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { HERO_MEDIA, HERO_SIZES, type HeroMedia } from '@/data/hero'
import { productImage } from '@/lib/productImage'
import { localizedProductText } from '@/lib/productText'
import { formatPrice } from '@/lib/format'

const spin = { transformBox: 'view-box' as const, transformOrigin: '400px 400px' }

// The orbits the garment sits inside. Scrolling drives them, each ring and
// arc at its own rate and direction, and the pupil at the centre (hidden
// behind the garment until it moves) echoes the eye in the WITD mark.
function Orbits() {
  const parts = useRef<(SVGElement | null)[]>([])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rates = [0.04, -0.07, 0.1, -0.13, 0.16]
    let ticking = false
    const apply = () => {
      parts.current.forEach((el, i) => {
        if (el) el.style.transform = `rotate(${window.scrollY * rates[i]}deg)`
      })
      ticking = false
    }
    const onScroll = () => {
      if (ticking || window.scrollY > window.innerHeight * 1.2) return
      ticking = true
      requestAnimationFrame(apply)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const part = (i: number) => (el: SVGElement | null) => {
    parts.current[i] = el
  }
  return (
    <svg viewBox="0 0 800 800" fill="none" aria-hidden="true" className="absolute left-1/2 top-1/2 w-[128%] max-w-none -translate-x-1/2 -translate-y-1/2">
      <circle cx="400" cy="400" r="390" stroke="#26251F" strokeWidth="1.5" />
      <circle ref={part(0)} cx="400" cy="400" r="352" stroke="#3A382F" strokeWidth="1.5" strokeDasharray="2 14" style={spin} />
      <circle ref={part(1)} cx="400" cy="400" r="300" stroke="#26251F" strokeWidth="1.5" strokeDasharray="640 60" style={spin} />
      <path ref={part(2)} d="M 60 400 A 340 340 0 0 1 740 400" stroke="#8FA98F" strokeWidth="2" opacity=".45" style={spin} />
      <path ref={part(3)} d="M 118 268 A 312 312 0 0 1 690 520" stroke="#7E93B0" strokeWidth="2" opacity=".4" style={spin} />
      <path ref={part(4)} d="M 150 586 A 312 312 0 0 1 586 150" stroke="#AD7B6E" strokeWidth="2" opacity=".4" style={spin} />
    </svg>
  )
}

function useAllowsVideo(): boolean {
  const [allowed, setAllowed] = useState(false)
  useEffect(() => {
    const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData
    setAllowed(!saveData && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  }, [])
  return allowed
}

function Garment({ media, alt, backAlt, showBack }: { media: HeroMedia; alt: string; backAlt: string; showBack: boolean }) {
  const allowsVideo = useAllowsVideo()
  const src = (pattern: string, w: number) => pattern.replace('{w}', String(w))
  const srcSet = (pattern: string) => media.widths.map((w) => `${src(pattern, w)} ${w}w`).join(', ')
  // The back is fetched after the first screen has settled, so turning the
  // garment is instant but never delays what people see first.
  const [backWanted, setBackWanted] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setBackWanted(true), 2500)
    return () => window.clearTimeout(id)
  }, [])

  if (media.video && allowsVideo) {
    return (
      <video autoPlay muted loop playsInline poster={src(media.front, media.widths[1])} className="relative w-full h-full object-contain">
        {media.video.mobile && <source src={media.video.mobile} media="(max-width: 767px)" />}
        <source src={media.video.desktop} />
      </video>
    )
  }

  const side = (pattern: string, label: string, visible: boolean, first: boolean) => (
    <img
      src={src(pattern, media.widths[1])}
      srcSet={srcSet(pattern)}
      sizes={HERO_SIZES}
      width={media.width}
      height={media.height}
      alt={visible ? label : ''}
      aria-hidden={!visible}
      {...(first ? { fetchPriority: 'high' as const } : {})}
      className={`w-full h-full object-contain transition-[opacity,transform] duration-700 ease-witd ${first ? 'relative' : 'absolute inset-0'}`}
      style={{
        opacity: visible ? 1 : 0,
        transform: `perspective(1400px) rotateY(${visible ? 0 : first ? 55 : -55}deg)`,
      }}
    />
  )
  return (
    <>
      {side(media.front, alt, !showBack, true)}
      {media.back && (backWanted || showBack) && side(media.back, backAlt, showBack, false)}
    </>
  )
}

export function Hero() {
  const { t, locale } = useLocale()
  const { products, merchandising } = useProducts()
  const [showBack, setShowBack] = useState(false)

  const product = products.find((p) => p.slug === merchandising.heroSlug)
  const media = HERO_MEDIA[merchandising.heroSlug]
  const name = product ? localizedProductText(product, locale).name : ''
  const photo = product && !media ? (showBack && product.images[1]) || product.images[0] : null
  const hasBack = Boolean(media ? media.back && !media.video : product?.images[1])

  return (
    <section id="hero-section" className="relative overflow-hidden bg-black">
      <div className="max-w-content mx-auto px-5 md:px-8 flex flex-col md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] md:items-center md:gap-6 min-h-[calc(100svh-101px)] md:min-h-[min(calc(100svh-117px),820px)] pb-7 md:py-10">
        <div className="relative z-10 order-2 md:order-1">
          <h1 className="font-display text-[clamp(2.9rem,13.5vw,4.4rem)] md:text-[clamp(3.8rem,6.9vw,6.6rem)] leading-[0.94] tracking-[-0.02em] text-paper text-balance">
            {t('hero.title')}
          </h1>
          <p className="mt-3 md:mt-6 text-base md:text-xl text-paper/80">{t('hero.subtitle')}</p>
          <div className="mt-6 md:mt-10 flex flex-col sm:flex-row sm:flex-wrap gap-3">
            <ShopDropButton className="px-8 h-[52px] bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors duration-200" />
            <LL
              to="/about"
              className="px-8 h-[52px] inline-flex items-center justify-center border border-paper/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors duration-200"
            >
              {t('hero.explorePhilosophy')}
            </LL>
          </div>
        </div>

        <div className="relative order-1 md:order-2 flex-1 min-h-0 flex flex-col items-center justify-center pt-4 pb-5 md:py-0">
          <div className="relative w-[min(86vw,35svh)] md:w-[min(46vw,640px,calc((100svh-260px)*0.93))] aspect-[1400/1506]">
            <Orbits />
            {/* One soft light behind the garment, so black cloth reads as
                cloth against a black page. */}
            <div
              aria-hidden="true"
              className="absolute -inset-[14%]"
              style={{ background: 'radial-gradient(closest-side, rgba(150,144,128,.34), rgba(150,144,128,.12) 55%, transparent)' }}
            />
            {media ? (
              <Garment media={media} alt={t('hero.frontAlt', { name })} backAlt={t('hero.backAlt', { name })} showBack={showBack} />
            ) : photo ? (
              <img
                src={productImage(photo, 900, 1200)}
                alt={t(showBack ? 'hero.backAlt' : 'hero.frontAlt', { name })}
                className="relative w-full h-full object-contain"
                style={{ maskImage: 'radial-gradient(closest-side, #000 72%, transparent)', WebkitMaskImage: 'radial-gradient(closest-side, #000 72%, transparent)' }}
              />
            ) : null}
          </div>

          <div className="relative mt-2 md:mt-5 min-h-11 flex flex-wrap items-center justify-center gap-x-6 text-sm text-paper/80">
            {product && (
              <LL to={`/product/${product.slug}`} className="py-2.5 hover:text-paper underline-offset-4 hover:underline">
                {name}, {formatPrice(product.price, 'CAD')}
              </LL>
            )}
            {product && hasBack && (
              <button type="button" onClick={() => setShowBack((b) => !b)} className="py-2.5 text-paper underline underline-offset-4">
                {t(showBack ? 'hero.seeFront' : 'hero.seeBack')}
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
