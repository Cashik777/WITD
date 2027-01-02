import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Product } from '@/types/product'
import { useAddToCart } from './useAddToCart'
import { useLocale } from './useLocale'
import { sizesAvailableForColor } from '@/lib/variantAvailability'
import { colorFamilies } from '@/lib/colorFamilies'
import { slugify } from '@/lib/catalogUrl'
import { trackEvent } from '@/lib/track'

// Shared selection + add-to-cart/buy-now logic so the main product form and
// the sticky mobile buy bar (which mirrors it once you've scrolled past the
// real one) can't drift out of sync.
// `initialColor` comes from the address (?color=), so a card, a shared link or
// a search result can open the page on the color it showed.
export function useProductPurchase(product: Product | undefined, initialColor?: string | null) {
  // Null until somebody picks one. The color to show is worked out while
  // rendering, so the page never draws once without a color and then jumps.
  const [pickedColor, setColor] = useState<string | null>(null)
  const startColor =
    initialColor && product?.colors.includes(initialColor) ? initialColor : (product?.colors[0] ?? null)
  const color = pickedColor && product?.colors.includes(pickedColor) ? pickedColor : startColor
  const [pickedSize, setSize] = useState<string | null>(null)
  // A size is never picked for anybody, except when there is nothing to pick:
  // a cap that only comes as "One size".
  const size = pickedSize ?? (product?.sizes.length === 1 ? product.sizes[0] : null)
  const [needsSize, setNeedsSize] = useState(false)
  const [liveAvailability, setLiveAvailability] = useState<Record<string, boolean> | null>(null)
  const addItem = useAddToCart()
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id])

  // The live check can resolve after the customer already picked a size —
  // drop it if it turns out to not actually be in stock, same as switching
  // color away from one that doesn't carry it.
  useEffect(() => {
    if (!product || !color || !size) return
    if (!sizesAvailableForColor(product, color, liveAvailability).includes(size)) setSize(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveAvailability])

  // A different product (via the related-items grid) or a different color in
  // the address starts over, so no choice carries over from the last one.
  useEffect(() => {
    if (!product) return
    setColor(null)
    setSize(null)
    setNeedsSize(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id, initialColor])

  const soldOut = product?.availability === 'sold_out'

  const selectSize = (s: string) => {
    setSize(s)
    trackEvent('select_size', slugify(s))
    setNeedsSize(false)
  }

  // Not every color comes in every size Printful offers elsewhere in the
  // product — switching to one that doesn't carry the currently-picked size
  // must drop that selection rather than leave an unorderable combo "chosen".
  const changeColor = (newColor: string) => {
    setColor(newColor)
    trackEvent('select_color', colorFamilies(newColor)[0])
    if (product && size && !sizesAvailableForColor(product, newColor, liveAvailability).includes(size)) {
      setSize(null)
    }
  }

  const requireSelection = () => {
    if (!size) {
      setNeedsSize(true)
      const picker = document.getElementById('size-selector')
      picker?.scrollIntoView({ block: 'center' })
      picker?.querySelector<HTMLButtonElement>('button[data-size]:not([disabled])')?.focus({ preventScroll: true })
      return false
    }
    return true
  }

  const addToCart = () => {
    if (!product || !requireSelection() || !color) return
    addItem(product, size!, color, 1)
  }

  const buyNow = () => {
    if (!product || !requireSelection() || !color) return
    addItem(product, size!, color, 1, false)
    navigate(path('/checkout'))
  }

  return { color, setColor: changeColor, size, selectSize, needsSize, soldOut, addToCart, buyNow, liveAvailability }
}
