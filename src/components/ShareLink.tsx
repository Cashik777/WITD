import { useState } from 'react'
import { useLocale } from '@/hooks/useLocale'
import { copyText } from '@/lib/copyText'
import { shareOrigin } from '@/lib/shareResult'

// The phone's own share sheet where there is one, otherwise the link is copied.
export function ShareLink({ to, title, className = '' }: { to: string; title: string; className?: string }) {
  const { t, path } = useLocale()
  const [note, setNote] = useState('')
  const share = async () => {
    const url = `${shareOrigin}${path(to)}`
    if ('share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title, url })
      } catch {
        /* closed without choosing an app */
      }
      return
    }
    setNote((await copyText(url)) ? t('quiz.linkCopied') : url)
  }
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-4 ${className}`}>
      <button type="button" onClick={share} className="py-2.5 text-base text-paper underline underline-offset-4 hover:text-paper/70">
        {t('common.share')}
      </button>
      <span role="status" className="text-sm text-paper/75 break-all">
        {note}
      </span>
    </span>
  )
}
