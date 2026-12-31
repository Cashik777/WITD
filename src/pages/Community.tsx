import { LL } from '@/components/LL'
import { EmailForm } from '@/components/EmailForm'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

const BENEFITS = ['early', 'talk', 'vote', 'behind'] as const

// What stands here depends on one setting (Admin > Content > Community):
//   soon      it is being built, nothing to do yet;
//   waitlist  the same, and people can leave an address;
//   live      the door is open to owners, through the purchase check.
// The quiet "verify your purchase" line at the bottom works in every state
// and stays small on purpose: finding it is part of the brand.
export default function Community() {
  const { t } = useLocale()
  const { merchandising } = useProducts()
  const state = merchandising.community
  useDocumentMeta(t('meta.communityTitle'), t('meta.communityDescription'))

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-16 md:py-28">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl md:text-6xl text-paper leading-tight">{t('communityPage.title')}</h1>
        <p className="mt-6 text-base md:text-lg text-paper/80 leading-relaxed">{t('communityPage.body')}</p>
      </div>

      <section className="mt-14 md:mt-16 border border-line p-6 sm:p-10 md:p-16 grid lg:grid-cols-2 gap-10 lg:gap-16">
        <div>
          <h2 className="font-display text-2xl md:text-3xl text-paper max-w-lg text-balance">
            {t(state === 'live' ? 'communityPage.liveTitle' : 'communityPage.openingSoon')}
          </h2>
          <p className="mt-4 text-base text-paper/75 max-w-md leading-relaxed">
            {t(state === 'live' ? 'communityPage.liveBody' : state === 'waitlist' ? 'communityPage.waitlistBody' : 'communityPage.soonBody')}
          </p>
          {state === 'waitlist' && (
            <>
              <EmailForm
                event="community_waitlist_signup"
                button={t('communityPage.joinWaitlist')}
                success={t('communityPage.waitlistDone')}
                className="mt-7 max-w-lg"
              />
              <p className="mt-3 text-sm text-paper/70 max-w-md">{t('communityPage.waitlistNote')}</p>
            </>
          )}
          {state === 'live' && (
            <LL
              to="/verify"
              className="mt-7 inline-flex h-[52px] items-center px-8 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors"
            >
              {t('communityPage.enterWithOrder')}
            </LL>
          )}
        </div>
        <div>
          <h3 className="text-base text-paper">{t(state === 'live' ? 'communityPage.insideNow' : 'communityPage.insideLater')}</h3>
          <ul className="mt-3">
            {BENEFITS.map((id) => (
              <li key={id} className="border-t border-line py-4 text-base text-paper/80 leading-relaxed">
                {t(`communityPage.benefits.${id}`)}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <p className="mt-8 text-sm text-paper/70">
        {t('communityPage.alreadyOwn')}{' '}
        <LL to="/verify" className="text-paper underline underline-offset-4 hover:text-paper/70">
          {t('communityPage.verifyPurchase')}
        </LL>
        .
      </p>
    </div>
  )
}
