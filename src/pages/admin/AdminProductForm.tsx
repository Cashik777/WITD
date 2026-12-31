import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { adminApi } from '@/lib/adminApi'
import type { Product } from '@/types/product'
import type { Category } from '@/types/category'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { productImage } from '@/lib/productImage'

const ALL_SIZES = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL', '5XL']
const AVAILABILITY: Product['availability'][] = ['in_stock', 'low_stock', 'sold_out', 'coming_soon']
const VISIBILITY: Product['visibility'][] = ['public', 'unlisted']
const PROVIDERS: Product['fulfillmentProvider'][] = ['printful', 'printify', 'mock']

interface FormState {
  name: string
  slug: string
  description: string
  idea: string
  price: number
  priceUSD: number | null
  priceEUR: number | null
  currency: Product['currency']
  category: string
  collection: string
  colors: string[]
  sizes: string[]
  availableSizes: string[]
  materials: string
  fit: string
  careInstructions: string
  sku: string
  tags: string[]
  featured: boolean
  new: boolean
  bestseller: boolean
  availability: Product['availability']
  visibility: Product['visibility']
  fulfillmentProvider: Product['fulfillmentProvider']
}

const emptyProduct: FormState = {
  name: '',
  slug: '',
  description: '',
  idea: '',
  price: 0,
  priceUSD: null,
  priceEUR: null,
  currency: 'CAD',
  category: '',
  collection: 'First Drop',
  colors: [],
  sizes: ALL_SIZES,
  availableSizes: [],
  materials: '',
  fit: '',
  careInstructions: '',
  sku: '',
  tags: [],
  featured: false,
  new: false,
  bestseller: false,
  availability: 'in_stock',
  visibility: 'public',
  fulfillmentProvider: 'mock',
}

