import type { Product, ProductFilters, SortOption } from '@/types/product'
import { COLOR_FAMILIES, colorFamilies, type ColorFamily } from './colorFamilies'
import { THEMES, productThemes } from './themes'
import { WEIGHT_CLASSES, weightClass } from './collections'
import { sizesAvailableForColor } from './variantAvailability'

export type FilterGroup = keyof ProductFilters
export const FILTER_GROUPS: FilterGroup[] = [
  'category',
  'theme',
  'color',
  'size',
  'weight',
  'price',
  'collection',
  'availability',
]

const SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']
const COLLECTIONS = ['New Drop', 'Bestsellers', 'Limited', 'Essentials', 'Signature', 'Heavyweight', 'Embroidered']
const AVAILABILITY = ['in_stock', 'low_stock']

// CAD, lower bound included, upper bound not.
export const PRICE_BANDS: Record<string, [number, number]> = {
  '0-50': [0, 50],
  '50-100': [50, 100],
  '100-150': [100, 150],
  '150-up': [150, Infinity],
}

export const emptyFilters: ProductFilters = {
  category: [],
  theme: [],
  color: [],
  size: [],
  weight: [],
  price: [],
  collection: [],
  availability: [],
}

// A product can belong to more than its static `collection` field once
// "smart" collections (New Drop, Bestsellers, Limited) are taken into
// account. Those are derived from flags rather than being their own field.
export function productCollections(p: Product): string[] {
  const list = [p.collection, ...(p.collections ?? [])]
  if (p.new) list.push('New Drop')
  if (p.bestseller) list.push('Bestsellers')
  if (p.availability === 'low_stock') list.push('Limited')
  return list
}

// Black + M must mean "a black one that exists in M", not "comes in black,
// and some other color comes in M", so color and size are checked together.
function hasVariant(p: Product, families: string[], sizes: string[]): boolean {
  if (families.length === 0 && sizes.length === 0) return true
  const colors: (string | null)[] = p.colors.length > 0 ? p.colors : [null]
  return colors.some((color) => {
    if (families.length > 0 && !(color && colorFamilies(color).some((f) => families.includes(f)))) return false
    return sizes.length === 0 || sizesAvailableForColor(p, color).some((s) => sizes.includes(s))
  })
}

function matches(p: Product, f: ProductFilters): boolean {
  if (f.category.length && !f.category.includes(p.category)) return false
  if (f.theme.length && !productThemes(p).some((id) => f.theme.includes(id))) return false
  if (f.price.length) {
    const inBand = f.price.some((band) => {
      const range = PRICE_BANDS[band]
      return range && p.price >= range[0] && p.price < range[1]
    })
    if (!inBand) return false
  }
  if (f.weight.length && !f.weight.includes(weightClass(p) ?? '')) return false
  if (f.collection.length && !productCollections(p).some((c) => f.collection.includes(c))) return false
  if (f.availability.length && !f.availability.includes(p.availability)) return false
  return hasVariant(p, f.color, f.size)
}

export function applyFilters(products: Product[], filters: ProductFilters): Product[] {
  return products.filter((p) => matches(p, filters))
}

function allOptions(products: Product[], group: FilterGroup): readonly string[] {
  switch (group) {
    case 'category':
      return [...new Set(products.map((p) => p.category))]
    case 'theme':
      return THEMES
    case 'color':
      return COLOR_FAMILIES
    case 'size': {
      const extra = products.flatMap((p) => p.availableSizes).filter((s) => !SIZES.includes(s))
      return [...SIZES, ...new Set(extra)]
    }
    case 'weight':
      return WEIGHT_CLASSES
    case 'price':
      return Object.keys(PRICE_BANDS)
    case 'collection':
      return COLLECTIONS
    case 'availability':
      return AVAILABILITY
  }
}

export interface FilterOption {
  value: string
  // How many pieces choosing it would show, given every OTHER active group:
  // picking "M" must not make every other size read 0.
  count: number
}

// Only options that exist somewhere in this catalog are offered at all, so
// there is never a color or theme that leads nowhere from the start.
export function filterOptions(products: Product[], filters: ProductFilters, group: FilterGroup): FilterOption[] {
  const none = { ...emptyFilters }
  return allOptions(products, group)
    .filter((value) => products.some((p) => matches(p, { ...none, [group]: [value] })))
    .map((value) => ({
      value,
      count: products.filter((p) => matches(p, { ...filters, [group]: [value] })).length,
    }))
}

export function categoryOptions(products: Product[]): string[] {
  return [...new Set(products.map((p) => p.category))].sort()
}

// `products` already arrives in the store's own order (see
// lib/merchandising.ts), so "featured" keeps it as is.
export function applySort(products: Product[], sort: SortOption, bestsellers: string[] = []): Product[] {
  const sorted = [...products]
  switch (sort) {
    case 'newest':
      return sorted.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    case 'price-asc':
      return sorted.sort((a, b) => a.price - b.price)
    case 'price-desc':
      return sorted.sort((a, b) => b.price - a.price)
    case 'bestselling': {
      const rank = (p: Product) => {
        const i = bestsellers.indexOf(p.slug)
        return i === -1 ? Infinity : i
      }
      return sorted.sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) - rank(b)))
    }
    default:
      return sorted
  }
}

// The color a card should open on when the shopper filtered by color.
export function colorForFamilies(product: Product, families: string[]): string | undefined {
  if (families.length === 0) return undefined
  return product.colors.find((c) => colorFamilies(c).some((f: ColorFamily) => families.includes(f)))
}
