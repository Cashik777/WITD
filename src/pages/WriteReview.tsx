import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LL } from '@/components/LL'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'
import { localizedProductText } from '@/lib/productText'

interface Piece {
  productId: string
  name: string
  reviewed: boolean
}

// What server/src/routes/reviews.ts can answer; the words are under reviews.errors.
const ERRORS = new Set(['notFound', 'tooEarly', 'tooMany', 'already', 'rating', 'author', 'body'])
const FITS = ['small', 'true', 'large'] as const
const field = 'w-full bg-transparent border border-mist/50 focus:border-paper px-4 py-3 text-base text-paper placeholder:text-mist outline-none transition-colors'
const button = 'w-full py-4 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors disabled:opacity-50'

export default function WriteReview() {
  const { t, locale } = useLocale()
  useDocumentMeta(t('meta.reviewTitle'))
  const { getProductById } = useProducts()
  const [params] = useSearchParams()
  const [orderNumber, setOrderNumber] = useState(params.get('order') ?? '')
  const [email, setEmail] = useState('')
  const [pieces, setPieces] = useState<Piece[] | null>(null)
  const [productId, setProductId] = useState('')
  const [rating, setRating] = useState(0)
  const [fit, setFit] = useState('')
  const [author, setAuthor] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [thanks, setThanks] = useState(false)

  const nameOf = (p: Piece) => {
    const product = getProductById(p.productId)
    return product ? localizedProductText(product, locale).name : p.name
  }
  const left = (pieces ?? []).filter((p) => !p.reviewed)

  const send = async (address: string, extra: object) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(address, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNumber, email, ...extra }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) return data
      setError(t(`reviews.errors.${ERRORS.has(data.code) ? data.code : 'failed'}`))
    } catch {
      setError(t('reviews.errors.failed'))
    } finally {
      setBusy(false)
    }
    return null
  }

  const findOrder = async (e: FormEvent) => {
    e.preventDefault()
    const data = await send('/api/reviews/order', {})
    if (!data) return
    setPieces(data.pieces)
    setProductId((data.pieces as Piece[]).find((p) => !p.reviewed)?.productId ?? '')
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (rating === 0) return setError(t('reviews.errors.rating'))
    if (!(await send('/api/reviews', { productId, rating, fit, author, body }))) return
    const next = pieces!.map((p) => (p.productId === productId ? { ...p, reviewed: true } : p))
    setPieces(next)
    setProductId(next.find((p) => !p.reviewed)?.productId ?? '')
    setRating(0)
    setFit('')
    setBody('')
    setThanks(true)
  }

  return (
    <div className="max-w-xl mx-auto px-5 md:px-8 py-14 md:py-24 min-h-screen">
      <h1 className="font-display text-4xl md:text-5xl text-paper leading-tight">{t('reviews.pageTitle')}</h1>
      <p className="mt-4 text-base text-paper/80 leading-relaxed">{t('reviews.pageBody')}</p>

      <p role="status" className={thanks ? 'mt-8 border border-line p-6 text-base text-paper' : ''}>
        {thanks && t('reviews.thanks')}
      </p>

      {!pieces ? (
        <form onSubmit={findOrder} className="mt-10 space-y-5">
          <label className="block text-sm text-paper">
            {t('verifyPurchase.orderNumber')}
            <input
              required
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder={t('verifyPurchase.orderNumberPlaceholder')}
              autoCapitalize="characters"
              className={`${field} mt-2 uppercase`}
            />
          </label>
          <label className="block text-sm text-paper">
            {t('verifyPurchase.orderEmail')}
            <input
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('product.emailPlaceholder')}
              className={`${field} mt-2`}
            />
          </label>
          {error && <p role="alert" className="text-sm text-[#D98A72]">{error}</p>}
          <button type="submit" disabled={busy} className={button}>
            {t(busy ? 'verifyPurchase.checking' : 'reviews.findOrder')}
          </button>
        </form>
      ) : left.length === 0 ? (
        <div className="mt-8">
          {!thanks && <p className="text-base text-paper/80">{t('reviews.nothingLeft')}</p>}
          <LL to="/shop" className="inline-block mt-4 py-2 text-sm text-paper underline underline-offset-4">
            {t('nav.shop')}
          </LL>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-10 space-y-7" noValidate>
          <label className="block text-sm text-paper">
            {t('reviews.piece')}
            <select value={productId} onChange={(e) => setProductId(e.target.value)} className={`${field} mt-2 bg-black`}>
              {left.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {nameOf(p)}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm text-paper">{t('reviews.ratingLabel')}</legend>
            <div className="mt-2 flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className="relative flex-1 h-12 cursor-pointer">
                  <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                  <span className="flex h-full items-center justify-center border border-mist/50 text-base text-paper peer-checked:bg-paper peer-checked:text-black peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-paper">
                    {n}
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 flex justify-between text-sm text-mist">
              <span>{t('reviews.worst')}</span>
              <span>{t('reviews.best')}</span>
            </p>
          </fieldset>
          <label className="block text-sm text-paper">
            {t('reviews.fitLabel')}
            <select value={fit} onChange={(e) => setFit(e.target.value)} className={`${field} mt-2 bg-black`}>
              <option value="">{t('reviews.fitSkip')}</option>
              {FITS.map((f) => (
                <option key={f} value={f}>
                  {t(`reviews.fit.${f}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-paper">
            {t('reviews.bodyLabel')}
            <textarea rows={6} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} className={`${field} mt-2`} />
          </label>
          <label className="block text-sm text-paper">
            {t('reviews.authorLabel')}
            <input value={author} maxLength={40} autoComplete="nickname" onChange={(e) => setAuthor(e.target.value)} className={`${field} mt-2`} />
            <span className="mt-2 block text-sm text-mist">{t('reviews.authorHint')}</span>
          </label>
          {error && <p role="alert" className="text-sm text-[#D98A72]">{error}</p>}
          <button type="submit" disabled={busy} className={button}>
            {t(busy ? 'reviews.sending' : 'reviews.send')}
          </button>
        </form>
      )}
    </div>
  )
}
