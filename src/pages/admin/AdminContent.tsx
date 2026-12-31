import { useEffect, useState, type ReactNode } from 'react'
import { adminApi } from '@/lib/adminApi'
import type { CommunityState, Drop, Label, LocalText, MediaKind, Merchandising } from '@/lib/merchandising'
import { productImage } from '@/lib/productImage'
import { THEMES } from '@/lib/themes'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'

interface ProductOption {
  id: string
  slug: string
  name: string
  colors: string[]
}

const LABELS: { id: Label; name: string }[] = [
  { id: 'founders_choice', name: "Founder's Choice" },
  { id: 'signature', name: 'Signature' },
  { id: 'featured', name: 'Featured' },
]
const COMMUNITY: { id: CommunityState; name: string; hint: string }[] = [
  { id: 'soon', name: 'Coming soon', hint: 'Says the space is being built. Nothing to sign up for.' },
  { id: 'waitlist', name: 'Waitlist', hint: 'The same, and people can leave their email. They join the newsletter list.' },
  { id: 'live', name: 'Open', hint: 'Invites owners to enter with their order number. Switch to this only once Discord is ready.' },
]
const MEDIA: { id: MediaKind; name: string }[] = [
  { id: 'side', name: 'From the side' },
  { id: 'fabric', name: 'Fabric up close' },
  { id: 'label', name: 'Embroidery or label' },
  { id: 'packaging', name: 'Packaging' },
]
const LANGUAGES = [
  ['en', 'English'],
  ['fr', 'French'],
  ['de', 'German'],
  ['es', 'Spanish'],
] as const

const input = 'bg-black border border-mist/50 focus:border-paper px-3 h-11 text-sm text-paper outline-none'
const area = 'w-full bg-black border border-mist/50 focus:border-paper px-3 py-2 text-sm text-paper outline-none'
const small = 'h-9 px-3 text-sm text-mist hover:text-paper'

const slugOf = (title: string) =>
  title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="mb-10 border-t border-line pt-6">
      <h2 className="text-base text-paper">{title}</h2>
      <p className="mt-1 mb-4 text-sm text-mist">{hint}</p>
      {children}
    </section>
  )
}

function LocalTextField({ label, value, onChange }: { label: string; value: LocalText; onChange: (v: LocalText) => void }) {
  return (
    <div className="grid gap-3">
      {LANGUAGES.map(([code, name]) => (
        <label key={code} className="block text-sm text-paper">
          {label}, {name}
          <textarea
            rows={code === 'en' ? 5 : 3}
            value={value[code] ?? ''}
            placeholder={code === 'en' ? '' : 'Empty: the English text is shown'}
            onChange={(e) => onChange({ ...value, [code]: e.target.value })}
            className={`${area} mt-1`}
          />
        </label>
      ))}
    </div>
  )
}

function PieceList({ label, value, products, onChange }: { label: string; value: string[]; products: ProductOption[]; onChange: (v: string[]) => void }) {
  return (
    <div>
      <p className="text-sm text-paper">{label}</p>
      <ul>
        {value.map((slug, i) => {
          const name = products.find((p) => p.slug === slug)?.name ?? `${slug} (no longer in the catalog)`
          return (
            <li key={slug} className="flex items-center border-b border-line text-sm text-paper">
              <span className="flex-1 min-w-0 truncate">{name}</span>
              <button
                type="button"
                disabled={i === 0}
                aria-label={`Move ${name} up`}
                onClick={() => onChange(value.map((s, k) => (k === i - 1 ? slug : k === i ? value[i - 1] : s)))}
                className={`${small} disabled:opacity-20`}
              >
                ↑
              </button>
              <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(value.filter((s) => s !== slug))} className={small}>
                ×
              </button>
            </li>
          )
        })}
      </ul>
      <select value="" aria-label={`Add to: ${label}`} onChange={(e) => e.target.value && onChange([...value, e.target.value])} className={`${input} mt-2 w-full sm:w-80`}>
        <option value="">Add a piece…</option>
        {products
          .filter((p) => !value.includes(p.slug))
          .map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
      </select>
    </div>
  )
}