export default function AdminProductForm() {
  const { id } = useParams<{ id: string }>()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  useDocumentMeta(isEdit ? 'Edit Product — WITD Admin' : 'New Product — WITD Admin')

  const [form, setForm] = useState(emptyProduct)
  const [colorsInput, setColorsInput] = useState('')
  const [tagsInput, setTagsInput] = useState('')
  const [categories, setCategories] = useState<Category[]>([])
  const [colorImages, setColorImages] = useState<Record<string, string[]>>({})
  const [uploadingKey, setUploadingKey] = useState<string | null>(null)
  const [draggingSlot, setDraggingSlot] = useState<{ color: string; index: number } | null>(null)
  const [dragOverKey, setDragOverKey] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const urlInputRef = useRef<HTMLInputElement>(null)

  // Colors are free-typed as a comma list; photo slots below are keyed by
  // the exact color string, so the slots only line up with the final
  // `colors` array once names here match what's typed above.
  const colorList = colorsInput.split(',').map((c) => c.trim()).filter(Boolean)

  useEffect(() => {
    adminApi.listCategories().then((data) => {
      const list = data.categories as Category[]
      setCategories(list)
      // Default a new product to the first available category rather than
      // leaving it blank — nothing downstream expects an empty category.
      if (!isEdit && list.length > 0) {
        setForm((f) => (f.category ? f : { ...f, category: list[0].name }))
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!isEdit) return
    adminApi.listProducts().then((data) => {
      const product = (data.products as Product[]).find((p) => p.id === id)
      if (!product) return
      setForm({
        name: product.name,
        slug: product.slug,
        description: product.description,
        idea: product.idea ?? '',
        price: product.price,
        priceUSD: product.priceUSD,
        priceEUR: product.priceEUR,
        currency: product.currency,
        category: product.category,
        collection: product.collection,
        colors: product.colors,
        sizes: product.sizes,
        availableSizes: product.availableSizes,
        materials: product.materials,
        fit: product.fit,
        careInstructions: product.careInstructions,
        sku: product.sku,
        tags: product.tags,
        featured: product.featured,
        new: product.new,
        bestseller: product.bestseller,
        availability: product.availability,
        visibility: product.visibility,
        fulfillmentProvider: product.fulfillmentProvider,
      })
      setColorsInput(product.colors.join(', '))
      setTagsInput(product.tags.join(', '))
      setColorImages(
        Object.fromEntries(Object.entries(product.imagesByColor).map(([color, imgs]) => [color, [...imgs]]))
      )
    })
  }, [id, isEdit])

  const toggleSize = (size: string) => {
    setForm((f) => ({
      ...f,
      availableSizes: f.availableSizes.includes(size)
        ? f.availableSizes.filter((s) => s !== size)
        : [...f.availableSizes, size],
    }))
  }

  // Every color always shows at least a Front + Back slot; beyond that,
  // the array only grows when "+" is clicked, so slotsFor() pads a
  // shorter/missing entry up to 2 purely for display.
  const slotsFor = (map: Record<string, string[]>, color: string): string[] => {
    const stored = map[color] ?? []
    return stored.length >= 2 ? stored : [...stored, ...Array(2 - stored.length).fill('')]
  }

  const getSlots = (color: string) => slotsFor(colorImages, color)

  const addSlot = (color: string) => {
    setColorImages((prev) => ({ ...prev, [color]: [...slotsFor(prev, color), ''] }))
  }

  const removeSlot = (color: string, index: number) => {
    setColorImages((prev) => ({ ...prev, [color]: slotsFor(prev, color).filter((_, i) => i !== index) }))
  }

  // The first two slots double as `images`/`hoverImage` on save (see
  // handleSubmit) — dragging a photo to reorder is how an admin picks which
  // upload is "front" vs "back" vs an extra angle, not just cosmetic.
  const reorderSlots = (color: string, fromIndex: number, toIndex: number) => {
    setColorImages((prev) => {
      const slots = [...slotsFor(prev, color)]
      const [moved] = slots.splice(fromIndex, 1)
      slots.splice(toIndex, 0, moved)
      return { ...prev, [color]: slots }
    })
  }

  const handleSlotUpload = async (color: string, index: number, file: File) => {
    const key = `${color}:${index}`
    setUploadingKey(key)
    setError(null)
    try {
      const { url } = await adminApi.uploadImage(file)
      setColorImages((prev) => {
        const slots = [...slotsFor(prev, color)]
        slots[index] = url
        return { ...prev, [color]: slots }
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.')
    } finally {
      setUploadingKey(null)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const colors = colorsInput.split(',').map((c) => c.trim()).filter(Boolean)
    const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean)
    const imagesByColor = Object.fromEntries(colors.map((c) => [c, getSlots(c).filter(Boolean)]))
    const images = colors.length > 0 ? imagesByColor[colors[0]] ?? [] : []
    const hoverImage = images[1] ?? ''
    const payload = { ...form, colors, tags, images, hoverImage, imagesByColor }

    try {
      if (isEdit) {
        await adminApi.updateProduct(id!, payload)
      } else {
        await adminApi.createProduct(payload)
      }
      navigate('/admin')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.')
    } finally {
      setSaving(false)
    }
  }

  const input = 'w-full bg-transparent border border-mist/50 focus:border-paper px-3 py-2.5 text-sm text-paper outline-none transition-colors'
  const label = 'block text-xs tracking-widest uppercase text-paper mb-1.5'

  return (
    <div className="max-w-2xl">
      <h1 className="font-display text-2xl text-paper mb-3">{isEdit ? 'Edit Product' : 'New Product'}</h1>
      {isEdit && form.slug && (
        <div className="flex items-center gap-2 mb-6">
            <input
              ref={urlInputRef}
              readOnly
              className="bg-transparent border border-mist/50 px-3 py-1.5 text-xs text-paper/70 outline-none w-64"
              value={`${window.location.origin}/product/${form.slug}`}
              onFocus={(e) => e.target.select()}
            />
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`${window.location.origin}/product/${form.slug}`)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1500)
                } catch {
                  // Clipboard permission can be denied (e.g. some embedded/
                  // automated contexts) — fall back to selecting the text so
                  // the person can still copy it with Ctrl+C themselves.
                  urlInputRef.current?.select()
                }
              }}
              className="px-3 py-1.5 text-[12px] tracking-widest uppercase border border-mist/40 text-mist hover:text-paper hover:border-paper/60 transition-colors whitespace-nowrap"
            >
              {copied ? 'Copied' : 'Copy'}
            </button>
            <a
              href={`/product/${form.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-[12px] tracking-widest uppercase bg-paper text-black hover:bg-white transition-colors whitespace-nowrap"
            >
              View
            </a>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={label}>Name</label>
            <input required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <label className={label}>Slug (blank = auto)</label>
            <input className={input} value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} />
          </div>
        </div>

        <div>
          <label className={label}>Description</label>
          <textarea className={input} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div>
          <label className={label}>The Idea (optional editorial blurb)</label>
          <textarea className={input} rows={2} value={form.idea} onChange={(e) => setForm({ ...form, idea: e.target.value })} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
          <div>
            <label className={label}>Price (CAD)</label>
            <input required type="number" min={0} step="0.01" className={input} value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} />
          </div>
          <div>
            <label className={label}>Price (USD)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="defaults to CAD"
              className={input}
              value={form.priceUSD ?? ''}
              onChange={(e) => setForm({ ...form, priceUSD: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={label}>Price (EUR)</label>
            <input
              type="number"
              min={0}
              step="0.01"
              placeholder="defaults to CAD"
              className={input}
              value={form.priceEUR ?? ''}
              onChange={(e) => setForm({ ...form, priceEUR: e.target.value === '' ? null : Number(e.target.value) })}
            />
          </div>
          <div>
            <label className={label}>Base Currency</label>
            <select className={input} value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as Product['currency'] })}>
              <option value="CAD">CAD</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
          <div>
            <label className={label}>SKU</label>
            <input className={input} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={label}>Category</label>
            <select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {categories
                .filter((c) => !c.parentId)
                .flatMap((group) => [
                  <option key={group.id} value={group.name}>{group.name}</option>,
                  ...categories
                    .filter((sub) => sub.parentId === group.id)
                    .map((sub) => (
                      <option key={sub.id} value={sub.name}>&nbsp;&nbsp;— {sub.name}</option>
                    )),
                ])}
            </select>
            <p className="mt-1.5 text-xs text-mist">
              Need a new one? Add it on the <a href="/admin/categories" className="underline underline-offset-4">Categories</a> page first.
            </p>
          </div>
          <div>
            <label className={label}>Collection</label>
            <input className={input} value={form.collection} onChange={(e) => setForm({ ...form, collection: e.target.value })} />
          </div>
        </div>

        <div>
          <label className={label}>Colors (comma-separated)</label>
          <input className={input} placeholder="Black, White, Dark Stone" value={colorsInput} onChange={(e) => setColorsInput(e.target.value)} />
        </div>

        <div>
          <label className={label}>Available Sizes</label>
          <div className="flex gap-2 flex-wrap">
            {ALL_SIZES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => toggleSize(s)}
                className={`px-3 py-1.5 text-xs border ${form.availableSizes.includes(s) ? 'bg-paper text-black border-paper' : 'border-mist/50 text-paper/70'}`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={label}>Materials</label>
            <input className={input} value={form.materials} onChange={(e) => setForm({ ...form, materials: e.target.value })} />
          </div>
          <div>
            <label className={label}>Fit</label>
            <input className={input} value={form.fit} onChange={(e) => setForm({ ...form, fit: e.target.value })} />
          </div>
        </div>
        <div>
          <label className={label}>Care Instructions</label>
          <input className={input} value={form.careInstructions} onChange={(e) => setForm({ ...form, careInstructions: e.target.value })} />
        </div>
        <div>
          <label className={label}>Tags (comma-separated)</label>
          <input className={input} value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={label}>Availability</label>
            <select className={input} value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value as Product['availability'] })}>
              {AVAILABILITY.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Visibility</label>
            <select className={input} value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value as Product['visibility'] })}>
              {VISIBILITY.map((v) => (
                <option key={v} value={v}>{v === 'public' ? 'Public' : 'Unlisted (early access)'}</option>
              ))}
            </select>
            {form.visibility === 'unlisted' && (
              <p className="mt-1 text-xs text-mist">
                Hidden from the shop, search, and related products. Only reachable by its direct product link —
                perfect for emailing early access before a public launch.
              </p>
            )}
          </div>
          <div>
            <label className={label}>Fulfillment Provider</label>
            <select className={input} value={form.fulfillmentProvider} onChange={(e) => setForm({ ...form, fulfillmentProvider: e.target.value as Product['fulfillmentProvider'] })}>
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex gap-6 flex-wrap">
          {(['featured', 'new', 'bestseller'] as const).map((flag) => (
            <label key={flag} className="flex items-center gap-2 text-sm text-paper/80 cursor-pointer">
              <input
                type="checkbox"
                checked={form[flag]}
                onChange={(e) => setForm({ ...form, [flag]: e.target.checked })}
                className="w-4 h-4 accent-paper"
              />
              {flag}
            </label>
          ))}
          <p className="basis-full text-xs text-mist">
            The storefront no longer reads these three boxes: “New” follows the date a piece was added, and featured pieces and
            bestsellers are chosen under Homepage. To add a piece to an idea, give it a tag such as “theme:freedom”.
          </p>
        </div>

        <div>
          <label className={label}>Product Photos</label>
          <p className="text-xs text-mist mb-3">
            Upload a front (required) and back (optional) photo for each color — type colors above first. Use + to
            add extra photos, × to remove any of them. Drag a photo onto another to reorder them — the first two
            slots are what show as the front/back everywhere on the site. Upload a transparent PNG (the same export
            Printful's mockup generator makes) — it gets flattened onto the brand's dark background and resized
            automatically.
          </p>
          {colorList.length === 0 ? (
            <p className="text-xs text-mist">Add colors above first — photo slots appear here per color.</p>
          ) : (
            <div className="space-y-4">
              {colorList.map((color) => {
                const slots = getSlots(color)
                return (
                  <div key={color} className="border border-mist/30 p-3">
                    <p className="text-xs tracking-widest uppercase text-paper mb-2">{color}</p>
                    <div className="flex gap-4 flex-wrap items-start">
                      {slots.map((url, index) => {
                        const key = `${color}:${index}`
                        const isUploading = uploadingKey === key
                        const slotLabel = index === 0 ? 'Front' : index === 1 ? 'Back (optional)' : `Photo ${index + 1}`
                        return (
                          <div key={index}>
                            <p className="text-[10px] tracking-widest uppercase text-mist mb-1">{slotLabel}</p>
                            {url ? (
                              <div
                                draggable
                                onDragStart={(e) => {
                                  setDraggingSlot({ color, index })
                                  e.dataTransfer.effectAllowed = 'move'
                                }}
                                onDragEnd={() => {
                                  setDraggingSlot(null)
                                  setDragOverKey(null)
                                }}
                                onDragOver={(e) => {
                                  if (!draggingSlot || draggingSlot.color !== color) return
                                  e.preventDefault()
                                  e.dataTransfer.dropEffect = 'move'
                                  setDragOverKey(key)
                                }}
                                onDragLeave={() => setDragOverKey((k) => (k === key ? null : k))}
                                onDrop={(e) => {
                                  e.preventDefault()
                                  if (draggingSlot && draggingSlot.color === color && draggingSlot.index !== index) {
                                    reorderSlots(color, draggingSlot.index, index)
                                  }
                                  setDraggingSlot(null)
                                  setDragOverKey(null)
                                }}
                                className={`relative w-20 h-24 bg-[#151412] cursor-grab active:cursor-grabbing transition-opacity ${
                                  draggingSlot?.color === color && draggingSlot.index === index ? 'opacity-30' : ''
                                } ${dragOverKey === key && draggingSlot?.index !== index ? 'ring-2 ring-paper' : ''}`}
                                title="Drag to reorder"
                              >
                                <img
                                  src={productImage(url, 180, 210)}
                                  alt=""
                                  draggable={false}
                                  className="w-full h-full object-cover pointer-events-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => removeSlot(color, index)}
                                  className="absolute -top-2 -right-2 w-5 h-5 bg-paper text-black text-xs rounded-full"
                                  title="Remove this photo"
                                >
                                  ×
                                </button>
                              </div>
                            ) : (
                              <div className="relative w-20 h-24">
                                <label className="flex items-center justify-center w-20 h-24 bg-[#151412] border border-dashed border-mist/40 text-[10px] text-mist text-center px-1 cursor-pointer">
                                  {isUploading ? 'Uploading…' : 'Upload'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      const file = e.target.files?.[0]
                                      if (file) handleSlotUpload(color, index, file)
                                      e.target.value = ''
                                    }}
                                  />
                                </label>
                                {index >= 2 && (
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(color, index)}
                                    className="absolute -top-2 -right-2 w-5 h-5 bg-paper text-black text-xs rounded-full"
                                    title="Remove this slot"
                                  >
                                    ×
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        )
                      })}
                      <div>
                        <p className="text-[10px] tracking-widest uppercase text-mist mb-1">&nbsp;</p>
                        <button
                          type="button"
                          onClick={() => addSlot(color)}
                          className="w-20 h-24 border border-dashed border-mist/40 text-mist hover:border-paper hover:text-paper transition-colors text-xl flex items-center justify-center"
                          title="Add another photo"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-[#B5674F]">{error}</p>}

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-3 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors disabled:opacity-50"
          >
            {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Create Product'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="px-6 py-3 border border-mist/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  )
}
