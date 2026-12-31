import { useParams, Navigate, useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import type { Product } from '@/types/product'
import { track, trackEvent } from '@/lib/track'
import { adEvent } from '@/lib/adEvents'
import { LL } from '@/components/LL'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { ProductGallery } from '@/components/ProductGallery'
import { ProductDetailSkeleton } from '@/components/ProductDetailSkeleton'
import { ProductInfo, ProductStory } from '@/components/ProductInfo'
import { ProductGrid } from '@/components/ProductGrid'
import { Reviews } from '@/components/Reviews'
import { StickyMobileBuyBar } from '@/components/StickyMobileBuyBar'
import { SizeGuideModal } from '@/components/SizeGuideModal'
import { useRecentlyViewed } from '@/hooks/useRecentlyViewed'
import { useProductPurchase } from '@/hooks/useProductPurchase'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { localizedProductText } from '@/lib/productText'
import { useCategoryLabel, useFilterLabels } from '@/hooks/useFilterLabels'
import { colorSwatch } from '@/lib/colorSwatch'
import { artworkPhoto, galleryPhotos } from '@/lib/productPhotos'
import { artworkFiles } from '@/lib/artwork'
import { slugify } from '@/lib/catalogUrl'
import { garmentSpec } from '@/lib/garmentSpecs'
import { productTitleKey } from '@/lib/seoTitle'
import { ProductsLoadError } from '@/components/ProductGrid'

// ProductGrid is a 4-column grid at desktop width (2 on mobile, 3 on
// tablet) — a count like 5 or 9 renders one full row plus a single
// lonely item dangling under it, which reads as broken rather than just
// "a shorter list." Recently Viewed in particular can be any length up to
// 7 depending on browsing history, so it's the one actually at risk of
// landing on an awkward remainder; trimming down to the last full row of 4
// only kicks in once there's more than one row to begin with — a single
// partial row (1-4 items) is completely normal and isn't touched.
const ROW_SIZE = 4
function trimToFullRows<T>(items: T[]): T[] {
  return items.length > ROW_SIZE ? items.slice(0, Math.floor(items.length / ROW_SIZE) * ROW_SIZE) : items
}

export default function ProductDetail() {
  const { getProductBySlug, getRelatedProducts, loading, error, fetchProductBySlugDirect } = useProducts()
  const { slug } = useParams<{ slug: string }>()
  const listedProduct = slug ? getProductBySlug(slug) : undefined
  // An unlisted (early-access) product never shows up in the general
  // `products` list, so once that's finished loading and still doesn't have
  // it, fall back to fetching this one slug directly — the only way its
  // page resolves for someone who has the link. Never merged into the
  // shared products array, so it stays out of the shop grid/search.
  const [searchParams] = useSearchParams()
  const { colorLabel } = useFilterLabels()
  const [directProduct, setDirectProduct] = useState<Product | null | undefined>(undefined)
  useEffect(() => {
    if (listedProduct || loading || !slug) return
    let cancelled = false
    fetchProductBySlugDirect(slug).then((p) => {
      if (!cancelled) setDirectProduct(p)
    })
    return () => {
      cancelled = true
    }
  }, [listedProduct, loading, slug, fetchProductBySlugDirect])
  const product = listedProduct ?? directProduct ?? undefined
  const stillResolving = !listedProduct && !loading && directProduct === undefined
  const recentlyViewedRaw = useRecentlyViewed(product?.id)
  const purchase = useProductPurchase(product, searchParams.get('color'))
  const [guideOpen, setGuideOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { t, path, locale } = useLocale()
  const categoryLabel = useCategoryLabel()
  const localized = product ? localizedProductText(product, locale) : undefined
  const gsm = product && garmentSpec(product)?.gsm
  useDocumentMeta(
    product && localized ? t(`meta.product.${productTitleKey(product, gsm)}`, { name: localized.name, gsm }) : 'WITD',
    localized?.description
  )

  useEffect(() => {
    if (!product) return
    track('product_view', product.id)
    adEvent('view_item', [{ id: product.id, quantity: 1, price: product.price }])
    // Only re-fire when the viewed product actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  // location.key is 'default' only for the very first history entry this
  // tab has — i.e. there's nothing in OUR history to go back to (a direct
  // link, a new tab, a page refresh). Anywhere else, the person navigated
  // here from somewhere in the app, so take them back to exactly that
  // rather than always landing on the shop/category page.
  const openGuide = () => {
    setGuideOpen(true)
    trackEvent('size_guide_open')
  }

  const goBack = () => {
    if (location.key === 'default') {
      navigate(path('/shop'))
    } else {
      navigate(-1)
    }
  }

  if (!product) {
    // Not being able to ask is different from the answer being "no such
    // product": only the second one is a 404.
    if (error) return <ProductsLoadError />
    return loading || stillResolving ? <ProductDetailSkeleton /> : <Navigate to={path('/404')} replace />
  }

  const { name: productName } = localizedProductText(product, locale)
  const related = trimToFullRows(getRelatedProducts(product))
  // Recently Viewed shouldn't repeat whatever You May Also Like is already
  // showing right above it on the same page — seeing the same tee twice in
  // two different "here's something for you" lists reads as a bug, not two
  // genuinely different recommendations.
  const relatedIds = new Set(related.map((p) => p.id))
  const recentlyViewed = trimToFullRows(recentlyViewedRaw.filter((p) => !relatedIds.has(p.id)))

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-5 md:pt-6 pb-8 md:pb-12">
      <nav aria-label={t('product.breadcrumb')} className="text-xs text-mist mb-3 md:mb-4 flex items-center min-w-0 [&_a]:py-2 [&_a]:shrink-0 [&_a]:whitespace-nowrap">
        <button
          onClick={goBack}
          aria-label={t('product.goBack')}
          className="mr-1 p-3 -ml-3 hover:text-paper transition-colors"
        >
          <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4">
            <path d="M15 18l-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <LL to="/shop" className="hover:text-paper">
          {t('nav.shop')}
        </LL>
        <span className="mx-2">/</span>
        <LL to={`/shop/${slugify(product.category)}`} className="hover:text-paper">
          {categoryLabel(product.category)}
        </LL>
        <span className="mx-2">/</span>
        <span className="text-paper/70 truncate" aria-current="page">{productName}</span>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10 lg:gap-16">
        <ProductGallery
          art={product}
          photos={galleryPhotos(product, purchase.color)}
          otherColors={product.colors.filter((c) => c !== purchase.color).map((c) => galleryPhotos(product, c))}
          artwork={artworkPhoto(product, purchase.color)?.base}
          prints={artworkFiles(product)}
          ground={purchase.color ? [colorSwatch[purchase.color]].flat()[0] : undefined}
          name={productName}
          colorName={purchase.color ? colorLabel(purchase.color) : ''}
        />
        <ProductInfo product={product} purchase={purchase} onOpenGuide={openGuide} />
      </div>

      <ProductStory product={product} color={purchase.color} />

      <SizeGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} product={product} selected={purchase.size} />

      <StickyMobileBuyBar product={product} purchase={purchase} />

      {related.length > 0 && (
        <section className="mt-16 md:mt-28">
          <h2 className="font-display text-2xl md:text-3xl text-paper mb-10">{t('product.youMayAlsoLike')}</h2>
          <ProductGrid products={related} />
        </section>
      )}

      <Reviews productId={product.id} />

      {recentlyViewed.length > 0 && (
        <section className="mt-20">
          <h2 className="font-display text-xl md:text-2xl text-paper mb-8">{t('product.recentlyViewed')}</h2>
          <ProductGrid products={recentlyViewed} />
        </section>
      )}
    </div>
  )
}
