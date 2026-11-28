import { Link, useLocation } from 'react-router-dom'
import { useLocale } from '@/hooks/useLocale'
import { useDropdown } from '@/hooks/useDropdown'
import { supportedLocales, localeLabels, stripLocalePrefix, rememberChosenLocale } from '@/lib/locale'
import { ChevronDown } from './icons'

// Compact trigger (just the current language code) that expands into the
// four locale links — kept separate from CurrencyMenu since language and
// currency are different decisions for a shopper, even though both use the
// same small anchored-dropdown pattern.
export function LanguageMenu() {
  const { t, locale } = useLocale()
  const location = useLocation()
  const { open, setOpen, ref } = useDropdown<HTMLDivElement>(location.pathname)
  const bare = stripLocalePrefix(location.pathname)

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={t('header.language')}
        aria-expanded={open}
        className="flex items-center gap-1 text-[11px] tracking-widest uppercase text-paper hover:opacity-70 transition-opacity"
      >
        {localeLabels[locale]}
        <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-3 w-32 bg-black border border-line z-20 py-1">
          {supportedLocales.map((l) => (
            <Link
              key={l}
              to={`${l === 'en' ? '' : `/${l}`}${bare}${location.search}`}
              onClick={() => rememberChosenLocale(l)}
              className={`block px-3 py-1.5 text-xs tracking-widest uppercase ${
                locale === l ? 'text-paper' : 'text-mist hover:text-paper/80'
              } transition-colors`}
            >
              {localeLabels[l]}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
