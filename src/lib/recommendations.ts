import type { Product } from '@/types/product'
import { productThemes } from './themes'

const canBuy = (p: Product) => p.availability !== 'sold_out' && p.availableSizes.length > 0

// "You may also like": pieces about the same idea first, then the same kind
// of garment.
export function relatedProducts(products: Product[], product: Product, limit: number): Product[] {
  const themes = productThemes(product)
  return products
    .filter((p) => p.id !== product.id && canBuy(p))
    .map((p, order) => {
      const shared = productThemes(p).filter((id) => themes.includes(id)).length
      return { p, order, score: shared * 2 + (p.category === product.category ? 1 : 0) }
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.p)
}

// "Pairs well with": a different kind of garment from anything already in the
// cart, so it goes with it instead of replacing it. There is no "often bought
// together" data, and the page doesn't claim there is.
export function cartSuggestions(products: Product[], inCart: Product[], limit: number): Product[] {
  const ids = new Set(inCart.map((p) => p.id))
  const categories = new Set(inCart.map((p) => p.category))
  const themes = new Set(inCart.flatMap(productThemes))
  const picks: Product[] = []
  const candidates = products
    .filter((p) => !ids.has(p.id) && canBuy(p))
    .map((p, order) => ({
      p,
      order,
      score: (categories.has(p.category) ? 0 : 2) + (productThemes(p).some((id) => themes.has(id)) ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
  for (const { p } of candidates) {
    if (picks.length < limit && !picks.some((x) => x.category === p.category)) picks.push(p)
  }
  return picks
}
