import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { formatPrice } from '@/lib/format'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface AdminOrder {
  id: string
  orderNumber: string
  paymentStatus: string
  fulfillmentStatus: string
  customer: { email?: string }
  total: number
  currency: string
  createdAt: string
  trackingNumber: string | null
  trackingUrl: string | null
  items: { name: string; size: string; color: string; quantity: number }[]
  source: string
  campaign?: Record<string, string> | null
  duplicatePaymentIntentIds: string[]
}

// Matches server/src/lib/traffic.ts's KNOWN_SOURCES — kept in sync by hand
// since this is the only place that needs a human-readable label for them.
const SOURCE_LABELS: Record<string, string> = {
  ig: 'Instagram',
  tt: 'TikTok',
  yt: 'YouTube',
  fb: 'Facebook',
  th: 'Threads',
  pin: 'Pinterest',
  x: 'X',
  snap: 'Snapchat',
  dc: 'Discord',
  em: 'Email',
  google: 'Google',
  search: 'Search',
  direct: 'Direct',
  other: 'Other',
}

const FULFILLMENT_STATUSES = ['pending', 'submitted', 'in_production', 'shipped', 'delivered', 'cancelled', 'failed']
// A paid order with fulfillmentStatus 'failed' means the customer was
// charged but Printful rejected or never confirmed the print order (bad
// address, our card on file declined, a stale variant mapping, etc.) — see
// PrintfulProvider.createOrder. Nothing else pages anyone about this today,
// so this list is the only place it surfaces; it needs to be impossible to
// miss while scanning, not just plain text identical to every other status.
const NEEDS_ATTENTION = new Set(['failed'])

// A second, genuinely different Stripe payment_intent landing on an order
// that's already paid (see routes/webhooks.ts) — never auto-refunded, so
// this is the only place it surfaces; an admin has to notice it here and
// decide whether/how to refund manually.
function needsAttention(o: AdminOrder): boolean {
  return NEEDS_ATTENTION.has(o.fulfillmentStatus) || o.duplicatePaymentIntentIds.length > 0
}

// Tabs across the top of the order list — each is just a filter predicate
// over the same `orders` array, so switching tabs never refetches anything.
// Covers both axes admins actually think in: payment (paid/unpaid) and
// fulfillment stage (not yet sent to the printer / currently being made or
// shipped / finished or dead-ended) — plus "All" and the attention flag.
const ORDER_TABS: { key: string; label: string; filter: (o: AdminOrder) => boolean }[] = [
  { key: 'all', label: 'All', filter: () => true },
  { key: 'attention', label: 'Needs Attention', filter: needsAttention },
  { key: 'unpaid', label: 'Unpaid', filter: (o) => o.paymentStatus !== 'paid' },
  { key: 'paid', label: 'Paid', filter: (o) => o.paymentStatus === 'paid' },
  { key: 'unprocessed', label: 'Unprocessed', filter: (o) => o.fulfillmentStatus === 'pending' },
  { key: 'processing', label: 'In Processing', filter: (o) => ['submitted', 'in_production'].includes(o.fulfillmentStatus) },
  { key: 'processed', label: 'Processed', filter: (o) => ['shipped', 'delivered'].includes(o.fulfillmentStatus) },
  { key: 'cancelled', label: 'Cancelled', filter: (o) => ['cancelled', 'failed'].includes(o.fulfillmentStatus) },
]

const input = 'w-full bg-transparent border border-mist/50 focus:border-paper px-3 py-2 text-xs text-paper placeholder:text-mist outline-none transition-colors'

// Manual fallback for fulfillment status / tracking — the Printful webhook
// fills this in automatically, but this covers Printify orders (no webhook
// wired up yet), a missed webhook delivery, or correcting a mistake.
function EditOrderForm({ order, onSaved }: { order: AdminOrder; onSaved: (updated: AdminOrder) => void }) {
  const [fulfillmentStatus, setFulfillmentStatus] = useState(order.fulfillmentStatus)
  const [trackingNumber, setTrackingNumber] = useState(order.trackingNumber ?? '')
  const [trackingUrl, setTrackingUrl] = useState(order.trackingUrl ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const data = await adminApi.updateOrder(order.id, { fulfillmentStatus, trackingNumber, trackingUrl })
      onSaved(data.order)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mt-3 pt-3 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div>
        <label className="block text-[10px] tracking-widest uppercase text-mist mb-1">Fulfillment Status</label>
        <select value={fulfillmentStatus} onChange={(e) => setFulfillmentStatus(e.target.value)} className={input}>
          {FULFILLMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="block text-[10px] tracking-widest uppercase text-mist mb-1">Tracking Number</label>
        <input value={trackingNumber} onChange={(e) => setTrackingNumber(e.target.value)} className={input} />
      </div>
      <div>
        <label className="block text-[10px] tracking-widest uppercase text-mist mb-1">Tracking URL</label>
        <input value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} className={input} />
      </div>
      {error && <p className="sm:col-span-3 text-xs text-[#B5674F]">{error}</p>}
      <button
        onClick={handleSave}
        disabled={saving}
        className="sm:col-span-3 w-fit px-5 py-2 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors disabled:opacity-50"
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
    </div>
  )
}

