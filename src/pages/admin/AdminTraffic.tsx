import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import { formatPrice } from '@/lib/format'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface SourceRow {
  source: string
  visits: number
  productViews: number
  addToCart: number
  checkoutStarted: number
  orders: number
  revenueCad: number
  revenueUsd: number
  revenueEur: number
}

interface ProductRow {
  productId: string
  source: string
  productViews: number
  addToCart: number
  orders: number
  revenueCad: number
  revenueUsd: number
  revenueEur: number
}

interface EventRow {
  event: string
  detail: string
  count: number
}

// Matches server/src/lib/traffic.ts's KNOWN_SOURCES.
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

const PERIODS: { key: string; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: 'all', label: 'All Time' },
]

// Revenue in different currencies is never added together into one number
// (see the feature's own privacy/accounting brief) — each nonzero currency
// gets its own line instead.
function RevenueCell({ cad, usd, eur }: { cad: number; usd: number; eur: number }) {
  const parts: string[] = []
  if (cad) parts.push(formatPrice(cad, 'CAD'))
  if (usd) parts.push(formatPrice(usd, 'USD'))
  if (eur) parts.push(formatPrice(eur, 'EUR'))
  if (parts.length === 0) return <span className="text-mist/50">—</span>
  return (
    <span>
      {parts.map((p) => (
        <span key={p} className="block whitespace-nowrap">
          {p}
        </span>
      ))}
    </span>
  )
}

const th = 'text-left text-[10px] tracking-widest uppercase text-mist font-normal px-3 py-2 whitespace-nowrap'
const td = 'px-3 py-2 text-sm text-paper whitespace-nowrap'

const EXCLUDE_INTERNAL_KEY = 'witd-admin:exclude-internal-traffic'

