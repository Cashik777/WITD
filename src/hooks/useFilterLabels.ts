import { useLocale } from './useLocale'
import { translateColor } from '@/lib/colorLabels'
import { PRICE_BANDS, type FilterGroup } from '@/lib/filters'
import { formatPrice } from '@/lib/format'

const CATEGORY_KEYS: Record<string, string> = {
  'T-Shirts': 'filters.categoryTShirts',
  Hoodies: 'filters.categoryHoodies',
  Sweatpants: 'filters.categorySweatpants',
  Accessories: 'filters.categoryAccessories',
}
const COLLECTION_KEYS: Record<string, string> = {
  'New Drop': 'filters.collectionNewDrop',
  Bestsellers: 'filters.collectionBestsellers',
  Limited: 'filters.collectionLimited',
  Essentials: 'filters.collectionEssentials',
  Signature: 'filters.collectionSignature',
  Heavyweight: 'filters.collectionHeavyweight',
  Embroidered: 'filters.collectionEmbroidered',
}
const AVAILABILITY_KEYS: Record<string, string> = {
  in_stock: 'filters.availabilityInStock',
  low_stock: 'filters.availabilityLowStock',
  sold_out: 'filters.availabilitySoldOut',
  coming_soon: 'filters.availabilityComingSoon',
}

// Display names for values that stay English underneath. What is filtered
// on, put in a URL or sent with an order is always the original value; only
// what is shown changes with the language.
export function useFilterLabels() {
  const { t, locale } = useLocale()
  const priceLabel = (band: string) => {
    const [from, to] = PRICE_BANDS[band] ?? [0, 0]
    if (from === 0) return t('filters.priceUnder', { to: formatPrice(to, 'CAD') })
    if (to === Infinity) return t('filters.priceFrom', { from: formatPrice(from, 'CAD') })
    return t('filters.priceBetween', { from: formatPrice(from, 'CAD'), to: formatPrice(to, 'CAD') })
  }
  const from = (keys: Record<string, string>, value: string) => (keys[value] ? t(keys[value]) : value)

  return {
    colorLabel: (color: string) => translateColor(color, locale),
    optionLabel: (group: FilterGroup, value: string): string => {
      switch (group) {
        case 'category':
          return from(CATEGORY_KEYS, value)
        case 'theme':
          return t(`themes.${value}.name`, { defaultValue: value })
        case 'color':
          return t(`colorFamilies.${value}`, { defaultValue: value })
        case 'weight':
          return t(`filters.weightClass.${value}`, { defaultValue: value })
        case 'price':
          return priceLabel(value)
        case 'collection':
          return from(COLLECTION_KEYS, value)
        case 'availability':
          return from(AVAILABILITY_KEYS, value)
        case 'size':
          return value === 'One size' ? t('product.sizeOneSize') : value
      }
    },
  }
}

export function useCategoryLabel() {
  const { t } = useLocale()
  return (category: string) => (CATEGORY_KEYS[category] ? t(CATEGORY_KEYS[category]) : category)
}
