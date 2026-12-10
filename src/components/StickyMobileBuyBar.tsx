import { useEffect, useState } from 'react'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { useLocale } from '@/hooks/useLocale'
import type { useProductPurchase } from '@/hooks/useProductPurchase'
import { localizedProductText } from '@/lib/productText'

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
  const { size, addToCart, soldOut } = purchase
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

  // Unlike the primary buy button up top, this one must never be a dead tap
  // target — a customer who scrolled past the size selector and taps
  // "Select a Size" down here should land back on it, not hit a disabled
  // button that does nothing.
  const handleClick = () => {
    if (size) {
      addToCart()
      return
    }
    document.getElementById('size-selector')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-black border-t border-line px-5 py-3 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs text-paper truncate">{name}</p>
        <p className="text-xs text-mist">{formatPrice(product.price, 'CAD')}</p>
      </div>
      <button
        onClick={handleClick}
        className="shrink-0 px-6 py-3 bg-paper text-black text-xs tracking-widest uppercase"
      >
        {size ? t('cart.addToCart') : t('product.selectSize')}
      </button>
    </div>
  )
}
