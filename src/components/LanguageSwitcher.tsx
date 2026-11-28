import { Link, useLocation } from 'react-router-dom'
import { useLocale } from '@/hooks/useLocale'
import { supportedLocales, localeLabels, stripLocalePrefix } from '@/lib/locale'

export function LanguageSwitcher() {
  const { locale } = useLocale()
  const location = useLocation()
  const bare = stripLocalePrefix(location.pathname)

  return (
    <div className="flex items-center text-[11px] tracking-widest">
      {supportedLocales.map((l, i) => (
        <Link
          key={l}
          to={`${l === 'en' ? '' : `/${l}`}${bare}${location.search}`}
          className={`px-1.5 ${i === 0 ? '' : 'border-l border-line'} ${
            locale === l ? 'text-paper' : 'text-mist hover:text-paper/80'
          } transition-colors`}
        >
          {localeLabels[l]}
        </Link>
      ))}
    </div>
  )
}
