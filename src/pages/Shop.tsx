import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useProducts } from '@/hooks/useProducts'
import { useFilteredProducts } from '@/hooks/useFilteredProducts'
import { ProductGrid } from '@/components/ProductGrid'
import { FilterPanel } from '@/components/FilterPanel'
import { FilterDrawer } from '@/components/FilterDrawer'
import { Pagination } from '@/components/Pagination'
import { activeFilterChips } from '@/lib/filters'
import { ChevronDown, CloseIcon } from '@/components/icons'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import type { SortOption } from '@/types/product'
import { useLocale } from '@/hooks/useLocale'
import { useSortLabels } from '@/hooks/useSortLabels'
import { useCategoryLabel, useFilterLabels } from '@/hooks/useFilterLabels'
import { CategoryTabs } from '@/components/CategoryTabs'

// 7 rows x 4 columns at desktop width — any view (All or a single category)
// beyond that splits into pages instead of growing the grid indefinitely.
const PAGE_SIZE = 28

// Every nav entry point into this page (header "Shop"/"New Drop", footer
// "Bestsellers", category tabs, etc.) renders the same /shop route without
// unmounting it, so local filter state (seeded once from the URL) used to
// go stale when navigating between them client-side — e.g. landing on
// ?collection=Bestsellers then clicking "Shop" kept the Bestsellers filter
// applied instead of clearing it. Remounting on every path/query change
// forces filter state to re-seed fresh from the new URL each time.
export default function Shop() {
  const location = useLocation()
  return <ShopView key={location.pathname + location.search} />
}

function ShopView() {
  const { t, path } = useLocale()
  const navigate = useNavigate()
  useDocumentMeta(t('meta.shopTitle'), t('meta.shopDescription'))
  const sortLabels = useSortLabels()
  const categoryLabel = useCategoryLabel()
  const { collectionLabels, availabilityLabels, colorLabel } = useFilterLabels()
  const { products, categoryNames } = useProducts()
  const [searchParams] = useSearchParams()
  const { category: categoryParam } = useParams<{ category?: string }>()
  // "/shop/t-shirts" -> "T-Shirts", matched against the loaded category list.
  const slugToCategory = (slug?: string) => {
    if (!slug) return undefined
    const normalized = slug.replace(/-/g, ' ').toLowerCase()
    return categoryNames.find((c) => c.toLowerCase() === normalized)
  }
  const initialCategory = slugToCategory(categoryParam) ?? searchParams.get('category') ?? undefined
  const initialCollection = searchParams.get('collection') ?? undefined

  const { filters, toggleFilter, clearFilters, sort, setSort, result } = useFilteredProducts(
    products,
    initialCategory
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)

  // Apply an incoming ?collection= param (e.g. from footer/hero links) once on mount.
  useEffect(() => {
    if (initialCollection) toggleFilter('collection', initialCollection)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [page, setPage] = useState(1)
  // Any change to which products match (filters, sort, category) invalidates
  // whatever page we were on — staying on "page 3" after narrowing down to
  // 5 results would just show an empty grid.
  useEffect(() => {
    setPage(1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters, sort])
  const totalPages = Math.max(1, Math.ceil(result.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pagedResult = result.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const gridRef = useRef<HTMLDivElement>(null)
  const isFirstPageRender = useRef(true)
  useEffect(() => {
    if (isFirstPageRender.current) {
      isFirstPageRender.current = false
      return
    }
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [currentPage])

  const chips = activeFilterChips(filters)
  // Only list categories that actually have stock in the top nav — an empty
  // "Hoodies" tab that always shows zero results is a dead end, not a filter.
  const availableCategories = categoryNames.filter(
    (cat) => cat === 'All' || products.some((p) => p.category === cat)
  )

  const removeChip = (key: string) => {
    const [group, value] = key.split(':') as [keyof typeof filters, string]
    toggleFilter(group, value)
  }

  const chipLabel = (key: string, value: string) => {
    const [group] = key.split(':') as [keyof typeof filters]
    switch (group) {
      case 'category':
        return categoryLabel(value)
      case 'color':
        return colorLabel(value)
      case 'collection':
        return collectionLabels[value] ?? value
      case 'availability':
        return availabilityLabels[value] ?? value
      default:
        return value
    }
  }

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-12 md:py-16">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl md:text-5xl text-paper">{t('shop.title')}</h1>
        <p className="mt-3 text-sm text-paper/70">{t('shop.subtitle')}</p>
      </div>

      <div className="mt-10">
        <CategoryTabs
          categories={availableCategories.map((cat) => ({
            key: cat,
            label: cat === 'All' ? t('shop.all') : categoryLabel(cat),
            active: cat === 'All' ? filters.category.length === 0 : filters.category.includes(cat),
          }))}
          onSelect={(cat) => {
            clearFilters()
            if (cat !== 'All') toggleFilter('category', cat)
            // Reflect the choice in the URL so a reload (or a shared/bookmarked
            // link) lands back on the same category instead of resetting to All.
            navigate(path(cat === 'All' ? '/shop' : `/shop?category=${encodeURIComponent(cat)}`), { replace: true })
          }}
        />
      </div>

      <div className="mt-6 flex items-center justify-between border-y border-line py-3">
        <button
          onClick={() => setDrawerOpen(true)}
          className="md:hidden sticky top-[100px] z-20 bg-black px-4 py-2.5 -ml-4 text-xs tracking-widest uppercase text-paper border border-line"
        >
          {t('filters.filterAndSort')}
        </button>
        <span className="hidden md:block text-xs text-mist">
          {t(result.length === 1 ? 'shop.pieceCount' : 'shop.pieceCount_plural', { count: result.length })}
        </span>

        <div className="relative">
          <button
            onClick={() => setSortOpen((o) => !o)}
            className="flex items-center gap-1.5 text-xs tracking-widest uppercase text-paper"
          >
            {t('shop.sortBy', { label: sortLabels[sort] })}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {sortOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-black border border-line z-20">
              {(Object.keys(sortLabels) as SortOption[]).map((opt) => (
                <button
                  key={opt}
                  onClick={() => {
                    setSort(opt)
                    setSortOpen(false)
                  }}
                  className={`block w-full text-left px-4 py-2.5 text-xs uppercase tracking-wide hover:bg-white/5 ${
                    sort === opt ? 'text-paper' : 'text-paper/60'
                  }`}
                >
                  {sortLabels[opt]}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button
              key={chip.key}
              onClick={() => removeChip(chip.key)}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-line text-xs text-paper/80 hover:border-mist"
            >
              {chipLabel(chip.key, chip.label)}
              <CloseIcon className="w-3 h-3" />
            </button>
          ))}
          <button onClick={clearFilters} className="text-xs text-mist hover:text-paper underline underline-offset-4">
            {t('filters.clearAll')}
          </button>
        </div>
      )}

      <div ref={gridRef} className="mt-10 grid md:grid-cols-[220px_1fr] gap-12 scroll-mt-24">
        <aside className="hidden md:block">
          <FilterPanel products={products} filters={filters} toggleFilter={toggleFilter} clearFilters={clearFilters} />
        </aside>

        <div>
          <ProductGrid products={pagedResult} />
          <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
        </div>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        products={products}
        filters={filters}
        toggleFilter={toggleFilter}
        clearFilters={clearFilters}
        sort={sort}
        setSort={setSort}
        resultCount={result.length}
      />
    </div>
  )
}
