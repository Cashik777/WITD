import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LogoStory } from '@/components/LogoStory'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { CONTACT_EMAIL, shippingPolicy, store } from '@/lib/store'
import { formatPrice } from '@/lib/format'
import { ManifestoSection } from '@/components/ManifestoSection'
import { LL } from '@/components/LL'
import { useProducts } from '@/hooks/useProducts'
import { localText } from '@/lib/merchandising'

// Focuses (scales up, brightens) whichever philosophy section is centered
// in the viewport as the page scrolls, and dims the rest — makes reading
// feel guided rather than a flat wall of paragraphs. Hovering a section
// (mouse or, on touch, a tap-and-hold) forces it into focus too, regardless
// of scroll position.
function FocusSection({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [inView, setInView] = useState(false)
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    // Only counts as "in view" while inside the middle band of the
    // viewport, so the currently-centered section is the one that lights
    // up as you scroll past it rather than anything merely on-screen.
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: '-40% 0px -40% 0px',
      threshold: 0,
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const focused = inView || hovered

  return (
    <div
      ref={ref}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`transition-all duration-500 ease-witd ${focused ? 'opacity-100 scale-100' : 'opacity-90 scale-[0.98]'} ${className}`}
    >
      {children}
    </div>
  )
}

export default function About() {
  const { t, locale } = useLocale()
  const { merchandising, loading } = useProducts()
  const [opening, ...rest] = localText(merchandising.origin, locale).split(/\n{2,}/)
  useDocumentMeta(t('meta.aboutTitle'), t('meta.aboutDescription'))
  const policy = shippingPolicy()
  return (
    <div>
      <section className="max-w-content mx-auto px-5 md:px-8 pt-16 pb-20 md:pt-24 md:pb-28">
        <h1 className="font-display text-5xl md:text-7xl text-paper max-w-3xl leading-[0.95]">
          {t('hero.title')}
        </h1>
      </section>

      {/* Edited in the admin panel (Content tab); the text that ships with the shop is in server/src/data/brandStory.ts. */}
      {loading && !opening && <div className="border-t border-line bg-[#0F0F0D] min-h-screen" aria-busy="true" />}
      {opening && (
        <section className="border-t border-line bg-[#0F0F0D]">
          <div className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
            <h2 className="text-base text-mist">{t('about.originTitle')}</h2>
            <div className="max-w-prose">
              <p className="font-display text-2xl md:text-4xl text-paper leading-snug text-balance">{opening}</p>
              {rest.length > 0 && <p className="mt-8 text-lg md:text-xl text-paper/90 leading-relaxed whitespace-pre-line">{rest.join('\n\n')}</p>}
            </div>
          </div>
        </section>
      )}

      <section className="border-t border-line">
        <FocusSection className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('about.dreamTitle')}</h2>
          <p className="font-display text-2xl md:text-3xl text-paper/90 leading-snug max-w-2xl">{t('about.dreamBody')}</p>
        </FocusSection>
      </section>

      <section className="border-t border-line bg-[#0F0F0D]">
        <FocusSection className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('about.observerTitle')}</h2>
          <p className="font-display text-2xl md:text-3xl text-paper/90 leading-snug max-w-2xl">{t('about.observerBody')}</p>
        </FocusSection>
      </section>

      <section className="border-t border-line">
        <FocusSection className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('about.choiceTitle')}</h2>
          <p className="font-display text-2xl md:text-3xl text-paper/90 leading-snug max-w-2xl">{t('about.choiceBody')}</p>
        </FocusSection>
      </section>

      <section className="border-t border-line bg-[#0F0F0D]">
        <FocusSection className="max-w-content mx-auto px-5 md:px-8 py-24 md:py-32 flex flex-col items-center text-center">
          <h2 className="text-xs tracking-widest uppercase text-mist mb-10">{t('about.symbolTitle')}</h2>
          <LogoStory />
        </FocusSection>
      </section>

      <section className="border-t border-line">
        <FocusSection className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-28 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('about.clothesTitle')}</h2>
          <p className="font-display text-2xl md:text-3xl text-paper/90 leading-snug max-w-2xl">{t('about.clothesBody')}</p>
        </FocusSection>
      </section>

      <ManifestoSection />

      <section id="shipping" className="border-t border-line scroll-mt-20">
        <div className="max-w-content mx-auto px-5 md:px-8 py-16 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('footer.shipping')}</h2>
          <p className="text-base text-paper/80 max-w-xl leading-relaxed">
            {t('about.shippingBody', {
              min: store.fulfillmentDaysMin,
              max: store.fulfillmentDaysMax,
              flat: formatPrice(policy.shippingFlatRate, 'CAD'),
              threshold: formatPrice(policy.freeShippingThreshold, 'CAD'),
              shipsTo: t('store.shipsTo'),
            })}
          </p>
        </div>
      </section>

      <section id="returns" className="border-t border-line scroll-mt-20">
        <div className="max-w-content mx-auto px-5 md:px-8 py-16 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('footer.returns')}</h2>
          <p className="text-base text-paper/80 max-w-xl leading-relaxed">
            {t('about.returnsBody', { days: store.returnWindowDays })}
          </p>
        </div>
      </section>

      <section id="contact" className="border-t border-line scroll-mt-20">
        <div className="max-w-content mx-auto px-5 md:px-8 py-16 grid md:grid-cols-[1fr_2fr] gap-8 md:gap-16">
          <h2 className="text-xs tracking-widest uppercase text-mist">{t('footer.contact')}</h2>
          <p className="text-base text-paper/80 max-w-xl leading-relaxed">
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-paper underline underline-offset-4">
              {CONTACT_EMAIL}
            </a>
            <LL to="/help" className="block mt-3 py-1 w-fit text-paper underline underline-offset-4">
              {t('product.moreHelp')}
            </LL>
          </p>
        </div>
      </section>
    </div>
  )
}
