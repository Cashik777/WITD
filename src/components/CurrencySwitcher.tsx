import { useLocale } from '@/hooks/useLocale'
import { useCurrency } from '@/context/CurrencyContext'

export function CurrencySwitcher() {
  const { t } = useLocale()
  const { currency, setCurrency, locked } = useCurrency()

  return (
    <div
      className={`flex items-center text-[11px] tracking-widest ${locked ? 'opacity-40' : ''}`}
      title={locked ? t('header.currencyLocked') : undefined}
    >
      {(['CAD', 'USD', 'EUR'] as const).map((c, i) => (
        <button
          key={c}
          onClick={() => !locked && setCurrency(c)}
          disabled={locked}
          className={`px-1.5 ${i === 0 ? '' : 'border-l border-line'} ${
            currency === c ? 'text-paper' : 'text-mist hover:text-paper/80'
          } ${locked ? 'cursor-not-allowed' : ''} transition-colors`}
        >
          {c}
        </button>
      ))}
    </div>
  )
}
