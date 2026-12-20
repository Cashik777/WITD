import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface CustomerRow {
  id: string
  email: string
  createdAt: string
  emailVerified: boolean
  lastLoginAt: string | null
  verificationEmailStatus: 'sent' | 'delivered' | 'bounced' | 'complained' | 'failed' | null
  verificationEmailStatusAt: string | null
  hasOrdered: boolean
}

// Problem statuses bubble to the top (a bounced/failed verification email is
// exactly the thing an admin needs to notice and act on — resend, or fix a
// typo'd address), then unresolved ones, then everything that's fine.
const STATUS_RANK: Record<string, number> = {
  bounced: 0,
  complained: 0,
  failed: 0,
  sent: 1,
  delivered: 2,
}

function rankOf(c: CustomerRow) {
  if (c.emailVerified) return 3 // verified is the strongest "it worked" signal, regardless of status
  return STATUS_RANK[c.verificationEmailStatus ?? ''] ?? 1
}

function StatusBadge({ c }: { c: CustomerRow }) {
  if (c.emailVerified) {
    return <span className="text-[#7B9B7E]">Verified</span>
  }
  const status = c.verificationEmailStatus
  if (status === 'bounced' || status === 'complained' || status === 'failed') {
    const label = status === 'bounced' ? 'Bounced' : status === 'complained' ? 'Marked spam' : 'Send failed'
    return <span className="text-[#B5674F]">{label}</span>
  }
  if (status === 'delivered') return <span className="text-mist">Delivered, not verified yet</span>
  if (status === 'sent') return <span className="text-mist">Sent, awaiting delivery</span>
  return <span className="text-mist/50">—</span>
}

const th = 'text-left text-[10px] tracking-widest uppercase text-mist font-normal px-3 py-2 whitespace-nowrap'
const td = 'px-3 py-2 text-sm text-paper whitespace-nowrap'

export default function AdminCustomers() {
  useDocumentMeta('Customers — WITD Admin')
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [resendingId, setResendingId] = useState<string | null>(null)

  const load = () => {
    setLoading(true)
    setError(null)
    adminApi
      .listCustomers()
      .then((data) => setCustomers(data.customers))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const handleResend = async (id: string) => {
    setResendingId(id)
    setError(null)
    try {
      await adminApi.resendVerification(id)
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend the verification email.')
      setResendingId(null)
    }
  }

  const sorted = [...customers].sort((a, b) => {
    const rankDiff = rankOf(a) - rankOf(b)
    if (rankDiff !== 0) return rankDiff
    return b.createdAt.localeCompare(a.createdAt)
  })

  return (
    <div>
      <h1 className="font-display text-2xl text-paper mb-6">Customers</h1>

      {error && <p className="text-xs text-[#B5674F] mb-4">{error}</p>}

      {loading ? (
        <p className="text-sm text-mist">Loading…</p>
      ) : sorted.length === 0 ? (
        <p className="text-sm text-mist">No one has created an account yet.</p>
      ) : (
        <div className="overflow-x-auto border border-line">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Email</th>
                <th className={th}>Registered</th>
                <th className={th}>Verification Email</th>
                <th className={th}>Last Login</th>
                <th className={th}>Ordered</th>
                <th className={th}></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((c) => {
                const canResend = !c.emailVerified
                const isProblem = ['bounced', 'complained', 'failed'].includes(c.verificationEmailStatus ?? '')
                return (
                  <tr key={c.id} className={isProblem ? 'bg-[#B5674F]/5' : undefined}>
                    <td className={td}>{c.email}</td>
                    <td className={td}>{new Date(c.createdAt).toLocaleString()}</td>
                    <td className={td}>
                      <StatusBadge c={c} />
                    </td>
                    <td className={td}>{c.lastLoginAt ? new Date(c.lastLoginAt).toLocaleString() : '—'}</td>
                    <td className={td}>{c.hasOrdered ? 'Yes' : 'No'}</td>
                    <td className={td}>
                      {canResend && (
                        <button
                          onClick={() => handleResend(c.id)}
                          disabled={resendingId === c.id}
                          className="px-3 py-1.5 text-[11px] tracking-widest uppercase border border-mist/40 text-mist hover:text-paper hover:border-paper/60 transition-colors disabled:opacity-50"
                        >
                          {resendingId === c.id ? 'Sending…' : 'Resend'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
