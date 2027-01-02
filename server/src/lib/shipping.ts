import type { OrderLocale } from '../models/Order.js'

// What delivery costs, in CAD, charged by the server. The storefront shows the
// same two numbers from src/lib/store.ts; src/lib/commerce.test.ts fails when
// the two copies differ. An order of exactly the threshold ships free.
export const SHIPPING_POLICY = { freeThreshold: 150, flatRate: 30 }

// Where an order can be sent: the only countries the payment page accepts, and
// the ones search engines are told about.
export const SHIPS_TO = [
  'CA', 'US', 'GB',
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU',
  'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES',
  'SE', 'IS', 'LI', 'NO', 'CH',
] as const

// Counted from delivery. The same number as store.returnWindowDays.
export const RETURN_DAYS = 14

// Other prices for some countries or pieces. Empty on purpose: everybody pays
// the flat rate until the owner approves something else. Regions are matched in
// order, and `extra` is added per order when one of those pieces is in it.
//
// Stripe asks for the address only after the price is set, so before filling
// this in, the checkout page has to ask for the country and send it along
// (and src/lib/store.ts has to show the same price).
export interface ShippingRules {
  regions: { countries: string[]; flatRate: number; freeThreshold?: number }[]
  products: Record<string, { extra: number }>
}
export const SHIPPING_RULES: ShippingRules = { regions: [], products: {} }

export function shippingFor(
  subtotal: number,
  order: { country?: string; productIds?: string[] } = {},
  rules: ShippingRules = SHIPPING_RULES
): number {
  const region = rules.regions.find((r) => order.country && r.countries.includes(order.country))
  if (subtotal >= (region?.freeThreshold ?? SHIPPING_POLICY.freeThreshold)) return 0
  const extra = Math.max(0, ...(order.productIds ?? []).map((id) => rules.products[id]?.extra ?? 0))
  return (region?.flatRate ?? SHIPPING_POLICY.flatRate) + extra
}

// The storefront's own address of a page: English has no prefix, the other
// languages do (see src/lib/locale.ts).
export function storefrontPath(path: string, locale: OrderLocale | undefined): string {
  return locale && locale !== 'en' ? `/${locale}${path}` : path
}
