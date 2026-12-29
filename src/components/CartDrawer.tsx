import { LL } from './LL'
import { useCart } from '@/hooks/useCart'
import { formatPrice } from '@/lib/format'
import { calculateShipping } from '@/lib/store'
import { useDialog } from '@/hooks/useDialog'
import { ShippingProgress } from './ShippingProgress'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { useProducts } from '@/hooks/useProducts'
import { localizedProductText } from '@/lib/productText'
import { sizeLabel } from '@/lib/sizeLabel'
import { CartItem } from './CartItem'
import { PairsWellWith } from './PairsWellWith'
import { CloseIcon, BagIcon } from './icons'

export function CartDrawer() {
  const { lines, itemCount, isOpen, closeCart, subtotal, lastAdded } = useCart()
  const { t, locale } = useLocale()
  const { colorLabel } = useFilterLabels()
  const { getProductById } = useProducts()

  // Everything below is CAD — the real checkout total (see
  // server/src/routes/checkout.ts) — not the browsing-currency estimate.
  const shipping = calculateShipping(subtotal)
  const total = subtotal + shipping
  const ref = useDialog<HTMLDivElement>(isOpen, closeCart)
  const lastAddedProduct = lastAdded ? getProductById(lastAdded.productId) : undefined
  const lastAddedName = lastAdded
    ? lastAddedProduct
      ? localizedProductText(lastAddedProduct, locale).name
      : lastAdded.name
    : ''

  return (
    <div
      className={`fixed inset-0 z-[60] overflow-hidden ${isOpen ? '' : 'pointer-events-none'}`}
    >
      <div
        className={`absolute inset-0 bg-black/70 transition-opacity duration-300 ease-witd ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={closeCart}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t('cart.title')}
        className={`absolute inset-y-0 right-0 w-full sm:w-[420px] bg-black border-l border-line flex flex-col transition-transform duration-300 ease-witd ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-6 h-16 border-b border-line shrink-0">
          <h2 className="text-xs tracking-widest uppercase text-paper">
            {lines.length > 0 ? t('cart.titleWithCount', { count: itemCount }) : t('cart.title')}
          </h2>
          <button onClick={closeCart} type="button" aria-label={t('cart.closeCart')} className="p-3 -mr-3 text-paper">
            <CloseIcon />
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
            <BagIcon className="w-8 h-8 text-mist" />
            <p className="text-sm text-mist">{t('cart.empty')}</p>
            <LL
              to="/shop"
              onClick={closeCart}
              className="px-6 py-3 bg-paper text-black text-xs tracking-widest uppercase"
            >
              {t('hero.shopDrop')}
            </LL>
          </div>
        ) : (
          <>
            <div data-cart-scroll className="flex-1 overflow-y-auto overscroll-contain">
              {lastAdded && (
                <p role="status" className="px-6 py-3 bg-paper/10 border-b border-line text-xs text-paper">
                  {t('cart.added', { name: lastAddedName, color: colorLabel(lastAdded.color), size: sizeLabel(lastAdded.size, t) })}
                </p>
              )}

              <div className="px-6 py-4 border-b border-line">
                <ShippingProgress subtotal={subtotal} />
              </div>

              <div className="px-6">
                {lines.map((line) => (
                  <CartItem key={line.id} line={line} />
                ))}
              </div>

              <div className="px-6 py-5">
                <PairsWellWith lines={lines} />
              </div>
            </div>

            <div className="shrink-0 px-6 py-5 border-t border-line space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-mist">{t('cart.subtotal')}</span>
                <span className="text-paper">{formatPrice(subtotal, 'CAD')}</span>
              </div>
              <p className="text-xs text-mist">
                {t('cart.shippingLine', { amount: shipping === 0 ? t('cart.free') : formatPrice(shipping, 'CAD') })}
              </p>
              <LL
                to="/checkout"
                onClick={closeCart}
                className="block w-full text-center py-3.5 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors"
              >
                {t('cart.checkoutWithTotal', { total: formatPrice(total, 'CAD') })}
              </LL>
              <div className="flex items-center justify-between text-xs">
                <button onClick={closeCart} type="button" className="py-2 text-mist hover:text-paper underline underline-offset-4">
                  {t('cart.continueShopping')}
                </button>
                <LL to="/cart" onClick={closeCart} className="py-2 text-mist hover:text-paper underline underline-offset-4">
                  {t('cart.viewFullCart')}
                </LL>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
