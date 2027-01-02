import { useEffect, useRef, useState } from 'react'
import { LL } from './LL'
import { useLocale } from '@/hooks/useLocale'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { useAddToCart } from '@/hooks/useAddToCart'
import { SwatchDot } from './SwatchDot'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { WishlistButton } from './WishlistButton'
import { CloseIcon, FlipIcon, PlusIcon } from './icons'
import { cardImage } from '@/lib/cardImage'
import { photoCut } from '@/lib/photoCut'
import { Backdrop } from '@/components/Backdrop'
import { cardPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { sizeLabel } from '@/lib/sizeLabel'
import { sizesAvailableForColor } from '@/lib/variantAvailability'
import { trackEvent } from '@/lib/track'

export interface ProductCardProps {
  product: Product
  // Opens on this color, e.g. when the shopper filtered by it.
  color?: string
  // First row on the page: load now, not when scrolled to.
  priority?: boolean
  onSelect?: () => void
}

export function ProductCard({ product, color: requestedColor, priority = false, onSelect }: ProductCardProps) {
  const [pickedColor, setPickedColor] = useState<string | null>(null)
  const [flipped, setFlipped] = useState(false)
  // The second photo is only fetched once someone shows interest in it.
  const [wantsSecond, setWantsSecond] = useState(false)
  const [secondReady, setSecondReady] = useState(false)
  const [pickingSize, setPickingSize] = useState(false)
  const sizePanel = useRef<HTMLDivElement>(null)
  const quickAddRef = useRef<HTMLButtonElement>(null)
  const addItem = useAddToCart()
  const { t, locale } = useLocale()
  const { colorLabel } = useFilterLabels()
  const wide = useMediaQuery('(min-width: 768px)')

  const { name } = localizedProductText(product, locale)
  const soldOut = product.availability === 'sold_out'
  const color = pickedColor ?? requestedColor ?? product.colors[0] ?? null
  const [lead, second] = cardPhotos(product, color)
  const sizes = sizesAvailableForColor(product, color)
  // One mark at most: what limits the choice first, then what the owner says
  // about the piece, then its age.
  const mark = soldOut
    ? t('product.soldOut')
    : product.availability === 'low_stock'
      ? t('product.lowStock')
      : product.label
        ? t(`product.label.${product.label}`)
        : product.new
          ? t('product.new')
          : null
  const href =
    color && color !== product.colors[0]
      ? `/product/${product.slug}?color=${encodeURIComponent(color)}`
      : `/product/${product.slug}`

  // A phone shows one row that moves sideways, so the color somebody filtered
  // by comes first there instead of waiting out of sight.
  const swatches = !wide && requestedColor ? [requestedColor, ...product.colors.filter((c) => c !== requestedColor)] : product.colors

  useEffect(() => setSecondReady(false), [second?.base])
  useEffect(() => {
    if (pickingSize) sizePanel.current?.querySelector('button')?.focus({ preventScroll: true })
  }, [pickingSize])

  const show = (on: boolean) => {
    if (on) setWantsSecond(true)
    setFlipped(on)
  }
  const closeSizes = () => {
    setPickingSize(false)
    quickAddRef.current?.focus({ preventScroll: true })
  }

  const photo = (base: string, className: string, eager: boolean, onLoad?: () => void) => (
    <img
      {...cardImage(base)}
      width={600}
      height={750}
      alt=""
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      {...(eager && priority ? { fetchPriority: 'high' as const } : {})}
      onLoad={onLoad}
      style={photoCut(base).style}
      className={`absolute inset-0 w-full h-full object-cover photo-air transition-opacity duration-500 ease-witd ${className}`}
    />
  )

  return (
    <article
      className="group relative max-md:self-stretch max-md:flex max-md:flex-col"
      onPointerEnter={(e) => e.pointerType === 'mouse' && show(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && show(false)}
      onKeyDown={(e) => e.key === 'Escape' && pickingSize && closeSizes()}
    >
      <Backdrop art={product} photo={lead?.base} className="relative aspect-[4/5] overflow-hidden">
        {/* The name below is the real link; this one just makes the photo
            clickable, so it stays out of the tab order. */}
        <LL to={href} tabIndex={-1} aria-hidden="true" onClick={onSelect} className="absolute inset-0">
          <span className="cut-light">
            {lead && photo(lead.base, flipped && secondReady ? 'opacity-0' : 'opacity-100', priority)}
            {second &&
              wantsSecond &&
              photo(second.base, flipped && secondReady ? 'opacity-100' : 'opacity-0', true, () => setSecondReady(true))}
          </span>
        </LL>

        {mark && (
          <p className="absolute top-3 left-3 text-xs tracking-widest uppercase text-paper pointer-events-none">
            {mark}
          </p>
        )}

        <WishlistButton product={product} color={color} className="absolute top-0 right-0 w-11 h-11 [filter:drop-shadow(0_0_1.5px_rgba(0,0,0,0.9))]" />

        {second && !pickingSize && (
          <button
            type="button"
            onClick={() => {
              show(!flipped)
              trackEvent('flip_product', 'card')
            }}
            aria-label={`${t(`product.view.${(flipped ? lead : second).view}`)}. ${t(flipped ? 'product.showLeadPhoto' : 'product.showOtherPhoto', { name })}`}
            className="absolute bottom-0 left-0 min-w-11 h-11 md:pl-2.5 md:pr-3 flex items-center justify-center gap-1.5 bg-ink/80 text-xs tracking-widest uppercase text-paper opacity-0 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          >
            <FlipIcon className="w-5 h-5 md:w-4 md:h-4" />
            {/* On a phone the word would cover the hem of the garment. */}
            <span className="hidden md:inline">{t(`product.view.${(flipped ? lead : second).view}`)}</span>
          </button>
        )}

        {!soldOut && color && sizes.length > 0 && !pickingSize && (
          <button
            ref={quickAddRef}
            type="button"
            onClick={() => setPickingSize(true)}
            aria-label={t('product.quickAddNamed', { name })}
            className="absolute right-0 bottom-0 w-11 h-11 flex items-center justify-center bg-paper text-black [@media(hover:hover)]:md:w-full [@media(hover:hover)]:md:opacity-0 [@media(hover:hover)]:md:group-hover:opacity-100 focus-visible:!opacity-100 transition-opacity duration-200"
          >
            <PlusIcon className="w-5 h-5 [@media(hover:hover)]:md:hidden" />
            <span className="hidden [@media(hover:hover)]:md:inline text-xs tracking-widest uppercase">
              {t('product.quickAdd')}
            </span>
          </button>
        )}

        {/* Nothing is added until a size is chosen, and the color it will be
            added in is written right above the sizes. */}
        {pickingSize && (
          <div ref={sizePanel} role="group" aria-label={t('product.selectSize')} className="absolute inset-x-0 bottom-0 bg-paper text-black p-3">
            <div className="flex items-start justify-between gap-2 mb-2">
              <p className="text-xs leading-snug">
                {t('product.sizeForColor', { color: color ? colorLabel(color) : '' })}
              </p>
              <button type="button" onClick={closeSizes} aria-label={t('common.close')} className="order-last -m-2 p-2">
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    if (color) addItem(product, s, color, 1)
                    setPickingSize(false)
                  }}
                  className="min-w-10 h-10 px-2 text-sm border border-black/30 hover:bg-black hover:text-paper transition-colors"
                >
                  {sizeLabel(s, t)}
                </button>
              ))}
            </div>
          </div>
        )}
      </Backdrop>

      <div className="mt-3 md:flex md:items-start md:justify-between md:gap-3">
        <h3 className="text-[15px] leading-snug min-w-0 [overflow-wrap:anywhere]">
          <LL to={href} onClick={onSelect} className="text-paper hover:underline underline-offset-4">
            {name}
          </LL>
        </h3>
        <p className="mt-1 md:mt-0 text-[15px] text-paper whitespace-nowrap">{formatPrice(product.price, 'CAD')}</p>
      </div>
      {product.bestseller && <p className="mt-1 text-xs text-mist">{t('product.bestseller')}</p>}

      {product.colors.length > 1 && (
        // On a phone: one line of large dots on every card, at the same height on
        // both cards of a row (mt-auto), swiped sideways when there are more.
        <div
          className={`-ml-1.5 flex items-center max-md:mt-auto max-md:pt-1 max-md:overflow-x-auto max-md:overscroll-x-contain max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden md:mt-1 md:flex-wrap ${
            swatches.length > 4 ? 'max-md:pr-5 max-md:[mask-image:linear-gradient(to_right,#000_calc(100%-22px),transparent)]' : ''
          }`}
          role="group"
          aria-label={t('product.color')}
        >
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setPickedColor(c)}
              aria-label={colorLabel(c)}
              aria-pressed={c === color}
              title={colorLabel(c)}
              className="w-[min(36px,10.7vw)] h-11 md:w-7 md:h-7 shrink-0 flex items-center justify-center md:hover:scale-110 transition-transform duration-150"
            >
              <SwatchDot
                color={c}
                className={`block w-[26px] h-[26px] md:w-[18px] md:h-[18px] rounded-full border border-paper/40 ${
                  c === color ? 'ring-1 ring-paper ring-offset-2 ring-offset-black' : ''
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
