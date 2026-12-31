import { useLocale } from '@/hooks/useLocale'
import { EmailForm } from './EmailForm'

export function Newsletter() {
  const { t } = useLocale()
  return (
    <section className="bg-black border-t border-line">
      <div className="max-w-content mx-auto px-5 md:px-8 py-20 md:py-24 text-center">
        <h2 className="font-display text-3xl md:text-5xl text-paper">{t('newsletter.title')}</h2>
        <p className="mt-4 text-base text-paper/75 max-w-md mx-auto">{t('newsletter.subtitle')}</p>
        <EmailForm event="newsletter_signup" button={t('newsletter.join')} success={t('newsletter.success')} className="mt-8 max-w-md mx-auto" />
      </div>
    </section>
  )
}
