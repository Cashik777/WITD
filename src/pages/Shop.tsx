import { useParams } from 'react-router-dom'
import { Catalog } from '@/components/Catalog'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { useCategoryLabel } from '@/hooks/useFilterLabels'
import { slugify } from '@/lib/catalogUrl'

export default function Shop() {
  const { t } = useLocale()
  const { products } = useProducts()
  const { category: categorySlug } = useParams<{ category?: string }>()
  const categoryLabel = useCategoryLabel()
  const category = products.find((p) => slugify(p.category) === categorySlug)?.category
  const title = category ? categoryLabel(category) : t('shop.title')
  // A category added later has no title of its own yet.
  const own = (kind: 'Title' | 'Description') =>
    category ? t(`meta.category${kind}.${slugify(category)}`, { defaultValue: kind === 'Title' ? `${title} | WITD` : t('meta.shopDescription') }) : t(`meta.shop${kind}`)
  useDocumentMeta(own('Title'), own('Description'))

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-10 pb-16 md:pt-16 md:pb-24">
      <h1 className="font-display text-4xl md:text-5xl text-paper">{title}</h1>
      <p className="mt-3 text-base text-paper/75">{t('shop.subtitle')}</p>
      <div className="mt-8 md:mt-10">
        <Catalog products={products} basePath="/shop" pathCategory={categorySlug} listName="shop" />
      </div>
    </div>
  )
}
