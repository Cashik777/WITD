import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import type { Product } from '@/types/product'
import type { Category } from '@/types/category'
import { FALLBACK_MERCHANDISING, applyMerchandising, type Merchandising } from '@/lib/merchandising'
import { getLocaleFromPathname } from '@/lib/locale'
import { relatedProducts } from '@/lib/recommendations'

interface ProductsContextValue {
  products: Product[]
  categories: Category[]
  merchandising: Merchandising
  // Top-level category names, "All" first — the same shape the storefront
  // nav/filters used back when this was a static array, so most call sites
  // didn't need to change when categories became admin-managed.
  categoryNames: string[]
  loading: boolean
  error: boolean
  getProductBySlug: (slug: string) => Product | undefined
  getProductById: (id: string) => Product | undefined
  // Falls back to a direct server fetch when the slug isn't in the (already
  // visibility-filtered) `products` array — the one way an unlisted
  // early-access product's page still resolves for someone with the link.
  // Never added to `products`, so it stays invisible to the shop grid/search.
  fetchProductBySlugDirect: (slug: string) => Promise<Product | null>
  getRelatedProducts: (product: Product, limit?: number) => Product[]
  refresh: () => void
}

export const ProductsContext = createContext<ProductsContextValue | null>(null)

async function getJson(url: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

export function ProductsProvider({ children }: { children: ReactNode }) {
  const locale = getLocaleFromPathname(useLocation().pathname)
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [merchandising, setMerchandising] = useState<Merchandising>(FALLBACK_MERCHANDISING)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const shown = useRef(false)

  useEffect(() => {
    let cancelled = false
    // A change of language keeps the pieces on screen until the new texts come.
    setLoading((was) => was || !shown.current)
    setError(false)
    Promise.all([
      // This exact address is preloaded in index.html, and the server puts the
      // page's language into it (ssrHtml.ts): change all three together.
      getJson(`/api/products?view=storefront&lang=${locale}`),
      // The shop still works without its tabs or its preferred order, so
      // neither of these two may take the page down with it.
      getJson('/api/categories').catch(() => ({ categories: [] })),
      getJson('/api/merchandising').catch(() => ({ merchandising: FALLBACK_MERCHANDISING })),
    ])
      .then(([productsData, categoriesData, merchandisingData]) => {
        if (cancelled) return
        const settings: Merchandising = { ...FALLBACK_MERCHANDISING, ...merchandisingData.merchandising }
        shown.current = true
        setMerchandising(settings)
        setProducts(applyMerchandising(productsData.products ?? [], settings))
        setCategories(categoriesData.categories ?? [])
      })
      .catch(() => {
        // Pieces already on screen stay there, in the language they came in.
        if (!cancelled && !shown.current) setError(true)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [reloadKey, locale])

  const fetchProductBySlugDirect = useCallback(
    (slug: string): Promise<Product | null> =>
      fetch(`/api/products/by-slug/${encodeURIComponent(slug)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => (data?.product ? applyMerchandising([data.product], merchandising)[0] : null))
        .catch(() => null),
    [merchandising]
  )

  const value = useMemo<ProductsContextValue>(
    () => ({
      products,
      categories,
      merchandising,
      categoryNames: ['All', ...categories.filter((c) => !c.parentId).map((c) => c.name)],
      loading,
      error,
      getProductBySlug: (slug) => products.find((p) => p.slug === slug),
      getProductById: (id) => products.find((p) => p.id === id),
      fetchProductBySlugDirect,
      getRelatedProducts: (product, limit = 4) => relatedProducts(products, product, limit),
      refresh: () => setReloadKey((k) => k + 1),
    }),
    [products, categories, merchandising, loading, error, fetchProductBySlugDirect]
  )

  return <ProductsContext.Provider value={value}>{children}</ProductsContext.Provider>
}