function UploadButton({ label, video = false, onDone }: { label: string; video?: boolean; onDone: (base: string) => void }) {
  const [state, setState] = useState('')
  return (
    <label className="inline-flex items-center gap-3 text-sm text-paper">
      <span className="h-11 px-4 inline-flex items-center border border-mist/50 hover:border-paper cursor-pointer focus-within:border-paper">
        {label}
        <input
          type="file"
          accept={video ? 'video/mp4,video/webm' : 'image/*'}
          className="sr-only"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setState('Uploading…')
            try {
              const { url } = await (video ? adminApi.uploadVideo(file) : adminApi.uploadImage(file))
              onDone(url)
              setState('')
            } catch (err) {
              setState(err instanceof Error ? err.message : 'Could not upload.')
            }
          }}
        />
      </span>
      <span role="status">{state}</span>
    </label>
  )
}

function DropEditor({ drop, products, onChange, onRemove }: { drop: Drop; products: ProductOption[]; onChange: (d: Drop) => void; onRemove: () => void }) {
  const set = (patch: Partial<Drop>) => onChange({ ...drop, ...patch })
  return (
    <details open={!drop.published} className="border border-line mb-4">
      <summary className="px-4 py-3 text-sm text-paper cursor-pointer">
        {drop.title || 'Untitled drop'} <span className="text-mist">({drop.published ? 'published' : 'draft, only you see it'})</span>
      </summary>
      <div className="p-4 grid gap-5">
        <div className="grid sm:grid-cols-3 gap-3">
          <label className="text-sm text-paper">
            Title
            <input
              value={drop.title}
              maxLength={120}
              // The address follows the title until the drop is out, then stays:
              // links people already have must keep working.
              onChange={(e) => set({ title: e.target.value, ...(!drop.published && { slug: slugOf(e.target.value) || drop.slug }) })}
              className={`${input} mt-1 w-full`}
            />
          </label>
          <label className="text-sm text-paper">
            Number, such as 001
            <input value={drop.number} maxLength={12} onChange={(e) => set({ number: e.target.value })} className={`${input} mt-1 w-full`} />
          </label>
          <label className="text-sm text-paper">
            Date
            <input type="date" value={drop.date} onChange={(e) => set({ date: e.target.value })} className={`${input} mt-1 w-full`} />
          </label>
        </div>
        <p className="text-sm text-mist">Address: /new-drop/{drop.slug}</p>
        <LocalTextField label="Manifesto" value={drop.manifesto} onChange={(manifesto) => set({ manifesto })} />
        <PieceList label="Pieces. The first one is shown large." value={drop.products} products={products} onChange={(list) => set({ products: list })} />
        <fieldset>
          <legend className="text-sm text-paper mb-2">Ideas behind it. Leave empty to take them from the pieces.</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {THEMES.map((id) => (
              <label key={id} className="flex items-center gap-2 text-sm text-paper py-1">
                <input
                  type="checkbox"
                  checked={drop.themes.includes(id)}
                  onChange={(e) => set({ themes: e.target.checked ? [...drop.themes, id] : drop.themes.filter((x) => x !== id) })}
                />
                {id}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <p className="text-sm text-paper mb-2">Photos of the drop. Portrait photos (4:5) fit without cropping.</p>
          <ul className="flex flex-wrap gap-3 mb-3">
            {drop.photos.map((base) => (
              <li key={base}>
                <img src={productImage(base, 400, 500)} alt="" className="w-24 aspect-[4/5] object-cover" />
                <button type="button" onClick={() => set({ photos: drop.photos.filter((b) => b !== base) })} className={small}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <UploadButton label="Add a photo" onDone={(base) => set({ photos: [...drop.photos, base] })} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-sm text-paper">
            <input type="checkbox" checked={drop.published} onChange={(e) => set({ published: e.target.checked })} />
            Published: visible to everyone after saving
          </label>
          <button type="button" onClick={onRemove} className={small}>
            Delete this drop
          </button>
        </div>
      </div>
    </details>
  )
}

function MediaEditor({
  value,
  products,
  update,
}: {
  value: Merchandising
  products: ProductOption[]
  update: (next: (v: Merchandising) => Partial<Merchandising>) => void
}) {
  const [product, setProduct] = useState('')
  const [kind, setKind] = useState<MediaKind>('fabric')
  const add = (type: MediaKind) => (url: string) => update((v) => ({ media: [...v.media, { product, kind: type, url }] }))
  return (
    <>
      <ul className="mb-4">
        {value.media.map((m) => (
          <li key={m.url} className="flex items-center gap-4 border-b border-line py-2 text-sm text-paper">
            {m.kind === 'video' ? (
              <video src={m.url} muted preload="metadata" className="w-12 aspect-[4/5] object-cover bg-ink" />
            ) : (
              <img src={productImage(m.url, 96, 120)} alt="" className="w-12 aspect-[4/5] object-cover" />
            )}
            <span className="flex-1 min-w-0">
              {products.find((p) => p.slug === m.product)?.name ?? m.product}, {MEDIA.find((k) => k.id === m.kind)?.name.toLowerCase() ?? 'video'}
            </span>
            <button type="button" onClick={() => update((v) => ({ media: v.media.filter((x) => x !== m) }))} className={small}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <select aria-label="Piece" value={product} onChange={(e) => setProduct(e.target.value)} className={input}>
          <option value="">Choose a piece…</option>
          {products.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
        </select>
        {product && (
          <>
            <select aria-label="What the photo shows" value={kind} onChange={(e) => setKind(e.target.value as MediaKind)} className={input}>
              {MEDIA.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
            <UploadButton label="Add this photo" onDone={add(kind)} />
            <UploadButton label="Add a video" video onDone={add('video')} />
          </>
        )}
      </div>
    </>
  )
}

export default function AdminContent() {
  useDocumentMeta('Content — WITD Admin')
  const [value, setValue] = useState<Merchandising | null>(null)
  const [products, setProducts] = useState<ProductOption[]>([])
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([adminApi.getMerchandising(), adminApi.listProducts()])
      .then(([m, p]) => {
        setValue(m.merchandising)
        setProducts([...p.products].sort((a: ProductOption, b: ProductOption) => a.name.localeCompare(b.name)))
      })
      .catch((err) => setError(err.message))
  }, [])

  if (!value) return <p className="text-sm text-mist">{error ?? 'Loading…'}</p>

  // For photos that arrive after a later edit: always starts from the newest state.
  const update = (next: (v: Merchandising) => Partial<Merchandising>) => {
    setValue((v) => v && { ...v, ...next(v) })
    setStatus('idle')
  }
  const change = (patch: Partial<Merchandising>) => update(() => patch)
  const setKey = <T,>(map: Record<string, T>, key: string, item: T | undefined) => {
    const next = { ...map }
    if (item === undefined) delete next[key]
    else next[key] = item
    return next
  }

  const save = async () => {
    setError(null)
    if (value.drops.some((d) => !d.title.trim())) return setError('Every drop needs a title.')
    if (new Set(value.drops.map((d) => d.slug)).size < value.drops.length) return setError('Two drops share one address. Change a title.')
    setStatus('saving')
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
      <h1 className="font-display text-2xl text-paper mb-2">Content</h1>
      <p className="text-sm text-mist mb-8">Drops, colors, labels and texts. Changes appear within a minute of saving.</p>

      <Section
        title="Drops"
        hint="Each drop gets its own page. The first published one is what “New Drop” opens; while there is none, that page shows the newest pieces."
      >
        {value.drops.map((drop, i) => (
          <DropEditor
            key={i}
            drop={drop}
            products={products}
            onChange={(d) => update((v) => ({ drops: v.drops.map((o, k) => (k === i ? d : o)) }))}
            onRemove={() => window.confirm(`Delete the drop “${drop.title}”?`) && update((v) => ({ drops: v.drops.filter((_, k) => k !== i) }))}
          />
        ))}
        <button
          type="button"
          onClick={() =>
            update((v) => ({
              drops: [
                { slug: `drop-${Date.now()}`, number: '', title: '', date: '', manifesto: {}, products: [], themes: [], photos: [], published: false },
                ...v.drops,
              ],
            }))
          }
          className="h-11 px-4 border border-mist/50 text-sm text-paper hover:border-paper"
        >
          Start a new drop
        </button>
      </Section>

      <Section title="Color and label of each piece" hint="The color a piece is first shown in, and an optional mark on its card. Without a choice, its first color is used.">
        <ul className="border-t border-line">
          {products.map((p) => (
            <li key={p.slug} className="grid grid-cols-2 sm:grid-cols-[1fr_12rem_11rem] gap-2 items-center border-b border-line py-2">
              <span className="col-span-2 sm:col-span-1 text-sm text-paper truncate">{p.name}</span>
              <select
                aria-label={`First color of ${p.name}`}
                value={value.featuredColors[p.slug] ?? ''}
                onChange={(e) => change({ featuredColors: setKey(value.featuredColors, p.slug, e.target.value || undefined) })}
                className={input}
              >
                <option value="">{p.colors[0] ?? 'No colors'}</option>
                {p.colors.slice(1).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <select
                aria-label={`Label of ${p.name}`}
                value={value.labels[p.slug] ?? ''}
                onChange={(e) => change({ labels: setKey(value.labels, p.slug, (e.target.value || undefined) as Label | undefined) })}
                className={input}
              >
                <option value="">No label</option>
                {LABELS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Collections" hint="They appear in the shop's filter once they hold a piece. Heavyweight and Embroidered fill themselves from the garment's specifications.">
        <div className="grid gap-6">
          <PieceList
            label="Essentials"
            value={value.collections.essentials}
            products={products}
            onChange={(essentials) => change({ collections: { ...value.collections, essentials } })}
          />
          <PieceList
            label="Signature"
            value={value.collections.signature}
            products={products}
            onChange={(signature) => change({ collections: { ...value.collections, signature } })}
          />
        </div>
      </Section>

      <Section title="Community" hint="What the community page and the homepage say about it.">
        <fieldset className="grid gap-3">
          <legend className="sr-only">Community</legend>
          {COMMUNITY.map((c) => (
            <label key={c.id} className="flex gap-3 text-sm text-paper">
              <input type="radio" name="community" checked={value.community === c.id} onChange={() => change({ community: c.id })} />
              <span>
                {c.name}
                <span className="block text-mist">{c.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="mt-6 grid gap-4">
          <label className="text-sm text-paper">
            Days after an order during which it opens the community. 0 means always.
            <input
              type="number"
              min={0}
              max={3650}
              value={value.communityAccess.days}
              onChange={(e) => change({ communityAccess: { ...value.communityAccess, days: Math.max(0, Math.floor(Number(e.target.value))) } })}
              className={`${input} mt-1 block w-32`}
            />
          </label>
          <label className="flex gap-3 text-sm text-paper">
            <input
              type="checkbox"
              checked={value.communityAccess.endsWithRefund}
              onChange={(e) => change({ communityAccess: { ...value.communityAccess, endsWithRefund: e.target.checked } })}
            />
            <span>
              Take the access back after a full refund
              <span className="block text-mist">Removes the Discord role, unless another paid order of theirs still counts.</span>
            </span>
          </label>
        </div>
      </Section>

      <Section
        title="More views and videos of a piece"
        hint="They join the photos on the piece's page: a side view, the fabric, the embroidery, the packaging, a short video (MP4, up to 20 MB, best in 4:5). Only what you really have."
      >
        <MediaEditor value={value} products={products} update={update} />
      </Section>

      <Section title="Worn in the real world" hint="Photos from customers, on the homepage. Only with their permission. The section is hidden while it is empty.">
        <ul className="grid gap-4 mb-4">
          {value.gallery.map((g, i) => {
            const edit = (patch: Partial<typeof g>) => update((v) => ({ gallery: v.gallery.map((o, k) => (k === i ? { ...o, ...patch } : o)) }))
            return (
              <li key={g.photo} className="flex gap-4">
                <img src={productImage(g.photo, 400, 500)} alt="" className="w-20 aspect-[4/5] object-cover shrink-0" />
                <div className="grid gap-2 flex-1 min-w-0">
                  <input aria-label="Name or handle" placeholder="Name or handle" maxLength={60} value={g.name} onChange={(e) => edit({ name: e.target.value })} className={input} />
                  <select aria-label="Piece in the photo" value={g.product} onChange={(e) => edit({ product: e.target.value })} className={input}>
                    <option value="">No link to a piece</option>
                    {products.map((p) => (
                      <option key={p.slug} value={p.slug}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => update((v) => ({ gallery: v.gallery.filter((_, k) => k !== i) }))} className={`${small} justify-self-start`}>
                    Remove
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
        <UploadButton label="Add a photo" onDone={(photo) => update((v) => ({ gallery: [...v.gallery, { photo, name: '', product: '' }] }))} />
      </Section>

      <Section title="Where it began" hint="Your own story on the About page. The section is hidden while the English text is empty.">
        <LocalTextField label="Text" value={value.origin} onChange={(origin) => change({ origin })} />
      </Section>

      <div className="fixed inset-x-0 bottom-0 bg-black border-t border-line z-10">
        <div className="max-w-content mx-auto px-4 sm:px-5 md:px-8 py-3 flex items-center gap-4">
          <button type="button" onClick={save} disabled={status === 'saving'} className="px-8 h-11 bg-paper text-black text-xs tracking-widest uppercase disabled:opacity-50">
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
