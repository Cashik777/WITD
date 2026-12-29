import type { SortOption } from '@/types/product'
import { FilterPanel, type FilterPanelProps } from './FilterPanel'
import { CloseIcon } from './icons'
import { useLocale } from '@/hooks/useLocale'
import { useSortLabels } from '@/hooks/useSortLabels'
import { useDialog } from '@/hooks/useDialog'

interface FilterDrawerProps extends FilterPanelProps {
  open: boolean
  onClose: () => void
  clearFilters: () => void
  sort: SortOption
  setSort: (s: SortOption) => void
  resultCount: number
}

export function FilterDrawer({ open, onClose, clearFilters, sort, setSort, resultCount, ...panel }: FilterDrawerProps) {
  const { t } = useLocale()
  const sortLabels = useSortLabels()
  const ref = useDialog<HTMLDivElement>(open, onClose)
  if (!open) return null
  const active = Object.values(panel.filters).some((values) => values.length > 0)

  return (
    <div className="fixed inset-0 z-[60] lg:hidden">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={t('filters.filterAndSort')}
        className="absolute inset-y-0 right-0 w-[88%] max-w-sm bg-black border-l border-line flex flex-col"
      >
        <div className="flex items-center justify-between pl-5 pr-2 h-16 border-b border-line shrink-0">
          <h2 className="text-xs tracking-widest uppercase text-paper">{t('filters.filterAndSort')}</h2>
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="text-paper p-3">
            <CloseIcon className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5">
          <fieldset className="py-4 border-b border-line">
            <legend className="float-left w-full text-xs tracking-widest uppercase text-paper mb-2">{t('filters.sort')}</legend>
            {(Object.keys(sortLabels) as SortOption[]).map((opt) => (
              <label key={opt} className="clear-both flex items-center gap-3 min-h-9 text-sm text-paper/80 cursor-pointer">
                <input
                  type="radio"
                  name="mobile-sort"
                  checked={sort === opt}
                  onChange={() => setSort(opt)}
                  className="w-4 h-4 accent-paper"
                />
                {sortLabels[opt]}
              </label>
            ))}
          </fieldset>
          <FilterPanel {...panel} />
        </div>

        <div className="shrink-0 p-5 border-t border-line flex gap-3">
          {active && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-4 py-3.5 border border-mist/50 text-paper text-xs tracking-widest uppercase"
            >
              {t('filters.clearAll')}
            </button>
          )}
          <button type="button" onClick={onClose} className="flex-1 py-3.5 bg-paper text-black text-xs tracking-widest uppercase">
            {t(resultCount === 1 ? 'filters.showResult' : 'filters.showResults', { count: resultCount })}
          </button>
        </div>
      </div>
    </div>
  )
}
