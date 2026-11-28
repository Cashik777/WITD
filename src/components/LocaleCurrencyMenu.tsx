import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLocale } from '@/hooks/useLocale'
import { useCurrency } from '@/context/CurrencyContext'
import { supportedLocales, localeLabels, stripLocalePrefix } from '@/lib/locale'
import { ChevronDown } from './icons'

// A single compact trigger (just the current language code) instead of
// spelling out all four locale links + all three currency buttons inline —
// that inline version doesn't fit next to the search/cart icons at phone
// widths (pushed them off-screen, reported directly) and, once collapsed
// into the mobile nav drawer only, became hard to find (also reported
// directly). This keeps it one tap away and visible in the header on every
// screen size, without permanently spending the width seven separate
// controls would need.
export function LocaleCurrencyMenu() {
  const { t, locale } = useLocale()
  const { currency, setCurrency, locked } = useCurrency()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const bare = stripLocalePrefix(location.pathname)

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  // Closes the panel on every navigation (picking a language) without
  // needing each link's own onClick to know about `open`.
  useEffect(() => {
    setOpen(false)
  }, [location.pathname])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t('header.languageAndCurrency')}
        aria-expanded={open}
        className="flex items-center gap-1 text-[11px] tracking-widest uppercase text-paper hover:opacity-70 transition-opacity"
      >
        {localeLabels[locale]}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-3 w-44 bg-black border border-line z-20 py-1">
          <p className="px-3 pt-2 pb-1.5 text-[10px] tracking-widest uppercase text-mist">{t('header.language')}</p>
          {supportedLocales.map((l) => (
            <Link
              key={l}
              to={`${l === 'en' ? '' : `/${l}`}${bare}${location.search}`}
              className={`block px-3 py-1.5 text-xs tracking-widest uppercase ${
                locale === l ? 'text-paper' : 'text-mist hover:text-paper/80'
              } transition-colors`}
            >
              {localeLabels[l]}
            </Link>
          ))}

          <p className="px-3 pt-2.5 pb-1.5 text-[10px] tracking-widest uppercase text-mist border-t border-line mt-1">
            {t('header.currency')}
          </p>
          {(['CAD', 'USD', 'EUR'] as const).map((c) => (
            <button
              key={c}
              onClick={() => !locked && setCurrency(c)}
              disabled={locked}
              title={locked ? t('header.currencyLocked') : undefined}
              className={`block w-full text-left px-3 py-1.5 text-xs tracking-widest uppercase ${
                currency === c ? 'text-paper' : 'text-mist hover:text-paper/80'
              } ${locked ? 'cursor-not-allowed opacity-50' : ''} transition-colors`}
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
