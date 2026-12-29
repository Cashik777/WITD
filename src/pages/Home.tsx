import { LL } from '@/components/LL'
import { useLocale } from '@/hooks/useLocale'
import { Hero } from '@/components/Hero'
import { StickyMobileShopBar } from '@/components/StickyMobileShopBar'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { CommunitySection } from '@/components/CommunitySection'
import { Newsletter } from '@/components/Newsletter'
import { IdeaVisual } from '@/components/IdeaVisual'
import {
  DiscoverTeaser,
  FeaturedPieces,
  PeopleOfWitd,
  ShopByCategory,
  ShopByMeaning,
  TheDetails,
} from '@/components/HomeSections'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { newDropProducts, pick } from '@/lib/merchandising'

export default function Home() {
  const { t } = useLocale()
  useDocumentMeta(t('meta.homeTitle'), t('meta.homeDescription'))
  const { products, merchandising, loading, error } = useProducts()
  const newDrop = newDropProducts(products, merchandising, 4)
  // Nothing appears twice on this page.
  const featured = pick(products, merchandising.featured).filter((p) => !newDrop.includes(p))

  return (
    <div>
      <Hero />

      <section className="max-w-content mx-auto px-5 md:px-8 py-16 md:py-24">
        <div className="flex items-end justify-between gap-4 mb-8 md:mb-10">
          <h2 className="font-display text-3xl md:text-4xl text-paper">{t('home.newDrop')}</h2>
          <LL to="/shop?sort=newest" className="py-2 text-sm text-paper underline underline-offset-4 hover:text-paper/70">
            {t('home.viewAll')}
          </LL>
        </div>
        {loading ? <ProductGridSkeleton count={4} /> : error ? <ProductsLoadError /> : <ProductGrid products={newDrop} />}
      </section>

      <ShopByCategory />
      <DiscoverTeaser />

      <section id="quest" className="bg-[#0F0F0D] border-y border-line scroll-mt-28">
        <div className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-2 gap-12 items-center">
          <div className="aspect-square md:aspect-[4/5] order-2 md:order-1">
            <IdeaVisual />
          </div>
          <div className="order-1 md:order-2">
            <h2 className="font-display text-3xl md:text-5xl text-paper leading-tight">{t('home.ideaTitle')}</h2>
            <p className="mt-6 text-base md:text-lg text-paper/75 leading-relaxed max-w-md">{t('home.ideaBody')}</p>
            <LL to="/about" className="inline-block mt-6 py-2 text-sm text-paper underline underline-offset-4 hover:text-paper/70">
              {t('home.readPhilosophy')}
            </LL>
          </div>
        </div>
      </section>

      <ShopByMeaning />
      <FeaturedPieces products={featured} />
      <TheDetails />
      <CommunitySection />
      <PeopleOfWitd />
      <Newsletter />

      <StickyMobileShopBar />
    </div>
  )
}
