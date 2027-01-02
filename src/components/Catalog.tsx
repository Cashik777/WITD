import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Product, SortOption } from '@/types/product'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from './ProductGrid'
import { FilterPanel } from './FilterPanel'
import { FilterDrawer } from './FilterDrawer'
import { Pagination } from './Pagination'
import { CategoryTabs } from './CategoryTabs'
import { QuizStrip } from './QuizStrip'
import { ChevronDown, CloseIcon } from './icons'
import { LL } from './LL'
import { useProducts } from '@/hooks/useProducts'
import { useLocale } from '@/hooks/useLocale'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useDropdown } from '@/hooks/useDropdown'
import { useSortLabels } from '@/hooks/useSortLabels'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { FILTER_GROUPS, applyFilters, applySort, colorForFamilies, emptyFilters, type FilterGroup } from '@/lib/filters'
import { buildCatalogUrl, parseCatalogUrl, type CatalogState } from '@/lib/catalogUrl'
import { COLOR_FAMILIES } from '@/lib/colorFamilies'
import { THEMES } from '@/lib/themes'
import { trackEvent } from '@/lib/track'

// 7 rows of 4 on a desktop; anything longer is split into pages.
const PAGE_SIZE = 28

interface CatalogProps {
  // What there is to browse here, already in the order "Featured" should show.
  products: Product[]
  basePath: string
  pathCategory?: string
  // Groups this page has already decided (a theme page fixes the theme).
  lockedGroups?: FilterGroup[]
  listName: string
}

