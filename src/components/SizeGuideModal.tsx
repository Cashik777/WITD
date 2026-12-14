import { useState } from 'react'
import { Modal } from './Modal'
import { useLocale } from '@/hooks/useLocale'
import { getSizeChart, isSizeNote, type MeasurementKey } from '@/lib/sizeCharts'
import { sizeLabel } from '@/lib/sizeLabel'

type Unit = 'in' | 'cm'

const UNIT_KEY = 'witd:size-guide-unit'
const CM_PER_INCH = 2.54
const toCm = (inches: number) => Math.round(inches * CM_PER_INCH)

function formatValue(value: [number] | [number, number], unit: Unit) {
  const convert = (n: number) => (unit === 'in' ? n : toCm(n))
  const suffix = unit === 'in' ? '"' : ' cm'
  return value.length === 2 ? `${convert(value[0])}–${convert(value[1])}${suffix}` : `${convert(value[0])}${suffix}`
}

const MEASUREMENT_LABEL_KEY: Record<MeasurementKey, string> = {
  chest: 'product.chest',
  length: 'product.length',
  sleeve: 'product.sleeveLength',
  waist: 'product.waist',
  inseam: 'product.inseam',
  headCircumference: 'product.headCircumference',
}

export function SizeGuideModal({
  open,
  onClose,
  slug,
  category,
}: {
  open: boolean
  onClose: () => void
  slug: string
  category?: string
}) {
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

  const chart = getSizeChart(slug, category)

  return (
    <Modal open={open} onClose={onClose} title={t('product.sizeGuide')}>
      {!isSizeNote(chart) && (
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
      )}

      {isSizeNote(chart) ? (
        <p className="text-sm text-paper/75 leading-relaxed">{t(chart.noteKey)}</p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs tracking-widest uppercase text-mist border-b border-line">
                <th className="pb-3">{t('product.size')}</th>
                {chart.measurements.map((m) => (
                  <th key={m} className="pb-3">
                    {t(MEASUREMENT_LABEL_KEY[m])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.sizes.map((size) => (
                <tr key={size} className="border-b border-line/60">
                  <td className="py-3 text-paper">{sizeLabel(size, t)}</td>
                  {chart.measurements.map((m) => {
                    const value = chart.values[size]?.[m]
                    return (
                      <td key={m} className="py-3 text-paper/75">
                        {value ? formatValue(value, unit) : '—'}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {chart.footnoteKey && <p className="mt-5 text-xs text-mist leading-relaxed">{t(chart.footnoteKey)}</p>}
        </>
      )}
    </Modal>
  )
}
