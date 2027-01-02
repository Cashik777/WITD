import { useEffect, useRef, useState } from 'react'
import type { CartLine } from '@/types/cart'
import { formatPrice } from '@/lib/format'
import { useCart } from '@/hooks/useCart'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { sizeLabel } from '@/lib/sizeLabel'
import { useProducts } from '@/hooks/useProducts'
import { localizedProductText } from '@/lib/productText'
import { sizesAvailableForColor } from '@/lib/variantAvailability'
import { MinusIcon, PlusIcon, CloseIcon, PencilIcon, FlipIcon } from './icons'
import { SwatchDot } from './SwatchDot'
import { LL } from './LL'
import { productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { cardPhotos } from '@/lib/productPhotos'
import { trackEvent } from '@/lib/track'
import type { Product } from '@/types/product'

// The piece as the shop shows it, artwork side first. Tapping it turns it over.
function CartPhoto({ line, product, name }: { line: CartLine; product?: Product; name: string }) {
  const { t } = useLocale()
  const [turned, setTurned] = useState(false)
  const [lead, other] = product ? cardPhotos(product, line.color) : []
  const base = lead?.base ?? line.image

  const photo = (from: string, shown: boolean, alt: string) => (
    <img
      src={productImage(from, 400, 500)}
      alt={alt}
      loading="lazy"
      style={photoCut(from).style}
      className={`absolute inset-0 w-full h-full object-contain photo-air transition-opacity duration-300 ease-witd ${shown ? 'opacity-100' : 'opacity-0'}`}
    />
  )
  const tile = (
    <span className={`relative block w-24 h-[120px] ${photoCut(base).tile} backdrop-plain overflow-hidden`}>
      <span className="cut-light">
        {photo(base, !turned || !other, other ? '' : name)}
        {other && photo(other.base, turned, '')}
      </span>
    </span>
  )
  if (!lead || !other) return <div className="shrink-0">{tile}</div>
  const side = t(`product.view.${(turned ? lead : other).view}`)

  return (
    <button
      type="button"
      onClick={() => {
        setTurned(!turned)
        trackEvent('flip_product', 'cart')
      }}
      aria-label={`${side}. ${t(turned ? 'product.showLeadPhoto' : 'product.showOtherPhoto', { name })}`}
      className="self-start shrink-0 w-24 text-paper/80 hover:text-paper"
    >
      {tile}
      <span className="mt-2 flex items-center justify-center gap-1.5 text-xs">
        <FlipIcon className="w-4 h-4" />
        {side}
      </span>
    </button>
  )
}

export function CartItem({ line }: { line: CartLine }) {
  const { updateQuantity, removeItem, updateVariant, closeCart } = useCart()
  const { t, locale } = useLocale()
  const { colorLabel } = useFilterLabels()
  const { getProductById, fetchProductBySlugDirect } = useProducts()
  const listedProduct = getProductById(line.productId)
  // An unlisted (early-access) product never appears in the publicly-listed
  // catalog `getProductById` searches, so a cart line for one falls back to
  // fetching it directly by slug — the same exception ProductDetail makes
  // for its own page. Needed so the size/color editor below has real
  // colors/sizes to offer instead of just silently not appearing.
  const [directProduct, setDirectProduct] = useState<Product | null>(null)
  useEffect(() => {
    if (listedProduct) return
    let cancelled = false
    fetchProductBySlugDirect(line.slug).then((p) => {
      if (!cancelled) setDirectProduct(p)
    })
    return () => {
      cancelled = true
    }
  }, [listedProduct, line.slug, fetchProductBySlugDirect])
  const product = listedProduct ?? directProduct ?? undefined
  // The cart line's own `name` is a snapshot taken at add-to-cart time (same
  // pattern as its price), so it stays in whichever language was active
  // then. Re-resolving against the live catalog here means an item
  // added in French still reads in French if the shopper later switches to
  // German — falls back to the snapshot only if the product can't be found
  // (e.g. since discontinued).
  const name = product ? localizedProductText(product, locale).name : line.name

  // Editing size/color in place (instead of removing the line and re-adding
  // from the product page) keeps its quantity and position in the cart.
  // Only offered when the product is still in the live catalog — nothing to
  // pick from otherwise.
  const [editing, setEditing] = useState(false)
  const [draftColor, setDraftColor] = useState(line.color)
  const availableSizes = product ? sizesAvailableForColor(product, draftColor) : []

  // The editor opens downwards, and in the drawer that is often underneath the
  // total. Bring the whole line into view, or just the editor on a screen too
  // short for both. Runs again on a color change: the list of sizes can grow.
  const rowRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = rowRef.current
    const editor = editorRef.current
    if (!editing || !row || !editor) return
    const room = row.closest('[data-cart-scroll]')?.clientHeight ?? window.innerHeight - 160
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const target = row.offsetHeight <= room ? row : editor
    target.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' })
  }, [editing, draftColor])

  // Toggles: the pencil button itself also closes the popover on a second
  // tap, same as the explicit "Close" link inside it — tapping the thing
  // that opened it is the instinctive way to close it back up.
  const toggleEdit = () => {
    if (editing) {
      setEditing(false)
      return
    }
    setDraftColor(line.color)
    setEditing(true)
  }

  // Switching color alone commits immediately if the current size still
  // exists in that color — the common case. If it doesn't (a color/size
  // combo this garment doesn't actually offer), the size list below just
  // re-filters instead of silently landing on an invalid combo. Either way
  // the popover stays open — closing it on every click (the first version
  // of this) left no chance to also change the size, or even see the
  // color actually changed, before it vanished.
  const pickColor = (color: string) => {
    setDraftColor(color)
    if (product && sizesAvailableForColor(product, color).includes(line.size)) {
      updateVariant(line.productId, line.size, line.color, line.size, color, product.imagesByColor[color]?.[0])
    }
  }

  const pickSize = (size: string) => {
    updateVariant(line.productId, line.size, line.color, size, draftColor, product?.imagesByColor[draftColor]?.[0])
  }

  return (
    <div ref={rowRef} className="flex gap-4 py-5 border-b border-line scroll-mt-32 scroll-mb-4 [[data-cart-scroll]_&]:scroll-m-0">
      <CartPhoto line={line} product={product} name={name} />

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm">
              <LL to={`/product/${line.slug}?color=${encodeURIComponent(line.color)}`} onClick={closeCart} className="text-paper hover:underline underline-offset-4">
                {name}
              </LL>
            </h3>
            {/* Sits right after the color/size line itself — inline content
                of that line (not a flex sibling), so it never floats off to
                the far right of the row regardless of title length. A
                visible bordered chip, not just a bare icon, and large enough
                to tap confidently on a phone. */}
            <p className="text-xs text-mist mt-1">
              {colorLabel(line.color)} / {sizeLabel(line.size, t)}
              {product && (
                <button
                  onClick={toggleEdit}
                  aria-label={t('cart.editVariant')}
                  className="relative inline-flex align-middle ml-2 p-1.5 -my-1.5 after:absolute after:-inset-2 border border-mist/50 rounded text-paper hover:border-paper hover:bg-white/5"
                >
                  <PencilIcon className="w-4 h-4" />
                </button>
              )}
            </p>
          </div>
          <div className="shrink-0">
            <button
              onClick={() => removeItem(line.productId, line.size, line.color)}
              aria-label={t('cart.removeItem')}
              className="p-3.5 -m-3.5 text-mist hover:text-paper"
            >
              <CloseIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {editing && product && (
          <div ref={editorRef} className="mt-3 p-3 bg-[#151412] border border-line scroll-mt-32 scroll-mb-4 [[data-cart-scroll]_&]:scroll-m-2">
            <p className="text-xs tracking-widest uppercase text-mist mb-2.5">{t('cart.editVariant')}</p>
            <div className="flex flex-wrap gap-2">
              {product.colors.map((c) => (
                <button
                  key={c}
                  onClick={() => pickColor(c)}
                  aria-label={colorLabel(c)}
                  aria-pressed={draftColor === c}
                  className={`w-9 h-9 shrink-0 rounded-full border-2 transition-colors ${
                    draftColor === c ? 'border-paper' : 'border-transparent hover:border-mist'
                  }`}
                >
                  <SwatchDot color={c} className="block w-full h-full rounded-full border border-paper/15" />
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {availableSizes.map((s) => (
                <button
                  key={s}
                  onClick={() => pickSize(s)}
                  className={`min-w-11 h-11 px-2.5 text-sm border transition-colors ${
                    s === line.size && draftColor === line.color
                      ? 'bg-paper text-black border-paper'
                      : 'border-mist/50 text-paper hover:border-paper'
                  }`}
                >
                  {sizeLabel(s, t)}
                </button>
              ))}
            </div>
            <button
              onClick={() => setEditing(false)}
              className="mt-2.5 text-xs text-mist hover:text-paper underline underline-offset-4"
            >
              {t('common.close')}
            </button>
          </div>
        )}

        <div className="mt-3 flex items-center justify-between">
          <div className="flex items-center border border-line">
            <button
              onClick={() => updateQuantity(line.productId, line.size, line.color, line.quantity - 1)}
              className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center text-paper/80 hover:text-paper"
              aria-label={t('cart.decreaseQuantity')}
            >
              <MinusIcon className="w-3.5 h-3.5" />
            </button>
            <span className="w-7 text-center text-sm text-paper" aria-live="polite">{line.quantity}</span>
            <button
              onClick={() => updateQuantity(line.productId, line.size, line.color, line.quantity + 1)}
              className="w-11 h-11 md:w-9 md:h-9 flex items-center justify-center text-paper/80 hover:text-paper"
              aria-label={t('cart.increaseQuantity')}
            >
              <PlusIcon className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-sm text-paper">{formatPrice((product?.price ?? line.cadPrice) * line.quantity, 'CAD')}</span>
        </div>
      </div>
    </div>
  )
}
