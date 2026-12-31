import { useState } from 'react'
import type { Product, ProductFilters } from '@/types/product'
import { filterOptions, type FilterGroup } from '@/lib/filters'
import { FAMILY_SWATCH, type ColorFamily } from '@/lib/colorFamilies'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { MinusIcon, PlusIcon } from './icons'

export interface FilterPanelProps {
  products: Product[]
  filters: ProductFilters
  groups: FilterGroup[]
  toggleFilter: (group: FilterGroup, value: string) => void
}

const TITLE: Record<FilterGroup, string> = {
  category: 'filters.category',
  theme: 'filters.meaning',
  color: 'filters.color',
  size: 'filters.size',
  weight: 'filters.weight',
  price: 'filters.price',
  collection: 'filters.collection',
  availability: 'filters.availability',
}

const OPEN_AT_FIRST: FilterGroup[] = ['category', 'color', 'size']

function Group({ group, products, filters, toggleFilter }: Omit<FilterPanelProps, 'groups'> & { group: FilterGroup }) {
  const { t } = useLocale()
  const { optionLabel } = useFilterLabels()
  const selected = filters[group]
  const [open, setOpen] = useState(OPEN_AT_FIRST.includes(group) || selected.length > 0)
  const options = filterOptions(products, filters, group)
  // One option that everything shares filters nothing.
  if (options.length < 2 && selected.length === 0) return null

  return (
    <fieldset className="border-b border-line">
      <legend className="w-full">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="w-full py-4 flex items-center justify-between text-left text-xs tracking-widest uppercase text-paper"
        >
          <span>
            {t(TITLE[group])}
            {selected.length > 0 && <span className="ml-2 text-mist">{selected.length}</span>}
          </span>
          <span className="text-paper/70">{open ? <MinusIcon /> : <PlusIcon />}</span>
        </button>
      </legend>
      {open && group === 'size' && (
        <div className="pb-5 flex flex-wrap gap-2">
          {options.map(({ value, count }) => {
            const on = selected.includes(value)
            return (
              <button
                key={value}
                type="button"
                aria-pressed={on}
                disabled={count === 0 && !on}
                onClick={() => toggleFilter(group, value)}
                className={`min-w-11 h-11 px-2.5 text-xs border transition-colors disabled:opacity-30 ${
                  on ? 'bg-paper text-black border-paper' : 'border-mist/50 text-paper hover:border-paper'
                }`}
              >
                {optionLabel(group, value)}
              </button>
            )
          })}
        </div>
      )}
      {open && group !== 'size' && (
        <div className="pb-4">
          {options.map(({ value, count }) => {
            const on = selected.includes(value)
            const disabled = count === 0 && !on
            return (
              <label
                key={value}
                className={`flex items-center gap-3 min-h-9 text-sm ${
                  disabled ? 'opacity-40' : 'cursor-pointer text-paper/80 hover:text-paper'
                }`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={() => toggleFilter(group, value)}
                  className="w-4 h-4 accent-paper"
                />
                {group === 'color' && (
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border border-paper/25"
                    style={{ background: FAMILY_SWATCH[value as ColorFamily] }}
                  />
                )}
                <span className="flex-1">{optionLabel(group, value)}</span>
                <span className="text-xs text-mist">{count}</span>
              </label>
            )
          })}
        </div>
      )}
    </fieldset>
  )
}

export function FilterPanel({ groups, ...rest }: FilterPanelProps) {
  return (
    <div>
      {groups.map((group) => (
        <Group key={group} group={group} {...rest} />
      ))}
    </div>
  )
}
