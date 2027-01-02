import { useState } from 'react'
import { useProducts } from '@/hooks/useProducts'
import type { CartLine } from '@/types/cart'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { useCart } from '@/hooks/useCart'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { cardPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { cartSuggestions } from '@/lib/recommendations'
import { amountToFreeShipping } from '@/lib/store'
import { sizeLabel } from '@/lib/sizeLabel'
import { sizesAvailableForColor } from '@/lib/variantAvailability'
import { LL } from './LL'

function Suggestion({ product, closesGap }: { product: Product; closesGap: boolean }) {
  const { addItem, closeCart } = useCart()
  const { t, locale } = useLocale()
  const { colorLabel } = useFilterLabels()
  const [picking, setPicking] = useState(false)
  const { name } = localizedProductText(product, locale)
  const color = product.colors[0]
  const photo = cardPhotos(product, color)[0]
  if (!color || !photo) return null

  return (
    <div>
      <div className="flex items-center gap-4">
        <LL to={`/product/${product.slug}`} onClick={closeCart} tabIndex={-1} aria-hidden="true" className={`w-14 h-[70px] ${photoCut(photo.base).tile} backdrop-plain shrink-0 overflow-hidden`}>
          <span className="cut-light">
            <img src={productImage(photo.base, 112, 140)} alt="" loading="lazy" style={photoCut(photo.base).style} className="w-full h-full object-contain photo-air" />
          </span>
        </LL>
        <div className="flex-1 min-w-0">
          <LL to={`/product/${product.slug}`} onClick={closeCart} className="block text-sm text-paper truncate hover:underline underline-offset-4">
            {name}
          </LL>
          <p className="mt-0.5 text-xs text-mist">
            {colorLabel(color)}, {formatPrice(product.price, 'CAD')}
            {closesGap && <span className="block text-paper/85">{t('cart.reachesFreeShipping')}</span>}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPicking((p) => !p)}
          aria-expanded={picking}
          aria-label={t('product.quickAddNamed', { name })}
          className="shrink-0 py-3 text-sm text-paper underline underline-offset-4 hover:text-paper/70"
        >
          {t('cart.add')}
        </button>
      </div>
      {picking && (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={t('product.selectSize')}>
          {sizesAvailableForColor(product, color).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                addItem(product, s, color, 1)
                setPicking(false)
              }}
              className="min-w-11 h-11 md:min-w-9 md:h-9 px-2 text-xs border border-mist/50 text-paper hover:border-paper"
            >
              {sizeLabel(s, t)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function PairsWellWith({ lines }: { lines: CartLine[] }) {
  const { products, getProductById } = useProducts()
  const { t } = useLocale()
  const inCart = lines.map((l) => getProductById(l.productId)).filter((p): p is Product => Boolean(p))
  const { subtotal } = useCart()
  const gap = amountToFreeShipping(subtotal)
  const suggestions = cartSuggestions(products, inCart, 2, gap)
  if (suggestions.length === 0) return null

  return (
    <div>
      <h3 className="text-xs tracking-widest uppercase text-paper mb-4">{t('cart.pairsWellWith')}</h3>
      <div className="space-y-4">
        {suggestions.map((p) => (
          <Suggestion key={p.id} product={p} closesGap={gap > 0 && p.price >= gap} />
        ))}
      </div>
    </div>
  )
}
