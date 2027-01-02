import { useContext } from 'react'
import { LocaleContext } from '@/context/LocaleContext'
import type { Locale } from '@/lib/locale'

export function useLocale() {
  const ctx = useContext(LocaleContext)
  if (!ctx) throw new Error('useLocale must be used within a LocaleProvider')
  return ctx
}

export type { Locale }
