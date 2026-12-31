import { useEffect, useState } from 'react'
import { averageRating, type Review } from '@/lib/reviews'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { useLocale } from '@/hooks/useLocale'
import { sizeLabel } from '@/lib/sizeLabel'
import { LL } from './LL'

const FIRST = 4

export function Reviews({ productId }: { productId: string }) {
  const { t, locale } = useLocale()
  const { colorLabel } = useFilterLabels()
  const [reviews, setReviews] = useState<Review[]>([])
  const [all, setAll] = useState(false)

  useEffect(() => {
    let current = true
    setReviews([])
    setAll(false)
    fetch(`/api/reviews/${encodeURIComponent(productId)}`)
      .then((res) => (res.ok ? res.json() : { reviews: [] }))
      .then((data) => current && setReviews(data.reviews ?? []))
      // Without them the page says what it says when there are none.
      .catch(() => {})
    return () => {
      current = false
    }
  }, [productId])

  const write = (
    <LL to="/review" className="inline-block py-2 text-sm text-paper underline underline-offset-4 hover:text-paper/70">
      {t('reviews.write')}
    </LL>
  )

  // Nothing to show yet is one honest line, not an empty section on every page.
  if (reviews.length === 0) {
    return (
      <div className="mt-16 border-t border-line pt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-1">
        <p className="text-sm text-paper/75">{t('reviews.noReviews')}</p>
        {write}
      </div>
    )
  }

  return (
    <section className="mt-20 border-t border-line pt-10" aria-labelledby="reviews-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
        <h2 id="reviews-title" className="font-display text-2xl md:text-3xl text-paper">
          {t('reviews.title')}
        </h2>
        <p className="text-base text-paper/85">
          {t(reviews.length === 1 ? 'reviews.summary' : 'reviews.summary_plural', {
            average: new Intl.NumberFormat(locale).format(averageRating(reviews)),
            count: reviews.length,
          })}
        </p>
      </div>
      <ul className="mt-8 grid md:grid-cols-2 gap-x-14">
        {(all ? reviews : reviews.slice(0, FIRST)).map((r) => (
          <li key={r.id} className="border-t border-line py-6">
            <p className="flex justify-between gap-4 text-base text-paper">
              <span className="min-w-0 break-words">{r.author}</span>
              <span className="shrink-0">{t('reviews.rating', { rating: r.rating })}</span>
            </p>
            <p className="mt-1 text-sm text-mist">
              {[
                new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(r.createdAt)),
                r.color && colorLabel(r.color),
                r.size && t('reviews.size', { size: sizeLabel(r.size, t) }),
                r.fit && t(`reviews.fit.${r.fit}`),
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
            <p className="mt-3 text-base text-paper/85 leading-relaxed whitespace-pre-line break-words">{r.body}</p>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-x-8 border-t border-line pt-4">
        {reviews.length > FIRST && !all && (
          <button type="button" onClick={() => setAll(true)} className="py-2 text-sm text-paper underline underline-offset-4 hover:text-paper/70">
            {t('reviews.showAll', { count: reviews.length })}
          </button>
        )}
        {write}
      </div>
    </section>
  )
}
