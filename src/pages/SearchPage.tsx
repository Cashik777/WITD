import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LL } from '@/components/LL'
import { useProducts } from '@/hooks/useProducts'
import { searchProducts } from '@/lib/search'
import { slugify } from '@/lib/catalogUrl'
import { THEMES, productsForTheme, type ThemeId } from '@/lib/themes'
import { SearchBar } from '@/components/SearchBar'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { trackEvent } from '@/lib/track'
import { useLocale } from '@/hooks/useLocale'
import { useCategoryLabel } from '@/hooks/useFilterLabels'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

const CHIP = 'inline-flex items-center h-11 px-4 border border-mist/50 text-sm text-paper hover:border-paper transition-colors'

// Somewhere to go before anything is typed, and after a search finds nothing.
function Suggestions() {
  const { t } = useLocale()
  const { products, categoryNames } = useProducts()
  const categoryLabel = useCategoryLabel()
  const categories = categoryNames.slice(1).filter((c) => products.some((p) => p.category === c))
  const themes = THEMES.filter((id) => productsForTheme(products, id).length > 0)
  return (
    <div className="space-y-10">
      <nav aria-label={t('home.shopByCategory')}>
        <h2 className="mb-3 text-base text-paper/75">{t('home.shopByCategory')}</h2>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <LL key={c} to={`/shop/${slugify(c)}`} className={CHIP}>
              {categoryLabel(c)}
            </LL>
          ))}
        </div>
      </nav>
      <nav aria-label={t('nav.shopByMeaning')}>
        <h2 className="mb-3 text-base text-paper/75">{t('nav.shopByMeaning')}</h2>
        <div className="flex flex-wrap gap-2">
          {themes.map((id) => (
            <LL key={id} to={`/meaning/${id}`} className={CHIP}>
              {t(`themes.${id}.name`)}
            </LL>
          ))}
        </div>
      </nav>
      <section>
        <h2 className="mb-6 font-display text-2xl text-paper">{t('search.suggested')}</h2>
        <ProductGrid products={products.filter((p) => p.availability !== 'sold_out').slice(0, 4)} />
      </section>
    </div>
  )
}

export default function SearchPage() {
  const { products, loading, error } = useProducts()
  const [searchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim()
  const { t, locale } = useLocale()
  const results = useMemo(() => {
    const names = Object.fromEntries(THEMES.map((id) => [id, t(`themes.${id}.name`)])) as Record<ThemeId, string>
    return searchProducts(products, query, locale, names)
  }, [products, query, locale, t])
  useDocumentMeta(query ? t('meta.searchTitleWithQuery', { query }) : t('meta.searchTitle'))

  const found = results.length > 0
  useEffect(() => {
    if (!query || loading) return
    // Counted once the typing has stopped, and only whether a search found
    // anything. What was typed is never sent.
    const id = window.setTimeout(() => trackEvent('search', found ? 'found' : 'nothing'), 1500)
    return () => window.clearTimeout(id)
  }, [query, loading, found])

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-10 md:py-16 min-h-[70vh]">
      <h1 className="sr-only">{t('nav.search')}</h1>
      <div className="max-w-xl">
        <SearchBar query={query} autoFocus />
      </div>

      {/* Always present, so a screen reader hears it change. */}
      <p role="status" className="mt-8 min-h-6 text-base text-paper/75">
        {query && !loading && !error
          ? found
            ? t(results.length === 1 ? 'search.resultCount' : 'search.resultCount_plural', { count: results.length, query })
            : `${t('search.noResults', { query })} ${t('search.tryDifferent')}`
          : ''}
      </p>

      <div className={query ? 'mt-6' : ''}>
        {error ? (
          <ProductsLoadError />
        ) : loading ? (
          <ProductGridSkeleton count={8} />
        ) : found ? (
          <>
            <h2 className="sr-only">{t('nav.shop')}</h2>
            <ProductGrid products={results} priorityCount={4} onSelect={() => trackEvent('select_item', 'search')} />
          </>
        ) : (
          <Suggestions />
        )}
      </div>
    </div>
  )
}
