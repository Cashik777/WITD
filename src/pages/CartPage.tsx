import { LL } from '@/components/LL'
import { useCart } from '@/hooks/useCart'
import { formatPrice } from '@/lib/format'
import { calculateShipping } from '@/lib/store'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { CartItem } from '@/components/CartItem'

export default function CartPage() {
  const { lines, cadSubtotal } = useCart()
  const { t } = useLocale()
  useDocumentMeta(t('meta.cartTitle'))
  // CAD — the real checkout total (see server/src/routes/checkout.ts), not
  // the browsing-currency estimate.
  const shipping = calculateShipping(cadSubtotal)
  const total = cadSubtotal + shipping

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
        <div className="grid md:grid-cols-[1fr_360px] gap-12">
          <div>
            {lines.map((line) => (
              <CartItem key={`${line.productId}-${line.size}-${line.color}`} line={line} />
            ))}
          </div>

          <div className="border border-line p-6 h-fit space-y-4">
            <h2 className="text-xs tracking-widest uppercase text-paper">{t('cart.orderSummary')}</h2>
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t('cart.subtotal')}</span>
              <span className="text-paper">{formatPrice(cadSubtotal, 'CAD')}</span>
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
          </div>
        </div>
      )}
    </div>
  )
}