export default function AdminTraffic() {
  useDocumentMeta('Traffic — WITD Admin')
  const [period, setPeriod] = useState('7d')
  const [bySource, setBySource] = useState<SourceRow[]>([])
  const [byProduct, setByProduct] = useState<ProductRow[]>([])
  const [events, setEvents] = useState<EventRow[]>([])
  const [productNames, setProductNames] = useState<Record<string, string>>({})
  const [sourceFilter, setSourceFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Persisted locally (not per-admin-account — there's only one admin here)
  // so the choice sticks across visits instead of silently resetting to
  // "clean" every time and hiding that a toggle even exists.
  const [excludeInternal, setExcludeInternal] = useState(() => localStorage.getItem(EXCLUDE_INTERNAL_KEY) !== 'false')

  useEffect(() => {
    setLoading(true)
    setError(null)
    Promise.all([adminApi.getTraffic(period, excludeInternal), adminApi.listProducts()])
      .then(([traffic, products]) => {
        setBySource(traffic.bySource)
        setByProduct(traffic.byProduct)
        setEvents(traffic.events ?? [])
        setProductNames(Object.fromEntries(products.products.map((p: { id: string; name: string }) => [p.id, p.name])))
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [period, excludeInternal])

  const totalVisits = bySource.reduce((sum, r) => sum + r.visits, 0)
  const visibleProducts =
    sourceFilter === 'all' ? byProduct : byProduct.filter((r) => r.source === sourceFilter)
  // A product usually shows up once per source it was viewed from — merge
  // those rows together whenever "All" sources is selected, so the table
  // reads as "this product, totalled" instead of one row per channel.
  const mergedProducts =
    sourceFilter === 'all'
      ? Object.values(
          visibleProducts.reduce<Record<string, ProductRow>>((acc, r) => {
            const existing = acc[r.productId]
            if (existing) {
              existing.productViews += r.productViews
              existing.addToCart += r.addToCart
              existing.orders += r.orders
              existing.revenueCad += r.revenueCad
              existing.revenueUsd += r.revenueUsd
              existing.revenueEur += r.revenueEur
            } else {
              acc[r.productId] = { ...r }
            }
            return acc
          }, {})
        ).sort((a, b) => b.productViews - a.productViews)
      : visibleProducts

  return (
    <div>
      <h1 className="font-display text-2xl text-paper mb-6">Traffic</h1>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              onClick={() => setPeriod(p.key)}
              className={[
                'px-3 py-1.5 text-[11px] tracking-widest uppercase border transition-colors',
                period === p.key
                  ? 'bg-paper text-black border-paper'
                  : 'border-mist/40 text-mist hover:text-paper hover:border-paper/60',
              ].join(' ')}
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs text-paper/80 cursor-pointer">
          <input
            type="checkbox"
            checked={excludeInternal}
            onChange={(e) => {
              setExcludeInternal(e.target.checked)
              localStorage.setItem(EXCLUDE_INTERNAL_KEY, String(e.target.checked))
            }}
            className="w-4 h-4 accent-paper"
          />
          Exclude internal traffic
        </label>
      </div>
      <p className="mb-6 text-xs text-mist">
        Mark a browser as internal by visiting it once with <code>?internal=1</code> added to any URL.
      </p>

      {error && <p className="text-xs text-[#B5674F] mb-4">{error}</p>}
      {loading ? (
        <p className="text-sm text-mist">Loading…</p>
      ) : (
        <>
          <section className="mb-10">
            <h2 className="text-xs tracking-widest uppercase text-mist mb-3">By Source</h2>
            {bySource.length === 0 ? (
              <p className="text-sm text-mist">No traffic recorded yet for this period.</p>
            ) : (
              <div className="overflow-x-auto border border-line">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Source</th>
                      <th className={th}>Visits</th>
                      <th className={th}>Product Views</th>
                      <th className={th}>Add to Cart</th>
                      <th className={th}>Checkouts Started</th>
                      <th className={th}>Orders</th>
                      <th className={th}>Revenue</th>
                      <th className={th}>Conv. to Order</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {bySource.map((row) => (
                      <tr key={row.source}>
                        <td className={td}>{SOURCE_LABELS[row.source] ?? row.source}</td>
                        <td className={td}>{row.visits}</td>
                        <td className={td}>{row.productViews}</td>
                        <td className={td}>{row.addToCart}</td>
                        <td className={td}>{row.checkoutStarted}</td>
                        <td className={td}>{row.orders}</td>
                        <td className={td}>
                          <RevenueCell cad={row.revenueCad} usd={row.revenueUsd} eur={row.revenueEur} />
                        </td>
                        <td className={td}>{row.visits > 0 ? `${((row.orders / row.visits) * 100).toFixed(1)}%` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {totalVisits > 0 && <p className="mt-2 text-xs text-mist">{totalVisits} total visits this period.</p>}
          </section>

          <section>
            <div className="flex items-center justify-between gap-4 mb-3 flex-wrap">
              <h2 className="text-xs tracking-widest uppercase text-mist">By Product</h2>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="bg-transparent border border-mist/50 focus:border-paper px-3 py-1.5 text-xs text-paper outline-none transition-colors"
              >
                <option value="all">All Sources</option>
                {Object.keys(SOURCE_LABELS).map((key) => (
                  <option key={key} value={key}>
                    {SOURCE_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
            {mergedProducts.length === 0 ? (
              <p className="text-sm text-mist">No product activity recorded yet for this filter.</p>
            ) : (
              <div className="overflow-x-auto border border-line">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Product</th>
                      {sourceFilter === 'all' && <th className={th}>Source</th>}
                      <th className={th}>Views</th>
                      <th className={th}>Add to Cart</th>
                      <th className={th}>Orders</th>
                      <th className={th}>Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {mergedProducts.map((row) => (
                      <tr key={`${row.productId}-${row.source}`}>
                        <td className={td}>{productNames[row.productId] ?? row.productId}</td>
                        {sourceFilter === 'all' && <td className={td}>{SOURCE_LABELS[row.source] ?? row.source}</td>}
                        <td className={td}>{row.productViews}</td>
                        <td className={td}>{row.addToCart}</td>
                        <td className={td}>{row.orders}</td>
                        <td className={td}>
                          <RevenueCell cad={row.revenueCad} usd={row.revenueUsd} eur={row.revenueEur} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mt-10">
            <h2 className="text-xs tracking-widest uppercase text-mist mb-3">What people do on the site</h2>
            {events.length === 0 ? (
              <p className="text-sm text-mist">Nothing recorded yet for this period.</p>
            ) : (
              <div className="overflow-x-auto border border-line max-w-2xl">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-line">
                      <th className={th}>Action</th>
                      <th className={th}>Detail</th>
                      <th className={th}>Times</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {events.map((row) => (
                      <tr key={`${row.event}:${row.detail}`}>
                        <td className={td}>{row.event.replace(/_/g, ' ')}</td>
                        <td className={td}>{row.detail || '—'}</td>
                        <td className={td}>{row.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
