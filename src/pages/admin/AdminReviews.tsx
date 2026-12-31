import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import type { Review } from '@/lib/reviews'

type Status = 'pending' | 'approved' | 'hidden'
interface AdminReview extends Review {
  productId: string
  status: Status
  orderNumber: string | null
}

const NAMES: Record<Status, string> = { pending: 'Waiting for you', approved: 'On the site', hidden: 'Hidden' }
const button = 'h-10 px-4 text-sm border border-mist/50 text-paper hover:border-paper'

export default function AdminReviews() {
  useDocumentMeta('Reviews — WITD Admin')
  const [reviews, setReviews] = useState<AdminReview[] | null>(null)
  const [names, setNames] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([adminApi.listReviews(), adminApi.listProducts()])
      .then(([r, p]) => {
        setReviews(r.reviews)
        setNames(Object.fromEntries(p.products.map((x: { id: string; name: string }) => [x.id, x.name])))
      })
      .catch((err) => setError(err.message))
  }, [])

  const act = async (work: Promise<unknown>, next: (list: AdminReview[]) => AdminReview[]) => {
    setError(null)
    try {
      await work
      setReviews((list) => list && next(list))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    }
  }
  const move = (id: string, status: Status) => act(adminApi.setReviewStatus(id, status), (list) => list.map((r) => (r.id === id ? { ...r, status } : r)))

  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl text-paper mb-2">Reviews</h1>
      <p className="text-sm text-mist mb-8">
        Only people with a paid order that has been shipped can write one. Nothing appears on the site until you approve it. Approve honest
        ones, the unhappy ones too: hiding a review because of its rating misleads shoppers and is against the law in many countries. Hide
        insults, spam and personal data.
      </p>
      {error && <p role="alert" className="text-sm text-[#D98A72] mb-4">{error}</p>}
      {!reviews ? (
        !error && <p className="text-sm text-mist">Loading…</p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-mist">Nobody has written one yet.</p>
      ) : (
        (['pending', 'approved', 'hidden'] as const).map((status) => {
          const list = reviews.filter((r) => r.status === status)
          return (
            list.length > 0 && (
              <section key={status} className="mb-10">
                <h2 className="text-base text-paper mb-3">
                  {NAMES[status]} ({list.length})
                </h2>
                <ul>
                  {list.map((r) => (
                    <li key={r.id} className="border-t border-line py-5">
                      <p className="text-sm text-paper">
                        {r.rating} / 5, {names[r.productId] ?? r.productId}
                      </p>
                      <p className="mt-1 text-sm text-mist">
                        {r.author}, {new Date(r.createdAt).toLocaleDateString()}, {r.color} {r.size}
                        {r.fit && `, fit: ${r.fit === 'true' ? 'true to size' : `runs ${r.fit}`}`}
                        {r.orderNumber && `, order ${r.orderNumber}`}
                      </p>
                      <p className="mt-3 text-base text-paper/85 whitespace-pre-line break-words">{r.body}</p>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {status !== 'approved' && (
                          <button type="button" onClick={() => move(r.id, 'approved')} className={button}>
                            Approve
                          </button>
                        )}
                        {status !== 'hidden' && (
                          <button type="button" onClick={() => move(r.id, 'hidden')} className={button}>
                            Hide
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            window.confirm('Delete this review for good? The buyer can then write a new one.') &&
                            act(adminApi.deleteReview(r.id), (all) => all.filter((x) => x.id !== r.id))
                          }
                          className="h-10 px-4 text-sm text-mist hover:text-paper"
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        })
      )}
    </div>
  )
}
