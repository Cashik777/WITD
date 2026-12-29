import { useState } from 'react'
import { LL } from '@/components/LL'
import { SwatchDot } from '@/components/SwatchDot'
import { ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { useWishlist } from '@/context/WishlistContext'
import { useCart } from '@/hooks/useCart'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import type { Product } from '@/types/product'
import { formatPrice } from '@/lib/format'
import { productImage } from '@/lib/productImage'
import { photoCut } from '@/lib/photoCut'
import { Backdrop } from '@/components/Backdrop'
import { cardPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { sizeLabel } from '@/lib/sizeLabel'
import { sizesAvailableForColor } from '@/lib/variantAvailability'

function Row({ product, savedColor }: { product: Product; savedColor: string | null }) {
  const { t, locale } = useLocale()
  const { remove } = useWishlist()
  const { addItem } = useCart()
  const { colorLabel } = useFilterLabels()
  // The saved color may have been discontinued since.
  const [color, setColor] = useState(savedColor && product.colors.includes(savedColor) ? savedColor : (product.colors[0] ?? null))
  const [size, setSize] = useState<string | null>(null)
  const { name } = localizedProductText(product, locale)
  const sizes = sizesAvailableForColor(product, color)
  const soldOut = product.availability === 'sold_out'
  const href = `/product/${product.slug}${color ? `?color=${encodeURIComponent(color)}` : ''}`
  const photo = cardPhotos(product, color)[0]

  const moveToCart = () => {
    if (!size || !color) return
    addItem(product, size, color, 1)
    remove(product.id)
  }

  return (
    <li className="py-6 border-t border-line grid grid-cols-[112px_minmax(0,1fr)] md:grid-cols-[160px_minmax(0,1fr)] gap-5 md:gap-8">
      <LL to={href} tabIndex={-1} aria-hidden="true" className="block self-start">
        <Backdrop art={product} photo={photo?.base} className="aspect-[4/5] overflow-hidden">
        {photo && <span className="cut-light"><img src={productImage(photo.base, 400, 500)} alt="" loading="lazy" style={photoCut(photo.base).style} className="w-full h-full object-cover photo-air" /></span>}
        </Backdrop>
      </LL>
      <div>
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-display text-xl md:text-2xl">
            <LL to={href} className="text-paper hover:underline underline-offset-4">
              {name}
            </LL>
          </h2>
          <p className="text-sm text-paper/80 whitespace-nowrap pt-1">{formatPrice(product.price, 'CAD')}</p>
        </div>

        {soldOut ? (
          <p className="mt-4 text-sm text-paper/70">{t('product.soldOut')}</p>
        ) : (
          <>
            {color && <p className="mt-3 text-sm text-paper/75">{colorLabel(color)}</p>}
            <div className="mt-1 -ml-1.5 flex flex-wrap" role="group" aria-label={t('product.color')}>
              {product.colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={colorLabel(c)}
                  aria-pressed={c === color}
                  onClick={() => {
                    setColor(c)
                    if (size && !sizesAvailableForColor(product, c).includes(size)) setSize(null)
                  }}
                  className="w-8 h-8 flex items-center justify-center"
                >
                  <SwatchDot color={c} className={`block w-4 h-4 rounded-full border border-paper/25 ${c === color ? 'ring-1 ring-paper ring-offset-2 ring-offset-black' : ''}`} />
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={t('product.size')}>
              {sizes.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={s === size}
                  onClick={() => setSize(s)}
                  className={`min-w-11 h-11 px-2.5 text-xs border transition-colors ${
                    s === size ? 'bg-paper text-black border-paper' : 'border-mist/50 text-paper hover:border-paper'
                  }`}
                >
                  {sizeLabel(s, t)}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
          {!soldOut && (
            <button
              type="button"
              onClick={moveToCart}
              disabled={!size}
              className="px-6 h-11 bg-paper text-black text-xs tracking-widest uppercase disabled:bg-transparent disabled:text-paper/70 disabled:border disabled:border-mist/50"
            >
              {size ? t('wishlist.moveToCart') : t('product.selectSize')}
            </button>
          )}
          <button type="button" onClick={() => remove(product.id)} className="py-3 text-sm text-mist hover:text-paper underline underline-offset-4">
            {t('wishlist.remove')}
          </button>
        </div>
      </div>
    </li>
  )
}

export default function Wishlist() {
  const { t } = useLocale()
  const { items } = useWishlist()
  const { getProductById, loading, error } = useProducts()
  const { email, loading: authLoading } = useCustomerAuth()
  useDocumentMeta(t('meta.wishlistTitle'))
  const rows = items.flatMap((item) => {
    const product = getProductById(item.productId)
    return product ? [{ product, color: item.color }] : []
  })

  return (
    <div className="max-w-4xl mx-auto px-5 md:px-8 pt-10 pb-20 md:pt-16 md:pb-28">
      <h1 className="font-display text-4xl md:text-5xl text-paper">{t('wishlist.title')}</h1>
      {!authLoading && !email && items.length > 0 && (
        <p className="mt-3 text-sm text-paper/70">
          {t('wishlist.guestNote')}{' '}
          <LL to="/account" className="text-paper underline underline-offset-4">
            {t('wishlist.signIn')}
          </LL>
        </p>
      )}
      <div className="mt-10">
        {error ? (
          <ProductsLoadError />
        ) : loading && items.length > 0 ? (
          <ProductGridSkeleton count={4} />
        ) : rows.length === 0 ? (
          <div className="py-16 border-t border-line">
            <p className="font-display text-2xl text-paper">{t('wishlist.empty')}</p>
            <p className="mt-2 text-sm text-paper/70">{t('wishlist.emptyHint')}</p>
            <LL to="/shop" className="mt-7 px-8 h-[52px] inline-flex items-center bg-paper text-black text-xs tracking-widest uppercase hover:bg-white">
              {t('hero.shopDrop')}
            </LL>
          </div>
        ) : (
          <ul>
            {rows.map(({ product, color }) => (
              <Row key={product.id} product={product} savedColor={color} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
