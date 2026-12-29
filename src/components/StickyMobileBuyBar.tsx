import { useEffect, useState } from 'react'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { useLocale } from '@/hooks/useLocale'
import type { useProductPurchase } from '@/hooks/useProductPurchase'
import { localizedProductText } from '@/lib/productText'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { sizeLabel } from '@/lib/sizeLabel'

interface StickyMobileBuyBarProps {
  product: Product
  purchase: ReturnType<typeof useProductPurchase>
}

// Visibility is driven by checking the real buy button's position on each
// scroll event, not an IntersectionObserver — an observer's callback can
// lag behind a fast mobile swipe and the bar fails to appear until the next
// scroll settles. A direct getBoundingClientRect() check on scroll has no
// such lag.
export function StickyMobileBuyBar({ product, purchase }: StickyMobileBuyBarProps) {
  const { size, color, addToCart, soldOut } = purchase
  const { colorLabel } = useFilterLabels()
  const [visible, setVisible] = useState(false)
  const { t, locale } = useLocale()
  const { name } = localizedProductText(product, locale)

  useEffect(() => {
    if (soldOut) return

    const checkPosition = () => {
      const el = document.getElementById('primary-buy-cta')
      if (!el) return
      const { bottom } = el.getBoundingClientRect()
      const footer = document.getElementById('site-footer')
      const footerVisible = footer ? footer.getBoundingClientRect().top < window.innerHeight : false
      setVisible(bottom < 0 && !footerVisible)
    }

    checkPosition()
    window.addEventListener('scroll', checkPosition, { passive: true })
    window.addEventListener('resize', checkPosition)
    return () => {
      window.removeEventListener('scroll', checkPosition)
      window.removeEventListener('resize', checkPosition)
    }
  }, [soldOut])

  if (soldOut || !visible) return null

  // With no size chosen yet, addToCart takes the shopper back up to the size
  // selector (see useProductPurchase), so this is never a dead button.
  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-black border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-paper truncate">{name}</p>
        <p className="text-xs text-paper/70 truncate">
          {[formatPrice(product.price, 'CAD'), color && colorLabel(color), size && sizeLabel(size, t)].filter(Boolean).join(' / ')}
        </p>
      </div>
      <button
        type="button"
        onClick={addToCart}
        className="shrink-0 px-6 h-12 bg-paper text-black text-xs tracking-widest uppercase"
      >
        {size ? t('cart.addToCart') : t('product.selectSize')}
      </button>
    </div>
  )
}
