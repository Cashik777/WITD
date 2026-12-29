import { useEffect, useState } from 'react'
import { Modal } from './Modal'
import { NETWORK_ICONS } from './networkIcons'
import { useLocale } from '@/hooks/useLocale'
import { copyText } from '@/lib/copyText'
import type { WearId } from '@/lib/quiz'
import { shareOrigin, storyPicture } from '@/lib/shareResult'
import type { ThemeId } from '@/lib/themes'
import type { Product } from '@/types/product'

type Network = keyof typeof NETWORK_ICONS

// Plain links to each network's own "new post" page: nothing of theirs is
// loaded on our site, and nothing is sent until the visitor taps one.
const POST_PAGES: [Network, string, (url: string, text: string, image: string) => string][] = [
  ['whatsapp', 'WhatsApp', (url, text) => `https://wa.me/?text=${text}%20${url}`],
  ['telegram', 'Telegram', (url, text) => `https://t.me/share/url?url=${url}&text=${text}`],
  ['facebook', 'Facebook', (url) => `https://www.facebook.com/sharer/sharer.php?u=${url}`],
  ['x', 'X', (url, text) => `https://x.com/intent/post?text=${text}&url=${url}`],
  ['threads', 'Threads', (url, text) => `https://www.threads.com/intent/post?text=${text}%20${url}`],
  ['reddit', 'Reddit', (url, text) => `https://www.reddit.com/submit?url=${url}&title=${text}`],
  ['pinterest', 'Pinterest', (url, text, image) => `https://www.pinterest.com/pin/create/button/?url=${url}&media=${image}&description=${text}`],
]
// These two take pictures only, and only from the phone's own share sheet or
// from the gallery.
const PICTURE_ONLY: [Network, string][] = [
  ['instagram', 'Instagram'],
  ['tiktok', 'TikTok'],
]

const TILE = 'flex w-full flex-col items-center justify-center gap-2 py-3.5 bg-[#1c1b18] text-xs text-paper/85 hover:bg-[#2f2d29] hover:text-paper transition-colors duration-200'
const ACTION = 'h-12 px-4 border border-paper/40 text-sm text-paper hover:border-paper disabled:opacity-40 transition-colors duration-200'

function Sign({ network }: { network: Network }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current" aria-hidden="true">
      <path d={NETWORK_ICONS[network]} />
    </svg>
  )
}

export function ShareResult({
  theme,
  wear,
  product,
  onClose,
}: {
  theme: ThemeId
  wear: WearId | null
  product: Product
  onClose: () => void
}) {
  const { t, path } = useLocale()
  const [story, setStory] = useState<{ file: File; url: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState('')

  const name = t(`themes.${theme}.name`)
  const as = wear ? t(`quiz.wear.${wear}.as`) : ''
  const lead = t('quiz.resultLead')
  const question = t('quiz.shareQuestion')
  const text = t('quiz.shareText', { name: as ? `${name}, ${as}` : name })
  const query = new URLSearchParams({ result: theme, ...(wear && { wear }), piece: product.slug })
  const link = `${shareOrigin}${path('/discover')}?${query}`
  const card = `${shareOrigin}/api/share/${encodeURIComponent(product.slug)}/card.jpg`

  // The server draws a link's picture the first time it is asked for, and networks
  // don't wait long. Asking now means it is ready by the time the link is posted.
  useEffect(() => {
    new Image().src = `/api/share/${encodeURIComponent(product.slug)}/card.jpg`
  }, [product.slug])

  // Made as soon as the window opens: a phone lets a page open its share sheet
  // only right after a tap, with no time left to draw.
  useEffect(() => {
    let url = ''
    let gone = false
    storyPicture(product, { lead, name, as, question })
      .then((blob) => {
        if (gone) return
        url = URL.createObjectURL(blob)
        setStory({ file: new File([blob], `witd-${theme}.jpg`, { type: 'image/jpeg' }), url })
      })
      .catch(() => !gone && setFailed(true))
    return () => {
      gone = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [product, theme, lead, name, as, question])

  const save = () => {
    if (!story) return
    const a = document.createElement('a')
    a.href = story.url
    a.download = story.file.name
    a.click()
    setNote(t('quiz.pictureSaved'))
  }
  const openSheet = async (data: ShareData) => {
    try {
      await navigator.share(data)
    } catch {
      /* closed again without choosing an app */
    }
  }
  // A computer's share window has no Instagram, TikTok or Facebook in it.
  const phone = window.matchMedia('(pointer: coarse)').matches
  const sendPicture = () => {
    if (!story) return
    if (phone && navigator.canShare?.({ files: [story.file] })) void openSheet({ files: [story.file] })
    else save()
  }

  return (
    <Modal open onClose={onClose} title={t('quiz.shareTitle')}>
      <div className="flex gap-5">
        <div className="w-[104px] md:w-[170px] shrink-0 self-start aspect-[9/16] bg-ink" aria-busy={!story && !failed}>
          {story && <img src={story.url} alt={t('quiz.sharePicture')} className="rise w-full h-full object-cover" />}
        </div>
        <ul className="flex-1 grid grid-cols-3 gap-2 content-start">
          {PICTURE_ONLY.map(([network, label]) => (
            <li key={network}>
              <button type="button" onClick={sendPicture} disabled={!story} className={`${TILE} disabled:opacity-40`}>
                <Sign network={network} />
                {label}
              </button>
            </li>
          ))}
          {POST_PAGES.map(([network, label, page]) => (
            <li key={network}>
              <a
                href={page(encodeURIComponent(link), encodeURIComponent(text), encodeURIComponent(card))}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  // Facebook's page is a dead end for anyone not signed in to it in
                  // the browser, and on a phone people are signed in to the app.
                  if (network !== 'facebook' || !phone || !navigator.share) return
                  e.preventDefault()
                  void openSheet({ url: link })
                }}
                className={TILE}
              >
                <Sign network={network} />
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" onClick={save} disabled={!story} className={ACTION}>
          {t('quiz.savePicture')}
        </button>
        <button type="button" onClick={async () => setNote((await copyText(link)) ? t('quiz.linkCopied') : link)} className={ACTION}>
          {t('quiz.copyLink')}
        </button>
        {'share' in navigator && (
          <button type="button" onClick={() => void openSheet({ text, url: link })} className={`${ACTION} col-span-2`}>
            {t('quiz.moreApps')}
          </button>
        )}
      </div>
      <p role="status" className="mt-4 min-h-5 text-sm text-paper/75 break-words">
        {note}
      </p>
    </Modal>
  )
}
