import { LL } from '@/components/LL'
import { Accordion } from '@/components/Accordion'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { HELP_SECTIONS } from '@/data/help'
import { formatPrice } from '@/lib/format'
import { CONTACT_EMAIL, shippingPolicy, store } from '@/lib/store'

export default function Help() {
  const { t } = useLocale()
  useDocumentMeta(t('meta.helpTitle'), t('meta.helpDescription'))
  const policy = shippingPolicy()
  const facts = {
    flat: formatPrice(policy.shippingFlatRate, 'CAD'),
    threshold: formatPrice(policy.freeShippingThreshold, 'CAD'),
    days: store.returnWindowDays,
    min: store.fulfillmentDaysMin,
    max: store.fulfillmentDaysMax,
    shipsTo: t('store.shipsTo'),
    email: CONTACT_EMAIL,
    ...store.transitDays,
  }

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-10 pb-20 md:pt-16 md:pb-28">
      <h1 className="font-display text-4xl md:text-6xl text-paper">{t('help.title')}</h1>
      <p className="mt-4 text-base text-paper/75 max-w-lg leading-relaxed">
        {t('help.intro')}{' '}
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-paper underline underline-offset-4">
          {CONTACT_EMAIL}
        </a>
      </p>
      <p className="mt-4">
        <LL to="/account" className="inline-block py-2 text-sm text-paper underline underline-offset-4">
          {t('help.trackOrder')}
        </LL>
      </p>

      <div className="mt-12 md:mt-16 space-y-14">
        {HELP_SECTIONS.map((section) => (
          <section key={section.id} id={section.id} className="scroll-mt-32 md:grid md:grid-cols-[1fr_2fr] md:gap-16">
            <h2 className="font-display text-2xl md:text-3xl text-paper">{t(`help.sections.${section.id}`)}</h2>
            <div className="mt-4 md:mt-0 border-t border-line">
              {section.items.map((item) => (
                <Accordion key={item} title={t(`help.items.${item}.q`)} plain>
                  <p className="max-w-prose">{t(`help.items.${item}.a`, facts)}</p>
                </Accordion>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
