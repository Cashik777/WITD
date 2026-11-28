import { useLocale } from '@/hooks/useLocale'
import { useCurrency } from '@/context/CurrencyContext'
import { useDropdown } from '@/hooks/useDropdown'
import { ChevronDown } from './icons'

// Compact trigger (just the current currency code) that expands into the
// three currency options — the counterpart to LanguageMenu, kept as its own
// control rather than folded into one combined dropdown (feedback: language
// and currency read as two different choices, not one).
export function CurrencyMenu() {
  const { t } = useLocale()
  const { currency, setCurrency, locked } = useCurrency()
  const { open, setOpen, ref } = useDropdown<HTMLDivElement>()

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t('header.currency')}
        aria-expanded={open}
        disabled={locked}
        title={locked ? t('header.currencyLocked') : undefined}
        className={`flex items-center gap-1 text-[11px] tracking-widest uppercase text-paper transition-opacity ${
          locked ? 'opacity-40 cursor-not-allowed' : 'hover:opacity-70'
        }`}
      >
        {currency}
        {!locked && <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>

      {open && !locked && (
        <div className="absolute right-0 mt-3 w-28 bg-black border border-line z-20 py-1">
          {(['CAD', 'USD', 'EUR'] as const).map((c) => (
            <button
              key={c}
              onClick={() => {
                setCurrency(c)
                setOpen(false)
              }}
              className={`block w-full text-left px-3 py-1.5 text-xs tracking-widest uppercase ${
                currency === c ? 'text-paper' : 'text-mist hover:text-paper/80'
              } transition-colors`}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
