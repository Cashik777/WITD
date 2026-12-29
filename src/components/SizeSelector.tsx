import { useLocale } from '@/hooks/useLocale'
import { sizeLabel } from '@/lib/sizeLabel'

interface SizeSelectorProps {
  sizes: string[]
  availableSizes: string[]
  selected: string | null
  onSelect: (size: string) => void
  onOpenGuide: () => void
}

export function SizeSelector({ sizes, availableSizes, selected, onSelect, onOpenGuide }: SizeSelectorProps) {
  const { t } = useLocale()
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs tracking-widest uppercase text-paper">
          {t('product.size')}
          {selected ? `: ${sizeLabel(selected, t)}` : ''}
        </span>
        <button type="button" onClick={onOpenGuide} className="py-2 text-xs text-paper/80 hover:text-paper underline underline-offset-4">
          {t('product.sizeGuide')}
        </button>
      </div>
      <div className="grid grid-cols-5 sm:grid-cols-6 gap-2" role="group" aria-label={t('product.size')}>
        {sizes.map((size) => {
          const available = availableSizes.includes(size)
          return (
            <button
              key={size}
              type="button"
              data-size={size}
              aria-pressed={selected === size}
              disabled={!available}
              onClick={() => onSelect(size)}
              className={`h-12 text-xs border transition-colors duration-150 ${
                selected === size
                  ? 'bg-paper text-black border-paper'
                  : available
                  ? 'border-mist/50 text-paper hover:border-paper'
                  : 'border-line text-mist/40 line-through cursor-not-allowed'
              }`}
            >
              {sizeLabel(size, t)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
