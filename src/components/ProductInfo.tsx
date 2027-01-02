import type { ReactNode } from 'react'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { store, shippingPolicy } from '@/lib/store'
import { useLocale } from '@/hooks/useLocale'
import { localizedProductText } from '@/lib/productText'
import { photoSrcSet, productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { Backdrop } from '@/components/Backdrop'
import { cardPhotos } from '@/lib/productPhotos'
import { compositionFor, decorations, garmentSpec, hasSleeveMark } from '@/lib/garmentSpecs'
import { productThemes } from '@/lib/themes'
import { weightClass } from '@/lib/collections'
import { sizeChartFor } from '@/lib/sizeCharts'
import { translateFit, translateMaterials, translateCare } from '@/lib/productSpecLabels'
import type { useProductPurchase } from '@/hooks/useProductPurchase'
import { SizeSelector } from './SizeSelector'
import { ColorSelector } from './ColorSelector'
import { sizesAvailableForColor } from '@/lib/variantAvailability'
import { NotifyMeForm } from './NotifyMeForm'
import { Accordion } from './Accordion'
import { ThemeSymbol } from './ThemeSymbol'
import { WishlistButton } from './WishlistButton'
import { LL } from './LL'

interface ProductInfoProps {
  product: Product
  purchase: ReturnType<typeof useProductPurchase>
  onOpenGuide: () => void
}

// The purchase half of the page: what it is, what it costs, which one, buy
// it, and what delivery adds. Everything longer sits underneath in accordions.
export function ProductInfo({ product, purchase, onOpenGuide }: ProductInfoProps) {
  const { color, setColor, size, selectSize, needsSize, soldOut, addToCart, buyNow, liveAvailability } = purchase
  const { t, locale } = useLocale()
  const policy = shippingPolicy()
  const { name, description } = localizedProductText(product, locale)
  const shipsFree = product.price >= policy.freeShippingThreshold

  return (
    <div>
      <div className="flex items-start justify-between gap-4">
        <h1 className="font-display text-3xl md:text-5xl text-paper leading-tight text-balance">{name}</h1>
        <WishlistButton product={product} color={color} className="shrink-0 w-11 h-11 -mr-2.5 md:mt-1" />
      </div>
      <p className="mt-2 text-2xl text-paper">{formatPrice(product.price, 'CAD')}</p>
      <KeyFacts product={product} color={color} />
      <p className="mt-4 md:mt-5 text-base md:text-[17px] text-paper/85 leading-relaxed max-w-prose">{description}</p>

      {soldOut && <p className="mt-4 text-sm text-paper border border-line inline-block px-3 py-2">{t('product.soldOut')}</p>}

      <div className="mt-7 md:mt-8 space-y-6 md:space-y-7">
        {product.colors.length > 0 && <ColorSelector colors={product.colors} selected={color} onSelect={setColor} />}

        <div id="size-selector">
          <SizeSelector
            sizes={product.sizes}
            availableSizes={soldOut ? [] : sizesAvailableForColor(product, color, liveAvailability)}
            selected={size}
            onSelect={selectSize}
            onOpenGuide={onOpenGuide}
          />
          <p role="alert" className="text-sm text-[#D98A72]">
            {needsSize && <span className="block mt-2">{t('product.pleaseSelectSize')}</span>}
          </p>
        </div>
      </div>

      {soldOut ? (
        <div className="mt-8">
          <p className="text-xs tracking-widest uppercase text-paper mb-2">{t('product.notifyMe')}</p>
          <p className="text-sm text-mist">{t('product.notifyMeBody', { name })}</p>
          <NotifyMeForm key={product.id} productId={product.id} productName={name} />
        </div>
      ) : (
        <>
          <div id="primary-buy-cta" className="mt-7 flex flex-col gap-3">
            <button
              type="button"
              onClick={addToCart}
              className="w-full h-14 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors"
            >
              {size ? t('product.addToCartWithPrice', { price: formatPrice(product.price, 'CAD') }) : t('product.selectSize')}
            </button>
            <button
              type="button"
              onClick={buyNow}
              className="w-full h-14 border border-paper/60 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
            >
              {t('product.buyNow')}
            </button>
          </div>

          <ul className="mt-5 space-y-1.5 text-sm text-paper/70">
            <li>
              {shipsFree
                ? t('product.shipsFree')
                : t('product.shippingCost', {
                    flat: formatPrice(policy.shippingFlatRate, 'CAD'),
                    threshold: formatPrice(policy.freeShippingThreshold, 'CAD'),
                  })}
            </li>
            <li>
              {t('product.returnsShipsIn', {
                days: store.returnWindowDays,
                min: store.fulfillmentDaysMin,
                max: store.fulfillmentDaysMax,
                shipsTo: t('store.shipsTo'),
              })}
            </li>
            <li>{t('product.securePayment')}</li>
          </ul>
        </>
      )}

      <div className="mt-8 border-t border-line">
        <ProductAccordions product={product} color={color} onOpenGuide={onOpenGuide} />
      </div>
    </div>
  )
}

// What it is made of, next to the price: for the chosen color, because the
// same garment is a different blend in some of them.
function KeyFacts({ product, color }: { product: Product; color: string | null }) {
  const { t } = useLocale()
  const spec = garmentSpec(product)
  if (!spec) return null
  const weight = weightClass(product)
  const facts = [
    spec.gsm && `${spec.gsm} GSM${weight ? `, ${t(`filters.weightClass.${weight}`).toLowerCase()}` : ''}`,
    spec.construction.includes('brushedFleece') && t('specs.construction.brushedFleece'),
    compositionFor(spec, color)
      .map(([pct, fibre]) => `${pct}% ${t(`specs.fibre.${fibre}`)}`)
      .join(', '),
    decorations(product).includes('embroidery') && t('specs.decoration.embroidery'),
    hasSleeveMark(product) && t('specs.sleeveMark'),
  ].filter(Boolean)
  return (
    <ul className="mt-4 flex flex-wrap gap-2" aria-label={t('product.materialsAndSpecs')}>
      {facts.map((fact) => (
        <li key={String(fact)} className="border border-line bg-[#141311] px-3 py-1.5 text-sm text-paper/90">
          {fact}
        </li>
      ))}
    </ul>
  )
}

function Spec({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-2">
      <dt className="text-mist">{label}</dt>
      <dd className="text-paper/85">{children}</dd>
    </div>
  )
}

function ProductAccordions({ product, color, onOpenGuide }: { product: Product; color: string | null; onOpenGuide: () => void }) {
  const { t, locale } = useLocale()
  const policy = shippingPolicy()
  const spec = garmentSpec(product)
  const technique = decorations(product)
  const fitKey = sizeChartFor(product)?.fit
  const fit = fitKey ? t(`sizeGuide.fit.${fitKey}`) : translateFit(product.fit, locale)

  return (
    <>
      <Accordion level="h2" title={t('product.materialsAndSpecs')} defaultOpen>
        <dl className="-my-2">
          <Spec label={t('specs.composition')}>
            {spec
              ? compositionFor(spec, color)
                  .map(([pct, fibre]) => `${pct}% ${t(`specs.fibre.${fibre}`)}`)
                  .join(', ')
              : translateMaterials(product.materials, locale)}
          </Spec>
          {spec?.gsm && (
            <Spec label={t('specs.weight')}>{t('specs.weightValue', { gsm: spec.gsm, oz: spec.ozPerSqYd })}</Spec>
          )}
          {technique.length > 0 && (
            <Spec label={t('specs.artwork')}>
              {[...technique.map((d) => t(`specs.decoration.${d}`)), ...(hasSleeveMark(product) ? [t('specs.sleeveMark')] : [])].join(', ')}
            </Spec>
          )}
          {spec && (
            <Spec label={t('specs.make')}>
              <ul className="space-y-1">
                {spec.construction.map((key) => (
                  <li key={key}>{t(`specs.construction.${key}`)}</li>
                ))}
              </ul>
            </Spec>
          )}
          <Spec label={t('specs.care')}>
            {spec?.care ? t(`specs.careText.${spec.care}`) : translateCare(product.careInstructions, locale)}
          </Spec>
        </dl>
      </Accordion>
      <Accordion level="h2" title={t('product.fitAndSize')}>
        <p>{fit}</p>
        <button type="button" onClick={onOpenGuide} className="mt-2 py-2 text-paper underline underline-offset-4 hover:text-paper/70">
          {t('product.viewSizeGuide')}
        </button>
      </Accordion>
      <Accordion level="h2" title={t('product.shippingAndReturns')}>
        <p>
          {t('product.shippingReturnsBody', {
            min: store.fulfillmentDaysMin,
            max: store.fulfillmentDaysMax,
            flat: formatPrice(policy.shippingFlatRate, 'CAD'),
            amount: formatPrice(policy.freeShippingThreshold, 'CAD'),
            days: store.returnWindowDays,
            shipsTo: t('store.shipsTo'),
          })}
        </p>
        <LL to="/help" className="inline-block mt-2 py-2 text-paper underline underline-offset-4 hover:text-paper/70">
          {t('product.moreHelp')}
        </LL>
      </Accordion>
      <Accordion level="h2" title={t('product.details')}>
        <p>{t('product.sku', { sku: product.sku })}</p>
      </Accordion>
    </>
  )
}

// "The Story Behind": the piece's own idea text, next to the artwork it is
// about, and the themes it belongs to. Uses only what is already written for
// that product; a piece without an idea text has no such section.
export function ProductStory({ product, color }: { product: Product; color: string | null }) {
  const { t, locale } = useLocale()
  const { name, idea } = localizedProductText(product, locale)
  const themes = productThemes(product)
  const photo = cardPhotos(product, color)[0]
  if (!idea || !photo) return null
  const closeUp = product.category === 'T-Shirts' || product.category === 'Hoodies'

  return (
    <section className="mt-16 md:mt-28 grid md:grid-cols-2 bg-ink" aria-labelledby="story-title">
      <Backdrop art={product} photo={photo.base} className="aspect-square md:aspect-auto md:min-h-[520px] overflow-hidden relative">
        <span className="cut-light">
          <img
            src={productImage(photo.base, 900, 1125)}
            srcSet={photoSrcSet(photo.base, 900, 1400)}
            sizes="(min-width: 768px) 900px, 300px"
            alt={t('gallery.artworkAlt', { name })}
            loading="lazy"
            decoding="async"
            className={`absolute inset-0 w-full h-full ${closeUp ? 'object-cover photo-cut-cover' : 'object-contain photo-air'}`}
            style={{
              ...photoCut(photo.base).style,
              ...(closeUp && { objectPosition: '50% 38%', transform: 'scale(1.45)', transformOrigin: '50% 40%' }),
            }}
          />
        </span>
      </Backdrop>
      <div className="px-6 py-10 md:p-14 lg:p-20 flex flex-col justify-center">
        <h2 id="story-title" className="text-base text-mist">
          {t('product.storyBehind', { name })}
        </h2>
        <p className="mt-4 font-display text-2xl md:text-3xl text-paper leading-snug text-pretty">{idea}</p>
        {themes.length > 0 && (
          <ul className="mt-8 flex flex-wrap gap-x-7 gap-y-2" aria-label={t('filters.meaning')}>
            {themes.map((id) => (
              <li key={id}>
                <LL to={`/meaning/${id}`} className="group flex items-center gap-2.5 py-2 text-base text-paper">
                  <ThemeSymbol theme={id} className="w-8 h-8 text-mist group-hover:text-paper transition-colors" />
                  <span className="group-hover:underline underline-offset-4">{t(`themes.${id}.name`)}</span>
                </LL>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
