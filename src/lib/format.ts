const LOCALE_BY_CURRENCY: Record<string, string> = {
  USD: 'en-US',
  EUR: 'de-DE',
  // 'en-CA' renders CAD as a bare "$", indistinguishable from USD at a glance.
  // 'en-US' formats non-native currencies with their CLDR disambiguator, so CAD becomes "CA$".
  CAD: 'en-US',
}

export const formatPrice = (amount: number, currency: string = 'CAD') =>
  new Intl.NumberFormat(LOCALE_BY_CURRENCY[currency] ?? 'en-CA', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount)
