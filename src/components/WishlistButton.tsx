import type { Product } from '@/types/product'
import { useWishlist } from '@/context/WishlistContext'
import { useLocale } from '@/hooks/useLocale'
import { localizedProductText } from '@/lib/productText'
import { HeartIcon } from './icons'

export function WishlistButton({
  product,
  color,
  className = '',
  withLabel = false,
}: {
  product: Product
  color: string | null
  className?: string
  withLabel?: boolean
}) {
  const { has, toggle } = useWishlist()
  const { t, locale } = useLocale()
  // An early-access piece isn't in the catalog the wishlist page reads from.
  if (product.visibility === 'unlisted') return null
  const saved = has(product.id)
  const label = t(saved ? 'wishlist.remove' : 'wishlist.save')
  return (
    <button
      type="button"
      onClick={() => toggle(product.id, color)}
      aria-pressed={saved}
      aria-label={withLabel ? undefined : t('wishlist.saveNamed', { name: localizedProductText(product, locale).name })}
      className={`inline-flex items-center justify-center gap-2 text-paper ${className}`}
    >
      <HeartIcon filled={saved} />
      {withLabel && <span className="text-xs tracking-widest uppercase">{label}</span>}
    </button>
  )
}
