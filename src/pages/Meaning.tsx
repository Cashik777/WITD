import { Navigate, useParams } from 'react-router-dom'
import { Catalog } from '@/components/Catalog'
import { LL } from '@/components/LL'
import { ThemeSymbol } from '@/components/ThemeSymbol'
import { ProductsLoadError } from '@/components/ProductGrid'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { THEMES, isTheme, productsForTheme, type ThemeId } from '@/lib/themes'

export function MeaningIndex() {
  const { t } = useLocale()
  const { products, loading, error } = useProducts()
  useDocumentMeta(t('meta.meaningTitle'), t('meta.meaningDescription'))
  const themes = THEMES.filter((id) => loading || productsForTheme(products, id).length > 0)

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-10 pb-20 md:pt-16 md:pb-28">
      <h1 className="font-display text-4xl md:text-6xl text-paper text-balance">{t('meaning.question')}</h1>
      <p className="mt-4 text-base text-paper/75 max-w-lg leading-relaxed">{t('meaning.intro')}</p>
      {error ? (
        <ProductsLoadError />
      ) : (
        <ul className="mt-12 md:mt-16 grid md:grid-cols-2 md:gap-x-16">
          {themes.map((id) => (
            <li key={id} className="border-t border-line">
              <LL to={`/meaning/${id}`} className="group flex items-start gap-5 md:gap-7 py-7">
                <ThemeSymbol theme={id} className="w-14 h-14 md:w-16 md:h-16 shrink-0 text-mist group-hover:text-paper transition-colors duration-300" />
                <span>
                  <span className="block font-display text-2xl md:text-3xl text-paper">{t(`themes.${id}.name`)}</span>
                  <span className="mt-2 block text-sm text-paper/75 leading-relaxed max-w-md">{t(`themes.${id}.body`)}</span>
                </span>
              </LL>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function ThemeView({ theme }: { theme: ThemeId }) {
  const { t } = useLocale()
  const { products } = useProducts()
  const name = t(`themes.${theme}.name`)
  const body = t(`themes.${theme}.body`)
  useDocumentMeta(`${name} — WITD`, body)

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-6 pb-16 md:pt-10 md:pb-24">
      <LL to="/meaning" className="inline-block py-2 text-sm text-mist hover:text-paper underline underline-offset-4">
        {t('meaning.all')}
      </LL>
      <header className="mt-6 md:mt-10 mb-10 md:mb-14 md:flex md:items-center md:justify-between md:gap-12">
        <div>
          <h1 className="font-display text-5xl md:text-7xl text-paper">{name}</h1>
          <p className="mt-5 text-base md:text-lg text-paper/80 max-w-xl leading-relaxed">{body}</p>
        </div>
        <ThemeSymbol theme={theme} className="hidden md:block w-44 h-44 lg:w-56 lg:h-56 text-mist" />
      </header>
      <Catalog
        products={productsForTheme(products, theme)}
        basePath={`/meaning/${theme}`}
        lockedGroups={['theme']}
        listName={`theme:${theme}`}
      />
    </div>
  )
}

export default function MeaningTheme() {
  const { path } = useLocale()
  const { theme } = useParams<{ theme: string }>()
  if (!isTheme(theme)) return <Navigate to={path('/404')} replace />
  return <ThemeView key={theme} theme={theme} />
}
