import { useState } from 'react'
import { Modal } from './Modal'
import { useLocale } from '@/hooks/useLocale'

type Unit = 'in' | 'cm'

const UNIT_KEY = 'witd:size-guide-unit'

// Body measurements in inches — the one source of truth. cm is derived
// (rounded to the nearest whole cm) rather than hand-maintained as a
// parallel table, so the two unit columns can never drift out of sync.
const rows = [
  { size: 'XS', chestMin: 34, chestMax: 36, length: 27 },
  { size: 'S', chestMin: 36, chestMax: 38, length: 28 },
  { size: 'M', chestMin: 39, chestMax: 41, length: 29 },
  { size: 'L', chestMin: 42, chestMax: 44, length: 30 },
  { size: 'XL', chestMin: 45, chestMax: 47, length: 31 },
  { size: 'XXL', chestMin: 48, chestMax: 50, length: 32 },
]

const CM_PER_INCH = 2.54
const toCm = (inches: number) => Math.round(inches * CM_PER_INCH)

function formatRange(min: number, max: number, unit: Unit) {
  if (unit === 'in') return `${min}–${max}"`
  return `${toCm(min)}–${toCm(max)} cm`
}

function formatSingle(value: number, unit: Unit) {
  if (unit === 'in') return `${value}"`
  return `${toCm(value)} cm`
}

// Sized for the tee category today. The architecture leaves room for
// per-category charts later — pass a `category` prop and swap the `rows`
// source once hoodies/outerwear are live, without changing the modal itself.
export function SizeGuideModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, locale } = useLocale()
  const [unit, setUnit] = useState<Unit>(() => {
    try {
      const saved = window.localStorage.getItem(UNIT_KEY)
      if (saved === 'in' || saved === 'cm') return saved
    } catch {
      /* localStorage can be blocked — fall through to the locale-based default */
    }
    // English-speaking markets (the default/no-prefix locale) think in
    // inches; the three prefixed locales (fr/de/es) are all continental
    // European and think in cm.
    return locale === 'en' ? 'in' : 'cm'
  })

  const chooseUnit = (next: Unit) => {
    setUnit(next)
    try {
      window.localStorage.setItem(UNIT_KEY, next)
    } catch {
      /* non-fatal — just won't be remembered next time */
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={t('product.sizeGuide')}>
      <div className="flex items-center justify-end gap-1.5 mb-3">
        {(['in', 'cm'] as const).map((u) => (
          <button
            key={u}
            onClick={() => chooseUnit(u)}
            className={`px-2.5 py-1 text-xs tracking-widest uppercase border transition-colors ${
              unit === u ? 'bg-paper text-black border-paper' : 'border-line text-paper/70 hover:border-mist'
            }`}
          >
            {u === 'in' ? t('product.unitInches') : t('product.unitCm')}
          </button>
        ))}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs tracking-widest uppercase text-mist border-b border-line">
            <th className="pb-3">{t('product.size')}</th>
            <th className="pb-3">{t('product.chest')}</th>
            <th className="pb-3">{t('product.length')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.size} className="border-b border-line/60">
              <td className="py-3 text-paper">{r.size}</td>
              <td className="py-3 text-paper/75">{formatRange(r.chestMin, r.chestMax, unit)}</td>
              <td className="py-3 text-paper/75">{formatSingle(r.length, unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-5 text-xs text-mist leading-relaxed">{t('product.sizeGuideFootnote')}</p>
    </Modal>
  )
}
