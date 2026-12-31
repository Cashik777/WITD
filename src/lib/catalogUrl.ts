import type { ProductFilters, SortOption } from '@/types/product'
import { FILTER_GROUPS, emptyFilters, type FilterGroup } from './filters'

// The address bar is the only place the catalog's state lives. That is what
// makes a filtered view shareable, reloadable, and there again on "back".
export interface CatalogState {
  filters: ProductFilters
  sort: SortOption
  page: number
}

const SORTS: SortOption[] = ['featured', 'newest', 'price-asc', 'price-desc', 'bestselling']

const PARAM: Record<FilterGroup, string> = {
  category: 'category',
  theme: 'meaning',
  color: 'color',
  size: 'size',
  weight: 'weight',
  price: 'price',
  collection: 'collection',
  availability: 'availability',
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

// Links from before this existed carry full names (?category=T-Shirts,
// ?collection=New%20Drop). Comparing slugs on both sides reads old and new
// alike. Something unknown is kept as it is: it matches nothing, and the page
// says so instead of quietly showing everything.
function resolve(raw: string, known: readonly string[]): string {
  return known.find((k) => slugify(k) === slugify(raw)) ?? raw
}

export function parseCatalogUrl(
  search: URLSearchParams,
  known: Partial<Record<FilterGroup, readonly string[]>>,
  pathCategory?: string
): CatalogState {
  const filters: ProductFilters = { ...emptyFilters }
  for (const group of FILTER_GROUPS) {
    const values = (search.get(PARAM[group]) ?? '').split(',').filter(Boolean)
    if (group === 'category' && pathCategory) values.unshift(pathCategory)
    filters[group] = [...new Set(values.map((v) => resolve(v, known[group] ?? [])))]
  }
  const sort = search.get('sort') as SortOption
  const page = Number(search.get('page'))
  return {
    filters,
    sort: SORTS.includes(sort) ? sort : 'featured',
    page: Number.isInteger(page) && page > 0 ? page : 1,
  }
}

// `basePath` is "/shop" or a theme page. On /shop a single category moves into
// the path (/shop/hoodies), which is the address search engines know.
export function buildCatalogUrl(state: CatalogState, basePath: string, current: URLSearchParams): string {
  // Anything that isn't ours (campaign tags) stays.
  const params = new URLSearchParams(current)
  for (const key of [...Object.values(PARAM), 'sort', 'page']) params.delete(key)

  let path = basePath
  for (const group of FILTER_GROUPS) {
    const values = state.filters[group]
    if (values.length === 0) continue
    if (group === 'category' && values.length === 1 && basePath === '/shop') {
      path = `/shop/${slugify(values[0])}`
      continue
    }
    const raw = group === 'size' || group === 'availability' || group === 'price'
    params.set(PARAM[group], values.map((v) => (raw ? v : slugify(v))).join(','))
  }
  if (state.sort !== 'featured') params.set('sort', state.sort)
  if (state.page > 1) params.set('page', String(state.page))
  const query = params.toString().replace(/%2C/g, ',')
  return query ? `${path}?${query}` : path
}
