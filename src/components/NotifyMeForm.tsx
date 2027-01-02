import { useId, useState, type FormEvent } from 'react'
import { useLocale } from '@/hooks/useLocale'

// "Notify me" on a sold-out piece. The address is kept for that one email and
// deleted once it is sent (server/src/lib/restock.ts).
export function NotifyMeForm({ productId, productName }: { productId: string; productName: string }) {
  const { t, locale } = useLocale()
  const [email, setEmail] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState<string | null>(null)
  const note = useId()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (state === 'sending') return
    setState('sending')
    setError(null)
    try {
      const res = await fetch('/api/restock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId, email, locale }),
      })
      if (res.ok) return setState('done')
      setError(t(`newsletter.${res.status === 429 ? 'tooMany' : res.status === 400 ? 'badEmail' : 'somethingWentWrong'}`))
    } catch {
      setError(t('newsletter.somethingWentWrong'))
    }
    setState('idle')
  }

  if (state === 'done') {
    return (
      <p role="status" className="mt-4 text-sm text-paper/80 border border-line px-4 py-3">
        {t('product.notifyMeSuccess', { name: productName })}
      </p>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4">
      <div className="flex gap-2">
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('product.emailPlaceholder')}
          aria-label={t('product.emailForRestock')}
          aria-describedby={note}
          className="flex-1 min-w-0 bg-transparent border border-mist/50 focus:border-paper px-4 py-3 text-base text-paper placeholder:text-mist outline-none transition-colors"
        />
        <button
          type="submit"
          disabled={state === 'sending'}
          className="shrink-0 px-5 py-3 border border-paper text-paper text-xs tracking-widest uppercase hover:bg-paper hover:text-black transition-colors disabled:opacity-50"
        >
          {t('product.notifyMe')}
        </button>
      </div>
      <p id={note} className="mt-3 text-sm text-mist">
        {t('product.notifyMeNote')}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[#D98A72]">
          {error}
        </p>
      )}
    </form>
  )
}
