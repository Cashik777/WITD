import { LL } from './LL'
import { CommunityVisual } from './CommunityVisual'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { trackEvent } from '@/lib/track'

export function CommunitySection() {
  const { t } = useLocale()
  const { merchandising } = useProducts()
  const state = merchandising.community
  return (
    <section className="bg-[#0F0F0D] border-t border-line">
      <div className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-24 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <h2 className="font-display text-3xl md:text-4xl text-paper">{t('community.joinTitle')}</h2>
          <p className="mt-4 text-base text-paper/75 max-w-md leading-relaxed">
            {t('community.joinBody')} {state !== 'live' && t('community.openingSoon')}
          </p>
          <LL
            to="/community"
            onClick={() => trackEvent('community_interaction', 'home')}
            className="inline-flex h-[52px] items-center mt-7 px-7 border border-paper/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
          >
            {t(state === 'live' ? 'community.enterCommunity' : state === 'waitlist' ? 'communityPage.joinWaitlist' : 'community.about')}
          </LL>
        </div>
        <div className="aspect-[4/3]">
          <CommunityVisual />
        </div>
      </div>
    </section>
  )
}
