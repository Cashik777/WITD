import { SwatchDot } from './SwatchDot'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'

interface ColorSelectorProps {
  colors: string[]
  selected: string | null
  onSelect: (color: string) => void
}

export function ColorSelector({ colors, selected, onSelect }: ColorSelectorProps) {
  const { t } = useLocale()
  const { colorLabel } = useFilterLabels()
  return (
    <div>
      <span className="text-xs tracking-widest uppercase text-paper mb-3 block">
        {t('product.color')}
        {selected ? `: ${colorLabel(selected)}` : ''}
      </span>
      {/* Mobile: a horizontally-scrollable single row instead of wrapping —
          a product with 15-20 colors (several of this catalog's hoodies do)
          wrapped to 3 rows on a narrow screen, pushing the size selector and
          Add to Cart button noticeably further down the page before the
          customer ever sees them. Desktop has the width to spare, so it
          keeps wrapping there instead of scrolling. */}
      <div id="color-selector" className="flex flex-nowrap md:flex-wrap gap-2.5 overflow-x-auto md:overflow-visible py-1 -mx-5 px-5 md:mx-0 md:px-0" role="group" aria-label={t('product.color')}>
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            aria-pressed={selected === color}
            title={colorLabel(color)}
            onClick={() => onSelect(color)}
            aria-label={colorLabel(color)}
            className={`w-10 h-10 md:w-9 md:h-9 shrink-0 rounded-full border-2 transition-all duration-150 ${
              selected === color ? 'border-paper scale-110' : 'border-transparent hover:border-mist'
            }`}
          >
            <SwatchDot color={color} className="block w-full h-full rounded-full border border-paper/15" />
          </button>
        ))}
      </div>
    </div>
  )
}