export default function AdminOrders() {
  useDocumentMeta('Orders — WITD Admin')
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('all')

  useEffect(() => {
    adminApi
      .listOrders()
      .then((data) => setOrders(data.orders))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const handleSaved = (updated: AdminOrder) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)))
    setEditingId(null)
  }

  // Surface the problem orders at the top rather than relying on someone to
  // scroll through everything — a failed order can otherwise sit buried
  // under a page of normal ones.
  const sortedOrders = [...orders].sort((a, b) => Number(needsAttention(b)) - Number(needsAttention(a)))
  const activeFilter = ORDER_TABS.find((t) => t.key === activeTab)?.filter ?? (() => true)
  const visibleOrders = sortedOrders.filter(activeFilter)

  return (
    <div>
      <h1 className="font-display text-2xl text-paper mb-6">Orders</h1>

      {!loading && orders.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {ORDER_TABS.map((tab) => {
            const count = orders.filter(tab.filter).length
            const isActive = activeTab === tab.key
            const isAttentionTab = tab.key === 'attention' && count > 0
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={[
                  'px-3 py-1.5 text-[12px] tracking-widest uppercase border transition-colors',
                  isActive
                    ? isAttentionTab
                      ? 'bg-[#E05B4F] text-paper border-[#E05B4F]'
                      : 'bg-paper text-black border-paper'
                    : isAttentionTab
                      ? 'border-[#E05B4F]/60 text-[#E05B4F] hover:bg-[#E05B4F]/10'
                      : 'border-mist/40 text-mist hover:text-paper hover:border-paper/60',
                ].join(' ')}
              >
                {tab.label} · {count}
              </button>
            )
          })}
        </div>
      )}

      {error && <p className="text-xs text-[#B5674F] mb-4">{error}</p>}
      {loading ? (
        <p className="text-sm text-mist">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-mist">No orders yet.</p>
      ) : visibleOrders.length === 0 ? (
        <p className="text-sm text-mist">No orders in this view.</p>
      ) : (
        <div className="border border-line divide-y divide-line">
          {visibleOrders.map((o) => (
            <div key={o.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm text-paper">{o.orderNumber}</p>
                  <p className="text-xs text-mist">
                    {o.customer.email ?? 'no email'} · {new Date(o.createdAt).toLocaleString()} ·{' '}
                    {SOURCE_LABELS[o.source] ?? o.source}
                  </p>
                  {o.campaign && (
                    <p className="text-xs text-mist break-words">
                      {Object.entries(o.campaign).map(([tag, word]) => `${tag.slice(4)}: ${word}`).join(' · ')}
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-sm text-paper">{formatPrice(o.total, o.currency)}</p>
                  <p className="text-xs text-mist">
                    {o.paymentStatus} ·{' '}
                    <span className={NEEDS_ATTENTION.has(o.fulfillmentStatus) ? 'text-[#E05B4F] font-medium' : undefined}>
                      {o.fulfillmentStatus}
                      {NEEDS_ATTENTION.has(o.fulfillmentStatus) ? ' — needs attention' : ''}
                    </span>
                    {o.trackingNumber ? ` · ${o.trackingNumber}` : ''}
                  </p>
                </div>
              </div>
              {o.duplicatePaymentIntentIds.length > 0 && (
                <p className="mt-2 text-xs text-[#E05B4F] font-medium">
                  Duplicate payment — charged again on top of the original payment. Not refunded automatically; review
                  and refund manually in Stripe. Extra payment intent{o.duplicatePaymentIntentIds.length > 1 ? 's' : ''}:{' '}
                  {o.duplicatePaymentIntentIds.join(', ')}
                </p>
              )}
              <p className="mt-2 text-xs text-paper/60">
                {o.items.map((i) => `${i.name} (${i.color}/${i.size}) ×${i.quantity}`).join(', ')}
              </p>
              <button
                onClick={() => setEditingId(editingId === o.id ? null : o.id)}
                className="mt-2 text-[10px] tracking-widest uppercase text-paper/60 hover:text-paper underline underline-offset-4"
              >
                {editingId === o.id ? 'Cancel' : 'Edit Fulfillment'}
              </button>
              {editingId === o.id && <EditOrderForm order={o} onSaved={handleSaved} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
