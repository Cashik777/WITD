import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface ContactRow {
  email: string
  createdAt: string
  unsubscribed: boolean
}

const th = 'text-left text-[10px] tracking-widest uppercase text-mist font-normal px-3 py-2 whitespace-nowrap'
const td = 'px-3 py-2 text-sm text-paper whitespace-nowrap'

// Reads straight from Resend's own Audience (see server/src/lib/email.ts,
// subscribeToNewsletter/listNewsletterContacts) — signups are never stored
// in our own database, so this is the only place to see who's subscribed.
export default function AdminNewsletter() {
  useDocumentMeta('Newsletter — WITD Admin')
  const [contacts, setContacts] = useState<ContactRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    adminApi
      .listNewsletter()
      .then((data) => setContacts(data.contacts))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const active = contacts.filter((c) => !c.unsubscribed)
  const sorted = [...contacts].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <div>
      <h1 className="font-display text-2xl text-paper mb-6">Newsletter</h1>

      {error && <p className="text-xs text-[#B5674F] mb-4">{error}</p>}

      {loading ? (
        <p className="text-sm text-mist">Loading…</p>
      ) : sorted.length === 0 ? (
        <p className="text-sm text-mist">No one has subscribed yet.</p>
      ) : (
        <>
          <p className="text-sm text-mist mb-4">
            {active.length} subscribed{contacts.length !== active.length ? ` · ${contacts.length - active.length} unsubscribed` : ''}
          </p>
          <div className="overflow-x-auto border border-line">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-line">
                  <th className={th}>Email</th>
                  <th className={th}>Subscribed</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {sorted.map((c) => (
                  <tr key={c.email}>
                    <td className={td}>{c.email}</td>
                    <td className={td}>{new Date(c.createdAt).toLocaleString()}</td>
                    <td className={td}>
                      {c.unsubscribed ? <span className="text-mist">Unsubscribed</span> : <span className="text-[#7B9B7E]">Subscribed</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
