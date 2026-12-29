import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en.json'

// English has no URL prefix (it's the default the whole site was built in);
// these three get one (/fr, /de, /es) — see src/lib/locale.ts for the
// routing/link side of that split.
export const supportedLocales = ['en', 'fr', 'de', 'es'] as const
export type Locale = (typeof supportedLocales)[number]

// Fetched only by the visitors who read them.
const files: Record<Exclude<Locale, 'en'>, () => Promise<{ default: typeof en }>> = {
  fr: () => import('./locales/fr.json'),
  de: () => import('./locales/de.json'),
  es: () => import('./locales/es.json'),
}

i18n.use(initReactI18next).init({
  resources: { en: { translation: en } },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
})

let wanted: Locale = 'en'

// Fetches a language if it isn't here yet, then switches to it. If the file
// can't be fetched the site stays readable in English.
export async function loadLocale(locale: Locale): Promise<void> {
  wanted = locale
  try {
    if (locale !== 'en' && !i18n.hasResourceBundle(locale, 'translation')) {
      i18n.addResourceBundle(locale, 'translation', (await files[locale]()).default)
    }
    // Someone may have picked another language while this one was loading.
    if (wanted === locale && i18n.language !== locale) await i18n.changeLanguage(locale)
  } catch {
    /* offline or a deploy in progress */
  }
}

export default i18n
