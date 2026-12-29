import { useLocale } from '@/hooks/useLocale'
import { formatPrice } from '@/lib/format'
import { amountToFreeShipping, shippingPolicy } from '@/lib/store'

export function ShippingProgress({ subtotal }: { subtotal: number }) {
  const { t } = useLocale()
  const policy = shippingPolicy()
  const remaining = amountToFreeShipping(subtotal)
  return (
    <div>
      <p className="text-sm text-paper mb-2.5">
        {remaining > 0
          ? t('cart.shippingProgress', {
              flatRate: formatPrice(policy.shippingFlatRate, 'CAD'),
              remaining: formatPrice(remaining, 'CAD'),
            })
          : t('cart.freeShippingUnlocked')}
      </p>
      <div className="h-1 bg-line" aria-hidden="true">
        <div
          className="h-full bg-paper transition-[width] duration-500 ease-witd"
          style={{ width: `${Math.min(100, (subtotal / policy.freeShippingThreshold) * 100)}%` }}
        />
      </div>
    </div>
  )
}
