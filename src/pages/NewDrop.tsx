import { Navigate, useParams } from 'react-router-dom'
import { LL } from '@/components/LL'
import { Backdrop } from '@/components/Backdrop'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { ThemeSymbol } from '@/components/ThemeSymbol'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { localText, newDropProducts, pick, type Drop } from '@/lib/merchandising'
import { productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { cardPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { isTheme, productThemes, type ThemeId } from '@/lib/themes'
import type { Product } from '@/types/product'

const NEWEST = 12

function Themes({ ids }: { ids: ThemeId[] }) {
  const { t } = useLocale()
  if (ids.length === 0) return null
  return (
    <section className="mt-16 md:mt-24">
      <h2 className="font-display text-2xl md:text-3xl text-paper">{t('newDrop.themes')}</h2>
      <ul className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
        {ids.map((id) => (
          <li key={id}>
            <LL to={`/meaning/${id}`} className="group flex items-center gap-3 py-2 font-display text-xl text-paper">
              <ThemeSymbol theme={id} className="w-10 h-10 text-mist group-hover:text-paper transition-colors" />
              <span className="group-hover:underline underline-offset-4">{t(`themes.${id}.name`)}</span>
            </LL>
          </li>
        ))}
      </ul>
    </section>
  )
}

// The page's opening picture: the first piece of the release, whole.
function Lead({ product }: { product: Product }) {
  const { locale } = useLocale()
  const photo = cardPhotos(product)[0]
  if (!photo) return null
  return (
    <LL to={`/product/${product.slug}`} className="block" aria-label={localizedProductText(product, locale).name}>
      <Backdrop art={product} photo={photo.base} className="aspect-[4/5] md:aspect-square overflow-hidden">
        <span className="cut-light">
          <img
            src={productImage(photo.base, 1400, 1750)}
            srcSet={`${productImage(photo.base, 600, 750)} 600w, ${productImage(photo.base, 1400, 1750)} 1400w`}
            sizes="(min-width: 768px) 46vw, 92vw"
            alt=""
            fetchPriority="high"
            style={photoCut(photo.base).style}
            className="w-full h-full object-contain photo-air"
          />
        </span>
      </Backdrop>
    </LL>
  )
}

function Release({ drop, others }: { drop: Drop; others: Drop[] }) {
  const { t, locale } = useLocale()
  const { products } = useProducts()
  const pieces = pick(products, drop.products)
  const manifesto = localText(drop.manifesto, locale)
  // The first paragraph is the release in one line; the rest reads as a letter.
  const [opening, ...rest] = manifesto.split(/\n{2,}/)
  const number = drop.number && t('newDrop.number', { number: drop.number })
  const date =
    drop.date && new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${drop.date}T00:00:00Z`))
  const chosen = drop.themes.filter(isTheme)
  const themes = chosen.length > 0 ? chosen : [...new Set(pieces.flatMap(productThemes))].slice(0, 4)
  useDocumentMeta(t('newDrop.metaTitle', { title: drop.title }), opening || t('meta.newDropDescription'))

  return (
    <>
      <header className="grid md:grid-cols-2 gap-8 md:gap-14 items-center">
        <div className="order-2 md:order-1">
          {(number || date) && (
            <p className="flex flex-wrap gap-x-6 text-base text-paper/75">
              {number && <span>{number}</span>}
              {date && <time dateTime={drop.date}>{date}</time>}
            </p>
          )}
          <h1 className="mt-3 font-display text-5xl md:text-7xl text-paper leading-[0.98] text-balance">{drop.title}</h1>
          {opening && <p className="mt-5 font-display text-2xl md:text-3xl text-paper leading-snug text-balance">{opening}</p>}
          {rest.length > 0 && <p className="mt-6 text-lg text-paper/85 leading-relaxed whitespace-pre-line max-w-prose">{rest.join('\n\n')}</p>}
        </div>
        <div className="order-1 md:order-2">{pieces[0] && <Lead product={pieces[0]} />}</div>
      </header>

      {pieces.length > 0 && (
        <section className="mt-16 md:mt-24">
          <h2 className="mb-8 font-display text-2xl md:text-3xl text-paper">{t('newDrop.pieces')}</h2>
          <ProductGrid products={pieces} />
        </section>
      )}

      {drop.photos.length > 0 && (
        <section className="mt-16 md:mt-24" aria-label={t('newDrop.photos')}>
          <ul className="grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-6">
            {drop.photos.map((base, i) => (
              <li key={base} className={i === 0 ? 'col-span-2 lg:col-span-1' : ''}>
                <img
                  src={productImage(base, 600, 750)}
                  srcSet={`${productImage(base, 600, 750)} 600w, ${productImage(base, 1400, 1750)} 1400w`}
                  sizes="(min-width: 1024px) 32vw, 92vw"
                  width={600}
                  height={750}
                  alt={t('newDrop.photoAlt', { title: drop.title, number: i + 1 })}
                  loading="lazy"
                  className="w-full h-auto"
                />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Themes ids={themes} />

      {others.length > 0 && (
        <section className="mt-16 md:mt-24">
          <h2 className="font-display text-2xl md:text-3xl text-paper">{t('newDrop.previous')}</h2>
          <ul className="mt-5">
            {others.map((other) => (
              <li key={other.slug} className="border-t border-line">
                <LL to={`/new-drop/${other.slug}`} className="flex items-baseline justify-between gap-6 py-5 group">
                  <span className="font-display text-xl md:text-2xl text-paper group-hover:underline underline-offset-4">{other.title}</span>
                  {other.number && <span className="text-base text-paper/70 whitespace-nowrap">{t('newDrop.number', { number: other.number })}</span>}
                </LL>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

// Until a release is published: simply the newest pieces, and no claim that
// they form a collection.
function Newest() {
  const { t } = useLocale()
  const { products, merchandising } = useProducts()
  const pieces = newDropProducts(products, merchandising, NEWEST)
  useDocumentMeta(t('meta.newDropTitle'), t('meta.newDropDescription'))
  return (
    <>
      <header className="max-w-2xl">
        <h1 className="font-display text-5xl md:text-7xl text-paper">{t('home.newDrop')}</h1>
        <p className="mt-4 text-base md:text-lg text-paper/80 leading-relaxed">{t('newDrop.newestBody')}</p>
      </header>
      <div className="mt-10 md:mt-14">
        <ProductGrid products={pieces} priorityCount={4} />
      </div>
      <LL to="/shop?sort=newest" className="mt-12 inline-block py-2 text-base text-paper underline underline-offset-4 hover:text-paper/70">
        {t('newDrop.seeAll')}
      </LL>
      <Themes ids={[...new Set(pieces.flatMap(productThemes))].slice(0, 4)} />
    </>
  )
}

// The releases themselves are written in the admin panel (Content tab).
export default function NewDrop() {
  const { slug } = useParams<{ slug: string }>()
  const { merchandising, loading, error } = useProducts()
  const { path } = useLocale()
  const { drops } = merchandising
  const drop = slug ? drops.find((d) => d.slug === slug) : drops[0]

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-8 pb-20 md:pt-14 md:pb-28 min-h-[70vh]">
      {error ? (
        <ProductsLoadError />
      ) : loading ? (
        <ProductGridSkeleton count={8} />
      ) : drop ? (
        <Release key={drop.slug} drop={drop} others={drops.filter((d) => d !== drop)} />
      ) : slug ? (
        <Navigate to={path('/new-drop')} replace />
      ) : (
        <Newest />
      )}
    </div>
  )
}
