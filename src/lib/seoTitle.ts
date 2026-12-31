import type { Product } from '@/types/product'

// Page titles for products: the name, then what it is, unless the name says so
// already ("I Am We Tee"). Mirrored by productTitle in server/src/lib/seo.ts,
// which writes the same title into the HTML; change both together.
const SAYS_WHAT_IT_IS = /\b(tee|t-shirt|hoodie|sweatpants|hat|cap|beanie)\b/i
// g/m². Hoodies from here on are called heavyweight, see lib/collections.ts.
const HEAVY_HOODIE = 321

export function productTitleKey(product: Pick<Product, 'name' | 'category'>, gsm: number | undefined): string {
  if (SAYS_WHAT_IT_IS.test(product.name)) return 'plain'
  if (product.category === 'Hoodies') return gsm && gsm >= HEAVY_HOODIE ? 'heavyHoodie' : 'hoodie'
  return product.category === 'T-Shirts' ? 'tee' : 'plain'
}
