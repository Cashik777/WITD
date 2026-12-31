import { useState } from 'react'
import type { Product } from '@/types/product'
import { Modal } from './Modal'
import { GarmentDiagram } from './GarmentDiagram'
import { useLocale } from '@/hooks/useLocale'
import { CONTACT_EMAIL } from '@/lib/store'
import { formatInches, sizeChartFor, type GarmentKey, type Inches, type Unit } from '@/lib/sizeCharts'
import { sizeLabel } from '@/lib/sizeLabel'

const UNIT_KEY = 'witd:size-guide-unit'

function savedUnit(): Unit | null {
  try {
    const saved = window.localStorage.getItem(UNIT_KEY)
    return saved === 'in' || saved === 'cm' ? saved : null
  } catch {
    return null
  }
}

function SizeTable({
  caption,
  sizes,
  rows,
  letters = {},
  unit,
  selected,
}: {
  caption: string
  sizes: string[]
  rows: [string, Inches[]][]
  letters?: Partial<Record<string, string>>
  unit: Unit
  selected: string | null
}) {
  const { t } = useLocale()
  return (
    <table className="w-full text-base tabular-nums">
      <caption className="sr-only">
        {caption} ({t(unit === 'in' ? 'product.unitInches' : 'product.unitCm')})
      </caption>
      <thead>
        <tr className="text-left align-bottom text-sm text-mist border-b border-line">
          <th scope="col" className="py-2 pr-2 font-normal">
            {t('product.size')}
          </th>
          {rows.map(([key]) => (
            <th key={key} scope="col" className="py-2 pr-2 font-normal">
              {letters[key] && <span className="text-paper">{letters[key]} </span>}
              {t(`sizeGuide.measure.${key}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {sizes.map((size, i) => (
          <tr key={size} className={`border-b border-line/60 ${size === selected ? 'bg-paper/10' : ''}`}>
            <th scope="row" className="py-2.5 px-2 -ml-2 text-left font-normal text-paper">
              {sizeLabel(size, t)}
              {size === selected && <span className="sr-only"> ({t('sizeGuide.selected')})</span>}
            </th>
            {rows.map(([key, values]) => (
              <td key={key} className="py-2.5 pr-2 text-paper/85">
                {formatInches(values[i], unit)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function SizeGuideModal({
  open,
  onClose,
  product,
  selected,
}: {
  open: boolean
  onClose: () => void
  product: Product
  selected: string | null
}) {
  const { t, locale } = useLocale()
  // English-speaking markets think in inches, the other three languages in
  // centimeters.
  const [unit, setUnit] = useState<Unit>(() => savedUnit() ?? (locale === 'en' ? 'in' : 'cm'))

  const chooseUnit = (next: Unit) => {
    setUnit(next)
    try {
      window.localStorage.setItem(UNIT_KEY, next)
    } catch {
      /* not remembered next time, nothing worse */
    }
  }

  const chart = sizeChartFor(product)
  const body = Object.entries(chart?.body ?? {}) as [string, Inches[]][]
  const garment = Object.entries(chart?.garment ?? {}) as [GarmentKey, Inches[]][]
  const letters = Object.fromEntries(garment.map(([key], i) => [key, 'ABC'[i]])) as Partial<Record<GarmentKey, string>>
  const hasNumbers = body.length + garment.length > 0

  return (
    <Modal open={open} onClose={onClose} title={t('product.sizeGuide')}>
      {chart?.fit && <p className="text-base text-paper leading-relaxed">{t(`sizeGuide.fit.${chart.fit}`)}</p>}

      {hasNumbers && (
        <div className="mt-5 flex items-center justify-between gap-4" role="group" aria-label={t('sizeGuide.units')}>
          <span className="text-sm text-mist">{t('sizeGuide.units')}</span>
          <span className="flex">
            {(['in', 'cm'] as const).map((u) => (
              <button
                key={u}
                type="button"
                aria-pressed={unit === u}
                onClick={() => chooseUnit(u)}
                className={`min-w-[3.5rem] h-11 text-sm border transition-colors ${
                  unit === u ? 'bg-paper text-black border-paper' : 'border-mist/60 text-paper hover:border-paper'
                }`}
              >
                {t(u === 'in' ? 'product.unitInches' : 'product.unitCm')}
              </button>
            ))}
          </span>
        </div>
      )}

      {body.length > 0 && chart && (
        <section className="mt-6">
          <h3 className="text-lg text-paper">{t('sizeGuide.body')}</h3>
          <p className="mt-1 mb-2 text-sm text-paper/70 leading-relaxed">
            {body.map(([key]) => t(`sizeGuide.how.${key}`)).join(' ')}
          </p>
          <SizeTable caption={t('sizeGuide.body')} sizes={chart.sizes} rows={body} unit={unit} selected={selected} />
        </section>
      )}

      {chart?.bodyUnverified && <p className="mt-6 text-base text-paper/85 leading-relaxed">{t('sizeGuide.bodyUnverified')}</p>}

      {garment.length > 0 && chart && (
        <section className="mt-8">
          <h3 className="text-lg text-paper">{t('sizeGuide.garment')}</h3>
          <p className="mt-1 text-sm text-paper/70 leading-relaxed">{t('sizeGuide.garmentHint')}</p>
          <div className="my-4 flex items-center gap-4">
            <GarmentDiagram type={chart.garmentType} letters={letters} label={t('sizeGuide.diagram')} />
            <ul className="space-y-2 text-sm text-paper/85 leading-snug">
              {garment.map(([key]) => (
                <li key={key}>
                  <span className="text-paper font-medium">{letters[key]}</span> {t(`sizeGuide.how.${key}`)}
                </li>
              ))}
            </ul>
          </div>
          <SizeTable caption={t('sizeGuide.garment')} sizes={chart.sizes} rows={garment} letters={letters} unit={unit} selected={selected} />
        </section>
      )}

      {chart && !hasNumbers && <p className="text-base text-paper/85 leading-relaxed">{t('product.sizeGuideOneSizeAdjustable')}</p>}

      {(!chart || chart.missing.length > 0) && (
        <p className="mt-5 text-base text-paper/85 leading-relaxed">
          {chart ? t('sizeGuide.missing', { sizes: chart.missing.join(', '), email: CONTACT_EMAIL }) : t('sizeGuide.unknown', { email: CONTACT_EMAIL })}
        </p>
      )}

      {hasNumbers && chart?.garmentType !== 'hat' && (
        <p className="mt-5 text-sm text-mist leading-relaxed">{t('sizeGuide.tolerance', { amount: unit === 'in' ? '2"' : '5 cm' })}</p>
      )}
    </Modal>
  )
}
