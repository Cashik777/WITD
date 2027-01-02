import { useEffect } from 'react'
import { LL } from '@/components/LL'
import { PairsWellWith } from '@/components/PairsWellWith'
import { ShippingProgress } from '@/components/ShippingProgress'
import { trackEvent } from '@/lib/track'
import { useCart } from '@/hooks/useCart'
import { formatPrice } from '@/lib/format'
import { calculateShipping } from '@/lib/store'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { CartItem } from '@/components/CartItem'

export default function CartPage() {
  const { lines, itemCount, subtotal } = useCart()
  const { t } = useLocale()
  useDocumentMeta(t('meta.cartTitle'))
  // CAD — the real checkout total (see server/src/routes/checkout.ts), not
  // the browsing-currency estimate.
  const shipping = calculateShipping(subtotal)
  const total = subtotal + shipping
  useEffect(() => trackEvent('view_cart', 'page'), [])

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-12 md:py-16">
      <h1 className="font-display text-4xl md:text-5xl text-paper mb-10">{t('cart.title')}</h1>

      {lines.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-paper/70 mb-6">{t('cart.empty')}</p>
          <LL to="/shop" className="inline-block px-7 py-3.5 bg-paper text-black text-xs tracking-widest uppercase">
            {t('hero.shopDrop')}
          </LL>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_360px] gap-12">
          <div>
            <h2 className="sr-only">{t('cart.titleWithCount', { count: itemCount })}</h2>
            {lines.map((line) => (
              <CartItem key={line.id} line={line} />
            ))}
            <div className="mt-10 max-w-md">
              <PairsWellWith lines={lines} />
            </div>
          </div>

          <div className="border border-line p-6 h-fit space-y-4 md:sticky md:top-36">
            <h2 className="text-xs tracking-widest uppercase text-paper">{t('cart.orderSummary')}</h2>
            <div className="pb-3 border-b border-line">
              <ShippingProgress subtotal={subtotal} />
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t('cart.subtotal')}</span>
              <span className="text-paper">{formatPrice(subtotal, 'CAD')}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t('cart.shipping')}</span>
              <span className="text-paper">{shipping === 0 ? t('cart.free') : formatPrice(shipping, 'CAD')}</span>
            </div>
            <div className="flex justify-between text-sm pt-3 border-t border-line">
              <span className="text-paper">{t('cart.total')}</span>
              <span className="text-paper">{formatPrice(total, 'CAD')}</span>
            </div>
            <LL
              to="/checkout"
              className="block w-full text-center py-3.5 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors"
            >
              {t('cart.checkout')}
            </LL>
            <p className="text-xs text-mist leading-relaxed">{t('cart.noTaxNote')}</p>
            <p className="text-xs text-mist leading-relaxed">{t('product.securePayment')}</p>
          </div>
        </div>
      )}
    </div>
  )
}
