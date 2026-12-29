import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { Product } from '@/types/product'
import { ProductGrid, ProductGridSkeleton } from '@/components/ProductGrid'
import { useProducts } from '@/hooks/useProducts'
import { applyMerchandising } from '@/lib/merchandising'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

// Early-access landing page for a single "drop" (a collection of currently-
// unlisted products — see models/Product.ts and the newsletter welcome
// email, which links here). Deliberately not wired through useProducts(): that
// context's bulk fetch excludes unlisted products by design, so this page
// fetches its own collection directly, the same way ProductDetail falls back
// to fetchProductBySlugDirect for a single unlisted product.
export default function Drop() {
  const { collection } = useParams<{ collection: string }>()
  const { t } = useLocale()
  const { merchandising } = useProducts()
  const [products, setProducts] = useState<Product[] | null>(null)

  useEffect(() => {
    if (!collection) return
    let cancelled = false
    fetch(`/api/products/by-collection/${encodeURIComponent(collection)}`)
      .then((res) => (res.ok ? res.json() : { products: [] }))
      .then((data) => {
        if (!cancelled) setProducts(applyMerchandising(data.products ?? [], merchandising))
      })
      .catch(() => {
        if (!cancelled) setProducts([])
      })
    return () => {
      cancelled = true
    }
  }, [collection, merchandising])

  useDocumentMeta(collection ? `${collection} — WITD` : 'WITD')

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-2xl">
        <p className="text-xs tracking-widest uppercase text-mist">{t('drop.eyebrow')}</p>
        <h1 className="mt-2 font-display text-4xl md:text-5xl text-paper">{collection}</h1>
        <p className="mt-3 text-sm text-paper/70">{t('drop.subtitle')}</p>
      </div>

      <div className="mt-10">
        {products === null ? (
          <ProductGridSkeleton count={4} />
        ) : products.length === 0 ? (
          <p className="text-sm text-paper/70">{t('drop.empty')}</p>
        ) : (
          <ProductGrid products={products} />
        )}
      </div>
    </div>
  )
}
