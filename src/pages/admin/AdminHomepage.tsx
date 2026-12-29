import { useEffect, useState } from 'react'
import { adminApi } from '@/lib/adminApi'
import type { Merchandising } from '@/lib/merchandising'
import { HERO_MEDIA } from '@/data/hero'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface ProductOption {
  id: string
  slug: string
  name: string
}

type ListKey = 'newDrop' | 'featured' | 'catalogOrder' | 'bestsellers' | 'backFirst'

const LISTS: { key: ListKey; title: string; hint: string }[] = [
  {
    key: 'newDrop',
    title: 'New Drop',
    hint: 'The four pieces at the top of the homepage. Leave empty to show the most recently added ones.',
  },
  {
    key: 'featured',
    title: 'Featured Pieces',
    hint: 'The first one is shown large. Pieces already in New Drop are skipped, so list a few more than you need.',
  },
  {
    key: 'catalogOrder',
    title: 'Shop order',
    hint: 'These come first in the shop, in this order. Everything else follows, newest first.',
  },
  {
    key: 'bestsellers',
    title: 'Bestsellers',
    hint: 'Only pieces listed here carry the Bestseller label. The number next to each is how many were actually paid for.',
  },
  {
    key: 'backFirst',
    title: 'Show the back first',
    hint: 'For pieces whose artwork is on the back: their cards open on the back photo.',
  },
]

const input = 'bg-black border border-mist/50 focus:border-paper px-3 h-11 text-sm text-paper outline-none'

export default function AdminHomepage() {
  useDocumentMeta('Homepage — WITD Admin')
  const [value, setValue] = useState<Merchandising | null>(null)
  const [products, setProducts] = useState<ProductOption[]>([])
  const [sold, setSold] = useState<Record<string, number>>({})
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([adminApi.getMerchandising(), adminApi.listProducts()])
      .then(([m, p]) => {
        setValue(m.merchandising)
        setSold(m.unitsSold)
        setProducts([...p.products].sort((a: ProductOption, b: ProductOption) => a.name.localeCompare(b.name)))
      })
      .catch((err) => setError(err.message))
  }, [])

  if (!value) return <p className="text-sm text-mist">{error ?? 'Loading…'}</p>

  const change = (patch: Partial<Merchandising>) => {
    setValue({ ...value, ...patch })
    setStatus('idle')
  }
  const bySlug = new Map(products.map((p) => [p.slug, p]))
  const soldText = (p?: ProductOption) => (p ? `${sold[p.id] ?? 0} sold` : '')

  const move = (key: ListKey, from: number, to: number) => {
    const next = [...value[key]]
    next.splice(to, 0, ...next.splice(from, 1))
    change({ [key]: next })
  }

  const save = async () => {
    setStatus('saving')
    setError(null)
    try {
      const res = await adminApi.saveMerchandising(value)
      setValue(res.merchandising)
      setStatus('saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.')
      setStatus('idle')
    }
  }

  return (
    <div className="max-w-3xl pb-24">
      <h1 className="font-display text-2xl text-paper mb-2">Homepage</h1>
      <p className="text-sm text-mist mb-8">What the site shows first. Changes appear within a minute of saving.</p>

      <section className="mb-10 grid sm:grid-cols-2 gap-6">
        <label className="block">
          <span className="block text-sm text-paper mb-2">First screen</span>
          <select value={value.heroSlug} onChange={(e) => change({ heroSlug: e.target.value })} className={`${input} w-full`}>
            {products.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
          <span className="block mt-2 text-xs text-mist">
            {HERO_MEDIA[value.heroSlug]
              ? 'This piece has a cut-out photo made for the first screen.'
              : 'No cut-out exists for this piece yet, so its normal photo is shown with softened edges.'}
          </span>
        </label>
        <label className="block">
          <span className="block text-sm text-paper mb-2">Days a piece stays “New”</span>
          <input
            type="number"
            min={0}
            max={365}
            value={value.newWindowDays}
            onChange={(e) => change({ newWindowDays: Math.max(0, Math.min(365, Math.round(Number(e.target.value) || 0))) })}
            className={`${input} w-32`}
          />
          <span className="block mt-2 text-xs text-mist">Counted from the day the piece was added. 0 turns the label off.</span>
        </label>
      </section>

      {LISTS.map(({ key, title, hint }) => (
        <section key={key} className="mb-10 border-t border-line pt-6">
          <h2 className="text-base text-paper">{title}</h2>
          <p className="mt-1 mb-4 text-xs text-mist">{hint}</p>
          <ol className="border-t border-line">
            {value[key].map((slug, i) => {
              const p = bySlug.get(slug)
              const name = p?.name ?? slug
              return (
                <li key={slug} className="flex items-center gap-2 border-b border-line py-1 text-sm text-paper">
                  <span className="flex-1 min-w-0 truncate">
                    {name}
                    {!p && <span className="text-mist"> (no longer in the catalog)</span>}
                  </span>
                  {key === 'bestsellers' && <span className="text-xs text-mist">{soldText(p)}</span>}
                  <button type="button" disabled={i === 0} onClick={() => move(key, i, i - 1)} aria-label={`Move ${name} up`} className="w-9 h-9 disabled:opacity-20">
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={i === value[key].length - 1}
                    onClick={() => move(key, i, i + 1)}
                    aria-label={`Move ${name} down`}
                    className="w-9 h-9 disabled:opacity-20"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => change({ [key]: value[key].filter((s) => s !== slug) })}
                    aria-label={`Remove ${name}`}
                    className="w-9 h-9 text-mist hover:text-paper"
                  >
                    ×
                  </button>
                </li>
              )
            })}
          </ol>
          <select
            value=""
            aria-label={`Add a piece to ${title}`}
            onChange={(e) => e.target.value && change({ [key]: [...value[key], e.target.value] })}
            className={`${input} mt-3 w-full sm:w-80`}
          >
            <option value="">Add a piece…</option>
            {products
              .filter((p) => !value[key].includes(p.slug))
              .map((p) => (
                <option key={p.slug} value={p.slug}>
                  {p.name}
                  {key === 'bestsellers' ? ` (${soldText(p)})` : ''}
                </option>
              ))}
          </select>
        </section>
      ))}

      <div className="fixed inset-x-0 bottom-0 bg-black border-t border-line">
        <div className="max-w-content mx-auto px-4 sm:px-5 md:px-8 py-3 flex items-center gap-4">
          <button
            type="button"
            onClick={save}
            disabled={status === 'saving'}
            className="px-8 h-11 bg-paper text-black text-xs tracking-widest uppercase disabled:opacity-50"
          >
            {status === 'saving' ? 'Saving…' : 'Save'}
          </button>
          <p role="status" className="text-sm text-paper/80">
            {status === 'saved' ? 'Saved.' : ''}
            {error && <span className="text-[#D98A72]">{error}</span>}
          </p>
        </div>
      </div>
    </div>
  )
}
