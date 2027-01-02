import type { CSSProperties } from 'react'
import { LL } from './LL'
import { Quiz } from './Quiz'
import { ThemeSymbol } from './ThemeSymbol'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { useCategoryLabel } from '@/hooks/useFilterLabels'
import type { Product } from '@/types/product'
import { slugify } from '@/lib/catalogUrl'
import { formatPrice } from '@/lib/format'
import { photoSrcSet, productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { Backdrop } from '@/components/Backdrop'
import { cardPhotos, productPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { THEMES, productsForTheme } from '@/lib/themes'
import { CATEGORY_COVERS, DETAILS } from '@/data/home'

const WRAP = 'max-w-content mx-auto px-5 md:px-8'
const H2 = 'font-display text-3xl md:text-4xl text-paper'

const srcSet = (base: string) => photoSrcSet(base, 400, 600, 900, 1400)

function coverFor(products: Product[], category: string): string | undefined {
  const cover = CATEGORY_COVERS[category]
  const chosen = cover && products.find((p) => p.slug === cover.slug)
  if (chosen) {
    const photos = productPhotos(chosen, cover.color)
    return (photos.find((p) => p.view === cover.view) ?? photos[0])?.base
  }
  const first = products.find((p) => p.category === category)
  return first && cardPhotos(first)[0]?.base
}

// Whole garments, never a crop: the point is to see at once what is sold.
export function ShopByCategory() {
  const { t } = useLocale()
  const { products, categoryNames } = useProducts()
  const categoryLabel = useCategoryLabel()
  const order = Object.keys(CATEGORY_COVERS)
  const place = (c: string) => (order.includes(c) ? order.indexOf(c) : order.length)
  const categories = categoryNames
    .slice(1)
    .filter((c) => products.some((p) => p.category === c))
    .sort((a, b) => place(a) - place(b))
  if (categories.length < 2) return null

  return (
    <section className={`${WRAP} pb-20 md:pb-28`}>
      <h2 className={`${H2} mb-8 md:mb-10`}>{t('home.shopByCategory')}</h2>
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-6">
        {categories.map((category) => {
          const base = coverFor(products, category)
          const count = products.filter((p) => p.category === category).length
          return (
            <li key={category}>
              <LL to={`/shop/${slugify(category)}`} className="group block">
                <Backdrop art={{ slug: slugify(category), tags: [] }} photo={base} className="aspect-[4/5] overflow-hidden">
                  {base && (
                    <span className="cut-light">
                      <img
                        src={productImage(base, 600, 750)}
                        srcSet={srcSet(base)}
                        sizes="(min-width: 768px) 24vw, 46vw"
                        alt=""
                        loading="lazy"
                        style={photoCut(base).style}
                        className="w-full h-full object-contain photo-air transition-transform duration-700 ease-witd group-hover:scale-[1.04]"
                      />
                    </span>
                  )}
                </Backdrop>
                <span className="mt-3 block font-display text-xl md:text-2xl text-paper">{categoryLabel(category)}</span>
                <span className="mt-0.5 block text-sm text-paper/70">
                  {t(count === 1 ? 'shop.pieceCount' : 'shop.pieceCount_plural', { count })}
                </span>
              </LL>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function ShopByMeaning() {
  const { t } = useLocale()
  const { products } = useProducts()
  const themes = THEMES.map((id) => ({ id, count: productsForTheme(products, id).length })).filter((x) => x.count > 0)
  if (themes.length === 0) return null

  return (
    <section className={`${WRAP} py-20 md:py-28 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-16`}>
      <div className="lg:sticky lg:top-40 lg:self-start">
        <h2 className="font-display text-4xl md:text-5xl text-paper leading-tight text-balance">{t('meaning.question')}</h2>
        <p className="mt-4 text-base text-paper/75 leading-relaxed max-w-sm">{t('meaning.intro')}</p>
      </div>
      <ul className="mt-10 lg:mt-0 grid grid-cols-2 gap-x-4 sm:gap-x-10">
        {themes.map(({ id, count }) => (
          <li key={id} className="border-t border-line">
            <LL to={`/meaning/${id}`} className="group block sm:flex sm:items-center sm:gap-5 py-4 md:py-5">
              <ThemeSymbol theme={id} className="-ml-1.5 sm:ml-0 w-11 h-11 md:w-12 md:h-12 shrink-0 text-mist group-hover:text-paper transition-colors duration-300" />
              <span className="mt-2 sm:mt-0 block sm:flex-1 font-display text-lg sm:text-2xl text-paper">{t(`themes.${id}.name`)}</span>
              <span className="hidden sm:block text-sm text-mist">{count}</span>
            </LL>
          </li>
        ))}
      </ul>
    </section>
  )
}

function FeaturedTile({ product, large }: { product: Product; large: boolean }) {
  const { locale } = useLocale()
  const lead = cardPhotos(product)[0]
  const { name, idea } = localizedProductText(product, locale)
  return (
    <LL
      to={`/product/${product.slug}`}
      className={`group flex flex-col ${large ? 'col-span-2 md:row-span-2' : ''}`}
    >
      <Backdrop art={product} photo={lead?.base} className={`relative overflow-hidden ${large ? 'aspect-[4/5] md:aspect-auto md:flex-1' : 'aspect-[4/5]'}`}>
        {lead && (
          <span className="cut-light">
            <img
              src={productImage(lead.base, 600, 750)}
              srcSet={srcSet(lead.base)}
              sizes={large ? '(min-width: 768px) 50vw, (min-resolution: 2.5dppx) 66vw, 92vw' : '(min-width: 768px) 24vw, 46vw'}
              alt=""
              loading="lazy"
              style={photoCut(lead.base).style}
              className="absolute inset-0 w-full h-full object-contain photo-air transition-transform duration-700 ease-witd group-hover:scale-[1.03]"
            />
          </span>
        )}
      </Backdrop>
      <span className="mt-3 flex items-baseline justify-between gap-4">
        <span className={`font-display text-paper ${large ? 'text-2xl' : 'text-lg'}`}>{name}</span>
        <span className="text-[15px] text-paper whitespace-nowrap">{formatPrice(product.price, 'CAD')}</span>
      </span>
      {large && idea && <span className="mt-2 text-base text-paper/75 leading-relaxed max-w-prose">{idea}</span>}
    </LL>
  )
}

export function FeaturedPieces({ products }: { products: Product[] }) {
  const { t } = useLocale()
  if (products.length === 0) return null
  // The mosaic needs one large and two or four small; with any other number
  // the last one would dangle.
  const shown = products.slice(0, products.length >= 5 ? 5 : 3)
  return (
    <section className={`${WRAP} pb-20 md:pb-28`}>
      <h2 className={`${H2} mb-8 md:mb-10`}>{t('home.featuredPieces')}</h2>
      <div className={`grid grid-cols-2 gap-x-4 gap-y-10 md:gap-x-6 ${shown.length === 5 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        {shown.map((product, i) => (
          <FeaturedTile key={product.id} product={product} large={i === 0} />
        ))}
      </div>
    </section>
  )
}

export function TheDetails() {
  const { t } = useLocale()
  const { products } = useProducts()
  const items = DETAILS.flatMap((d) => {
    const product = products.find((p) => p.slug === d.slug)
    const base = product && productPhotos(product).find((p) => p.view === d.view)?.base
    return product && base ? [{ ...d, base }] : []
  })
  if (items.length === 0) return null

  return (
    <section className="bg-[#0F0F0D] border-y border-line">
      <div className={`${WRAP} py-20 md:py-28`}>
        <h2 className={H2}>{t('home.detailsTitle')}</h2>
        <div className="mt-8 md:mt-10 grid gap-10 md:grid-cols-3 md:gap-6">
          {items.map((d) => (
            <figure key={d.id}>
              <LL to={`/product/${d.slug}`} className="block aspect-[4/3] md:aspect-square overflow-hidden bg-ink">
                <img
                  src={productImage(d.base, 900, 1125)}
                  srcSet={photoSrcSet(d.base, 900, 1400)}
                  sizes="(min-width: 768px) 900px, 300px"
                  alt={t(`home.details.${d.id}.alt`)}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                  style={{ objectPosition: `${d.x}% ${d.y}%`, transform: `scale(${d.zoom})`, transformOrigin: `${d.x}% ${d.y}%` } as CSSProperties}
                />
              </LL>
              <figcaption className="mt-4">
                <h3 className="font-display text-xl text-paper">{t(`home.details.${d.id}.title`)}</h3>
                <p className="mt-2 text-base text-paper/75 leading-relaxed max-w-sm">{t(`home.details.${d.id}.body`)}</p>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}

export function DiscoverTeaser() {
  return (
    <section id="quiz" className={`${WRAP} pb-20 md:pb-28`}>
      <Quiz />
    </section>
  )
}

// "Worn in the real world". Real photos of real customers, added in the admin
// panel (Content tab) with their permission. Not on the page while there are none.
export function PeopleOfWitd() {
  const { t } = useLocale()
  const { products, merchandising } = useProducts()
  if (merchandising.gallery.length === 0) return null
  return (
    <section className={`${WRAP} py-20 md:py-28`}>
      <h2 className={`${H2} mb-8 md:mb-10`}>{t('home.peopleTitle')}</h2>
      <ul className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {merchandising.gallery.map(({ photo, name, product: slug }) => {
          const product = products.find((p) => p.slug === slug)
          const alt = t('home.peopleAlt', { name: name || 'WITD' })
          const picture = (
            <img
              src={productImage(photo, 600, 750)}
              srcSet={srcSet(photo)}
              sizes="(min-width: 768px) 24vw, 46vw"
              alt={alt}
              loading="lazy"
              className="w-full aspect-[4/5] object-cover"
            />
          )
          return (
            <li key={photo}>
              {product ? <LL to={`/product/${product.slug}`}>{picture}</LL> : picture}
              {name && <p className="mt-2 text-sm text-paper/80">{name}</p>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
