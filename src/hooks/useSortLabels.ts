import type { SortOption } from '@/types/product'
import { useLocale } from './useLocale'
import { useProducts } from './useProducts'

// "Bestselling" is only offered once the store has named its bestsellers
// (admin panel, Homepage tab), which it does from real orders.
export function useSortLabels(): Partial<Record<SortOption, string>> {
  const { t } = useLocale()
  const { merchandising } = useProducts()
  return {
    featured: t('sort.featured'),
    newest: t('sort.newest'),
    ...(merchandising.bestsellers.length > 0 ? { bestselling: t('sort.bestselling') } : {}),
    'price-asc': t('sort.priceAsc'),
    'price-desc': t('sort.priceDesc'),
  }
}
