import { Fragment, useEffect, type ReactNode } from 'react'
import type { Product } from '@/types/product'
import { ProductCard } from './ProductCard'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { clearFirstPaint } from '@/lib/firstPaint'

const GRID = 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-x-4 gap-y-10 md:gap-x-6 md:gap-y-12 items-start content-start'

interface ProductGridProps {
  products: Product[]
  priorityCount?: number
  colorFor?: (product: Product) => string | undefined
  onSelect?: (product: Product) => void
  // Something shown across the full width after the first rows.
  insert?: ReactNode
}

// Whole rows at two, three and four columns alike.
const INSERT_AFTER = 12

export function ProductGrid({ products, priorityCount = 0, colorFor, onSelect, insert }: ProductGridProps) {
  return (
    <div className={GRID}>
      {products.map((product, i) => (
        <Fragment key={product.id}>
          {i === INSERT_AFTER && insert}
          <ProductCard
            product={product}
            color={colorFor?.(product)}
            priority={i < priorityCount}
            onSelect={onSelect && (() => onSelect(product))}
          />
        </Fragment>
      ))}
      {products.length <= INSERT_AFTER && insert}
    </div>
  )
}

// Same boxes as the real cards, so nothing moves when they arrive.
export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  const { t } = useLocale()
  return (
    <div className={GRID} role="status" aria-label={t('shop.loading')}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i}>
          <div className="aspect-[4/5] bg-ink animate-pulse" />
          <div className="mt-3 h-5 w-3/4 bg-ink animate-pulse" />
          <div className="mt-2 h-8 w-1/3" />
        </div>
      ))}
    </div>
  )
}

export function ProductsLoadError() {
  useEffect(clearFirstPaint, [])
  const { t } = useLocale()
  const { refresh } = useProducts()
  return (
    <div className="py-24 text-center" role="alert">
      <p className="font-display text-xl text-paper">{t('shop.loadError')}</p>
      <p className="mt-2 text-sm text-paper/70">{t('shop.loadErrorHint')}</p>
      <button
        type="button"
        onClick={refresh}
        className="mt-6 px-7 py-3.5 border border-paper/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
      >
        {t('shop.tryAgain')}
      </button>
    </div>
  )
}
