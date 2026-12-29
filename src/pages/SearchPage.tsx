import { useSearchParams } from 'react-router-dom'
import { useProducts } from '@/hooks/useProducts'
import { searchProducts } from '@/lib/search'
import { SearchBar } from '@/components/SearchBar'
import { useEffect } from 'react'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { trackEvent } from '@/lib/track'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

export default function SearchPage() {
  const { products, loading, error } = useProducts()
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const { t, locale } = useLocale()
  const results = searchProducts(products, query, locale)
  useDocumentMeta(query ? t('meta.searchTitleWithQuery', { query }) : t('meta.searchTitle'))

  const found = results.length > 0
  useEffect(() => {
    // Whether a search found anything. What was typed is never sent.
    if (query && !loading) trackEvent('search', found ? 'found' : 'nothing')
  }, [query, loading, found])

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-12 md:py-16">
      <h1 className="sr-only">{t('nav.search')}</h1>
      <div className="max-w-xl">
        <SearchBar initialQuery={query} autoFocus />
      </div>

      <div className="mt-12">
        {!query ? (
          <p className="text-sm text-mist">{t('search.hint')}</p>
        ) : error ? (
          <ProductsLoadError />
        ) : loading ? (
          <ProductGridSkeleton count={8} />
        ) : results.length === 0 ? (
          <div className="py-16">
            <p className="text-paper text-lg font-display">{t('search.noResults', { query })}</p>
            <p className="mt-2 text-sm text-mist">{t('search.tryDifferent')}</p>
          </div>
        ) : (
          <>
            <p className="text-sm text-mist mb-8" role="status">
              {t(results.length === 1 ? 'search.resultCount' : 'search.resultCount_plural', {
                count: results.length,
                query,
              })}
            </p>
            <ProductGrid products={results} priorityCount={4} />
          </>
        )}
      </div>
    </div>
  )
}
