export interface WishlistItem {
  productId: string
  // The colour that was on screen when it was saved, if any.
  color: string | null
}

const MAX_ITEMS = 200

export function normalizeWishlist(raw: unknown): WishlistItem[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const items: WishlistItem[] = []
  for (const entry of raw) {
    const productId = typeof entry?.productId === 'string' ? entry.productId.slice(0, 100) : ''
    if (!productId || seen.has(productId)) continue
    seen.add(productId)
    items.push({ productId, color: typeof entry.color === 'string' ? entry.color.slice(0, 80) : null })
    if (items.length === MAX_ITEMS) break
  }
  return items
}

// Signing in adds what was saved as a guest to what the account already has;
// it never drops anything from either side.
export function mergeWishlists(account: WishlistItem[], guest: WishlistItem[]): WishlistItem[] {
  return normalizeWishlist([...account, ...guest])
}
