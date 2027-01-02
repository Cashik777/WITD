import { createContext, useEffect, useMemo, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { getLocaleFromPathname, localizePath, type Locale } from '@/lib/locale'
import { loadLocale } from '@/i18n/config'

export interface LocaleValue {
  locale: Locale
  t: TFunction
  path: (p: string) => string
}

export const LocaleContext = createContext<LocaleValue | null>(null)

// Single source of truth for "what language is this page in" — read from
// the URL (not from i18next's own state, which only tracks the last call to
// changeLanguage and could go stale across a client-side route change that
// swaps /fr/... for /de/...). Also keeps i18next's active language in sync.
//
// Worked out once for the whole site. Nearly every component asks for it, and
// when each of them watched the address itself, one tick in the shop's
// filters redrew every card on the page before the tap showed.
export function LocaleProvider({ children }: { children: ReactNode }) {
  const locale = getLocaleFromPathname(useLocation().pathname)
  const { t, i18n } = useTranslation()

  useEffect(() => {
    if (i18n.language !== locale) loadLocale(locale)
  }, [locale, i18n])

  const value = useMemo(() => ({ locale, t, path: (p: string) => localizePath(p, locale) }), [locale, t])
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
