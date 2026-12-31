import { useState, type FormEvent } from 'react'
import { useLocale } from '@/hooks/useLocale'
import { trackEvent, type StoreEvent } from '@/lib/track'

// One address field for the newsletter and for the community waitlist. Both
// go to the same mailing list, and the page says so before anyone signs up.
export function EmailForm({
  event,
  button,
  success,
  className = '',
}: {
  event: Extract<StoreEvent, 'newsletter_signup' | 'community_waitlist_signup'>
  button: string
  success: string
  className?: string
}) {
  const { t, locale } = useLocale()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (state === 'sending') return
    setState('sending')
    setError(null)
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, locale }),
      })
      if (!res.ok) {
        // The server answers in English, so say it in the shopper's language.
        const key = res.status === 429 ? 'tooMany' : res.status === 400 ? 'badEmail' : 'somethingWentWrong'
        setError(t(`newsletter.${key}`))
        return setState('idle')
      }
      setState('done')
      trackEvent(event)
    } catch {
      setError(t('newsletter.somethingWentWrong'))
      setState('idle')
    }
  }

  if (state === 'done') {
    return (
      <p role="status" className={`text-base text-paper ${className}`}>
        {success}
      </p>
    )
  }
  return (
    <div className={className}>
      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3 sm:gap-0">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-label={t('newsletter.emailPlaceholder')}
          autoComplete="email"
          placeholder={t('newsletter.emailPlaceholder')}
          className="w-full sm:flex-1 min-w-0 h-[52px] shrink-0 sm:shrink bg-transparent border border-mist/60 focus:border-paper px-4 text-base text-paper placeholder:text-mist outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={state === 'sending'}
          className="h-[52px] px-6 bg-paper text-black text-xs tracking-widest uppercase whitespace-nowrap hover:bg-white transition-colors disabled:opacity-50"
        >
          {button}
        </button>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[#D98A72]">
          {error}
        </p>
      )}
    </div>
  )
}
