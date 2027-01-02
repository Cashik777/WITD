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
      {/* Every color in sight, on a phone too: in one scrolling row, 11 of a
          hoodie's 18 colors were past the edge and easy to miss. Six to a row
          there, from edge to edge. */}
      <div id="color-selector" className="grid grid-cols-[repeat(6,min(48px,13.4vw))] justify-between gap-y-3 md:flex md:flex-wrap md:justify-start md:gap-3 py-1" role="group" aria-label={t('product.color')}>
        {colors.map((color) => (
          <button
            key={color}
            type="button"
            aria-pressed={selected === color}
            title={colorLabel(color)}
            onClick={() => onSelect(color)}
            aria-label={colorLabel(color)}
            className={`w-[min(48px,13.4vw)] h-[min(48px,13.4vw)] md:w-11 md:h-11 shrink-0 rounded-full border-2 transition-all duration-150 ${
              selected === color ? 'border-paper scale-110' : 'border-transparent hover:border-mist'
            }`}
          >
            <SwatchDot color={color} className="block w-full h-full rounded-full border border-paper/35" />
          </button>
        ))}
      </div>
    </div>
  )
}
