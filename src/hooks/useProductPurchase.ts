import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Product } from '@/types/product'
import { useCart } from './useCart'
import { useLocale } from './useLocale'
import { sizesAvailableForColor } from '@/lib/variantAvailability'

// Shared selection + add-to-cart/buy-now logic so the main product form and
// the sticky mobile buy bar (which mirrors it once you've scrolled past the
// real one) can't drift out of sync.
export function useProductPurchase(product: Product | undefined) {
  const [color, setColor] = useState<string | null>(null)
  const [size, setSize] = useState<string | null>(null)
  const [needsSize, setNeedsSize] = useState(false)
  const [liveAvailability, setLiveAvailability] = useState<Record<string, boolean> | null>(null)
  const { addItem, openCart } = useCart()
  const navigate = useNavigate()
  const { path } = useLocale()

  // Fired alongside the page's own render, not blocking it — see
  // server/src/lib/printfulStock.ts. A slow/failed check just leaves
  // liveAvailability null, which sizesAvailableForColor treats as "nothing
  // more to say" rather than "nothing available."
  useEffect(() => {
    setLiveAvailability(null)
    if (!product) return
    let cancelled = false
    fetch(`/api/products/${product.id}/availability`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) setLiveAvailability(data?.availability ?? null)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [product?.id])

  // The live check can resolve after the customer already picked a size —
  // drop it if it turns out to not actually be in stock, same as switching
  // color away from one that doesn't carry it.
  useEffect(() => {
    if (!product || !color || !size) return
    if (!sizesAvailableForColor(product, color, liveAvailability).includes(size)) setSize(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveAvailability])

  // useState's initializer only runs on mount — on a direct/fresh page load
  // (as opposed to client-side navigation from an already-loaded page),
  // ProductsContext is often still fetching on that first render, so
  // `product` is undefined and `product?.colors[0]` would be permanently
  // locked to null. Re-derive it once the product (or a different product,
  // via the related-items grid) actually loads. Also resets the size choice
  // so switching products doesn't carry over a stale selection.
  useEffect(() => {
    if (!product) return
    setColor(product.colors[0] ?? null)
    setSize(null)
    setNeedsSize(false)
  }, [product?.id])

  const soldOut = product?.availability === 'sold_out'

  const selectSize = (s: string) => {
    setSize(s)
    setNeedsSize(false)
  }

  // Not every color comes in every size Printful offers elsewhere in the
  // product — switching to one that doesn't carry the currently-picked size
  // must drop that selection rather than leave an unorderable combo "chosen".
  const changeColor = (newColor: string) => {
    setColor(newColor)
    if (product && size && !sizesAvailableForColor(product, newColor, liveAvailability).includes(size)) {
      setSize(null)
    }
  }

  const requireSelection = () => {
    if (!size) {
      setNeedsSize(true)
      return false
    }
    return true
  }

  const addToCart = () => {
    if (!product || !requireSelection() || !color) return
    addItem(product, size!, color, 1)
    openCart()
  }

  const buyNow = () => {
    if (!product || !requireSelection() || !color) return
    addItem(product, size!, color, 1)
    navigate(path('/checkout'))
  }

  return { color, setColor: changeColor, size, selectSize, needsSize, soldOut, addToCart, buyNow, liveAvailability }
}