// The browsing half of a page: tabs, filters, sorting, grid. Shared by /shop
// and every /meaning/<theme> page, so "Freedom + Hoodies + Black + M" works
// the same wherever someone starts from.
export function Catalog({ products, basePath, pathCategory, lockedGroups = [], listName }: CatalogProps) {
  const { t, path } = useLocale()
  const { categoryNames, loading, error, merchandising } = useProducts()
  const sortLabels = useSortLabels()
  const { optionLabel } = useFilterLabels()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const sortMenu = useDropdown<HTMLDivElement>(location.key)
  const gridRef = useRef<HTMLDivElement>(null)

  const search = useMemo(() => new URLSearchParams(location.search), [location.search])
  const state = useMemo(
    () =>
      parseCatalogUrl(
        search,
        {
          category: [...new Set([...categoryNames.slice(1), ...products.map((p) => p.category)])],
          collection: [
            ...['New Drop', 'Bestsellers', 'Limited', 'Essentials', 'Signature', 'Heavyweight', 'Embroidered'],
            ...products.map((p) => p.collection),
          ],
          theme: THEMES,
          color: COLOR_FAMILIES,
        },
        pathCategory
      ),
    [search, categoryNames, products, pathCategory]
  )
  const { filters, sort } = state

  const result = useMemo(
    () => applySort(applyFilters(products, filters), sort, merchandising.bestsellers),
    [products, filters, sort, merchandising.bestsellers]
  )
  const totalPages = Math.max(1, Math.ceil(result.length / PAGE_SIZE))
  const page = Math.min(state.page, totalPages)

  // Refining replaces the current history entry: "back" leaves the shop in
  // one step instead of undoing checkboxes one at a time.
  const go = (next: Partial<CatalogState>, replace = true) => {
    const url = buildCatalogUrl({ ...state, page: 1, ...next }, basePath, search)
    navigate(path(url), { replace, state: { keepScroll: true } })
  }
  const toggleFilter = (group: FilterGroup, value: string) => {
    const current = filters[group]
    const on = current.includes(value)
    go({ filters: { ...filters, [group]: on ? current.filter((v) => v !== value) : [...current, value] } })
    if (!on) trackEvent('filter_usage', group)
  }
  const setSort = (next: SortOption) => go({ sort: next })
  const setPage = (next: number) => {
    go({ page: next }, false)
    gridRef.current?.scrollIntoView({ block: 'start' })
    gridRef.current?.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (!loading && !error) trackEvent('view_item_list', listName)
  }, [loading, error, listName])

  const groups = FILTER_GROUPS.filter((g) => !lockedGroups.includes(g))
  const tabs = categoryNames.filter((cat) => cat === 'All' || products.some((p) => p.category === cat))
  // A category picked in the tabs is already shown there, so it is not
  // repeated as a removable filter, and clearing the filters leaves it alone.
  // The tabs come with the products; until then the filter would flash and make the page jump.
  const inTabs = filters.category.length === 1 && (loading || (tabs.length > 2 && tabs.includes(filters.category[0])))
  const chips = groups
    .filter((group) => group !== 'category' || !inTabs)
    .flatMap((group) => filters[group].map((value) => ({ group, value })))
  const clearAll = () => go({ filters: emptyFilters })
  const clearFilters = () => go({ filters: { ...emptyFilters, category: inTabs ? filters.category : [] } })
  const beside = useMediaQuery('(min-width: 1024px)')

  // The pieces follow a moment after the tap that changed them: the tick, the
  // count and the chips show first, however many cards there are to draw.
  const plain = basePath === '/shop' && page === 1 && chips.length === 0
  const wanted = useMemo(
    () => ({ shown: result.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), colors: filters.color, plain }),
    [result, page, filters.color, plain]
  )
  const settled = useDeferredValue(wanted)
  const cards = settled.shown.length > 0 ? settled : wanted
  const grid = useMemo(
    () => (
      <ProductGrid
        products={cards.shown}
        priorityCount={4}
        colorFor={(product) => colorForFamilies(product, cards.colors)}
        onSelect={() => trackEvent('select_item', listName)}
        insert={cards.plain ? <QuizStrip /> : undefined}
      />
    ),
    [cards, listName]
  )

  if (error) return <ProductsLoadError />

  return (
    <div>
      <div className="min-h-[52px] md:min-h-[46px]">
        {!loading && tabs.length > 2 && (
          <CategoryTabs
            categories={tabs.map((cat) => ({
              key: cat,
              label: cat === 'All' ? t('shop.all') : optionLabel('category', cat),
              active: cat === 'All' ? filters.category.length === 0 : filters.category.includes(cat),
            }))}
            onSelect={(cat) => go({ filters: { ...filters, category: cat === 'All' ? [] : [cat] } })}
          />
        )}
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 border-y border-line min-h-[52px]">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="lg:hidden h-11 text-xs tracking-widest uppercase text-paper"
        >
          {t('filters.filterAndSort')}
          {chips.length > 0 && ` (${chips.length})`}
        </button>
        <p className="text-xs text-mist" aria-live="polite">
          {!loading && t(result.length === 1 ? 'shop.pieceCount' : 'shop.pieceCount_plural', { count: result.length })}
        </p>

        <div ref={sortMenu.ref} className="relative hidden lg:block">
          <button
            type="button"
            onClick={() => sortMenu.setOpen((o) => !o)}
            aria-expanded={sortMenu.open}
            className="h-11 flex items-center gap-1.5 text-xs tracking-widest uppercase text-paper"
          >
            {t('shop.sortBy', { label: sortLabels[sort] ?? sortLabels.featured })}
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
          {sortMenu.open && (
            <div className="absolute right-0 mt-1 w-60 bg-black border border-line z-20">
              {(Object.keys(sortLabels) as SortOption[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={sort === opt}
                  onClick={() => {
                    setSort(opt)
                    sortMenu.setOpen(false)
                  }}
                  className={`block w-full text-left px-4 py-3 text-sm hover:bg-white/5 ${
                    sort === opt ? 'text-paper' : 'text-paper/70'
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
          {chips.map(({ group, value }) => (
            <button
              key={`${group}:${value}`}
              type="button"
              onClick={() => toggleFilter(group, value)}
              aria-label={t('filters.removeFilter', { name: optionLabel(group, value) })}
              className="flex items-center gap-2 h-9 px-3 border border-line text-xs text-paper/90 hover:border-mist"
            >
              {optionLabel(group, value)}
              <CloseIcon className="w-3 h-3" />
            </button>
          ))}
          <button type="button" onClick={clearFilters} className="h-9 px-2 text-xs text-mist hover:text-paper underline underline-offset-4">
            {t('filters.clearAll')}
          </button>
        </div>
      )}

      <div
        ref={gridRef}
        tabIndex={-1}
        className="mt-8 lg:mt-10 grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[220px_minmax(0,1fr)] gap-12 scroll-mt-32 outline-none"
      >
        <aside className="hidden lg:block" aria-label={t('filters.filter')}>
          {!loading && beside && <FilterPanel products={products} filters={filters} groups={groups} toggleFilter={toggleFilter} />}
        </aside>

        <div>
          {loading ? (
            <ProductGridSkeleton count={12} />
          ) : result.length === 0 ? (
            <div className="py-20 text-center">
              <p className="font-display text-xl text-paper">{t('shop.noMatches')}</p>
              <p className="mt-2 text-sm text-paper/70">{t('shop.noMatchesHint')}</p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-6 px-7 py-3.5 border border-paper/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
              >
                {t('filters.clearAll')}
              </button>
              {basePath !== '/shop' && (
                <p className="mt-5">
                  <LL to="/shop" className="text-sm text-paper underline underline-offset-4">
                    {t('shop.seeAll')}
                  </LL>
                </p>
              )}
            </div>
          ) : (
            <>
              <h2 className="sr-only">{t('footer.allProducts')}</h2>
              {grid}
              <Pagination page={page} totalPages={totalPages} onChange={setPage} />
            </>
          )}
        </div>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        products={products}
        filters={filters}
        groups={groups}
        toggleFilter={toggleFilter}
        clearFilters={clearAll}
        sort={sort}
        setSort={setSort}
        resultCount={result.length}
      />
    </div>
  )
}
