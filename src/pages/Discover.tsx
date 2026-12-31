import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { LL } from '@/components/LL'
import { ThemeSymbol } from '@/components/ThemeSymbol'
import { ProductGrid, ProductGridSkeleton, ProductsLoadError } from '@/components/ProductGrid'
import { useProducts } from '@/hooks/useProducts'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { useLocale } from '@/hooks/useLocale'
import { isWear, quizShelves, type WearId } from '@/lib/quiz'
import { Backdrop } from '@/components/Backdrop'
import { ShareResult } from '@/components/ShareResult'
import { Quiz, STAGE, TILE } from '@/components/Quiz'
import { stageImage } from '@/lib/cardImage'
import { formatPrice } from '@/lib/format'
import { photoCut } from '@/lib/photoCut'
import { cardPhotos } from '@/lib/productPhotos'
import { localizedProductText } from '@/lib/productText'
import { smoothly } from '@/lib/smoothly'
import { useCategoryLabel } from '@/hooks/useFilterLabels'
import { slugify } from '@/lib/catalogUrl'
import { ARCHETYPES } from '@/lib/archetypes'
import { localText } from '@/lib/merchandising'
import { isTheme, productThemes, type ThemeId } from '@/lib/themes'
import { trackEvent } from '@/lib/track'

const SHELF_TITLE = 'mb-6 md:mb-8 font-display text-2xl md:text-3xl text-paper'
const LINK = 'py-3 text-base text-paper underline underline-offset-4'

const BUTTON = 'h-[52px] px-8 inline-flex items-center justify-center text-xs tracking-widest uppercase transition-colors duration-200'
const MAIN_BUTTON = `${BUTTON} bg-paper text-black hover:bg-white`
const SIDE_BUTTON = `${BUTTON} border border-paper/50 text-paper hover:border-paper`

const NO_ART = { slug: '', tags: [] }

// The answer, and right under it the shelf it opens. Only a shared link names a
// piece, so whoever opens one sees someone else's answer and is offered the test.
function Result({ theme, wear, piece, onRetake }: { theme: ThemeId; wear: WearId | null; piece: string | null; onRetake: () => void }) {
  const { t, locale } = useLocale()
  const { products, loading, error } = useProducts()
  const categoryLabel = useCategoryLabel()
  const [sharing, setSharing] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const name = t(`themes.${theme}.name`)
  const shelves = quizShelves(products, theme, wear)
  // One piece is shown large, as the answer; the rest of its shelf follows.
  // A shared link brings the one its sender got.
  const lead = shelves.first.find((p) => p.slug === piece) ?? shelves.first[0]
  const first = shelves.first.filter((p) => p !== lead)
  const { more } = shelves
  const photo = lead && cardPhotos(lead)[0]
  const category = products.find((p) => slugify(p.category) === wear)?.category
  const shared = Boolean(piece)
  // What else the piece is about.
  const related = lead ? productThemes(lead).filter((id) => id !== theme).slice(0, 3) : []
  const archetype = ARCHETYPES[theme]
  const picked = () => trackEvent('quiz_product_selected', theme)

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
  }, [])

  return (
    <div>
      <header className={STAGE}>
        <LL to={lead ? `/product/${lead.slug}` : '/shop'} onClick={picked} tabIndex={-1} aria-hidden="true" className="block">
          <Backdrop art={lead ?? NO_ART} photo={photo?.base} className={`${TILE} h-[340px] sm:h-[440px]`}>
            {photo && (
              <span className="block mx-auto h-full aspect-[4/5]">
                <span className="cut-light">
                  <img {...stageImage(photo.base)} width={600} height={750} alt="" style={photoCut(photo.base).style} className="w-full h-full object-contain photo-air" />
                </span>
              </span>
            )}
          </Backdrop>
        </LL>
        <div className="mt-6 lg:mt-0">
          <div className="flex items-center justify-between gap-6">
            <p className="text-base text-paper/75">{t(shared ? 'quiz.sharedLead' : 'quiz.resultLead')}</p>
            <ThemeSymbol theme={theme} className="w-16 h-16 lg:w-24 lg:h-24 -my-3 shrink-0 text-paper/80" />
          </div>
          <h1 ref={heading} tabIndex={-1} className="mt-2 font-display text-paper outline-none">
            <span className="block text-5xl md:text-7xl">{name}</span>
            {wear && <span className="block mt-2 text-2xl md:text-4xl text-paper/75">{t(`quiz.wear.${wear}.as`)}</span>}
          </h1>
          <p className="mt-4 md:mt-6 text-base md:text-lg text-paper/80 max-w-xl leading-relaxed">
            {shared ? t(`themes.${theme}.body`) : t(`themes.${theme}.result`)} {!shared && wear && t(`quiz.wear.${wear}.why`)}
          </p>
          {/* The same words as on the picture to share, until the owner names a character. */}
          <p className="mt-4 font-display text-xl md:text-2xl text-paper leading-snug">
            {archetype
              ? `${localText(archetype.name, locale)}. ${localText(archetype.line, locale)}`
              : `${t(`quiz.iAm.${theme}.name`)} ${t(`quiz.iAm.${theme}.line`)}`}
          </p>
          {related.length > 0 && (
            <p className="mt-4 text-base text-paper/75">
              {t('quiz.alsoIdeas')}{' '}
              {related.map((id, i) => (
                <span key={id}>
                  {i > 0 && ', '}
                  <LL to={`/meaning/${id}`} className="text-paper underline underline-offset-4 hover:text-paper/70">
                    {t(`themes.${id}.name`)}
                  </LL>
                </span>
              ))}
            </p>
          )}
          {lead && (
            <p className="mt-6 md:mt-8 text-base text-paper/80">
              {localizedProductText(lead, locale).name}, {formatPrice(lead.price, 'CAD')}
            </p>
          )}
          {lead && (
            <div className="mt-4 flex flex-col sm:flex-row gap-3">
              {shared && (
                <button type="button" onClick={onRetake} className={MAIN_BUTTON}>
                  {t('quiz.start')}
                </button>
              )}
              <LL to={`/product/${lead.slug}`} onClick={picked} className={shared ? SIDE_BUTTON : MAIN_BUTTON}>
                {t('quiz.viewPiece')}
              </LL>
              {!shared && (
                <button type="button" onClick={() => setSharing(true)} className={SIDE_BUTTON}>
                  {t('quiz.share')}
                </button>
              )}
            </div>
          )}
          {lead && sharing && <ShareResult theme={theme} wear={wear} product={lead} onClose={() => setSharing(false)} />}
        </div>
      </header>

      {error ? (
        <ProductsLoadError />
      ) : loading ? (
        <div className="mt-10 md:mt-14">
          <ProductGridSkeleton count={4} />
        </div>
      ) : (
        <>
          {first.length > 0 && (
            <section className="mt-14 md:mt-20">
              <h2 className={SHELF_TITLE}>{t('quiz.resultPieces')}</h2>
              <ProductGrid products={first} priorityCount={4} onSelect={picked} />
            </section>
          )}
          {more.length > 0 && (
            <section className="mt-16 md:mt-24">
              <h2 className={SHELF_TITLE}>{t('quiz.alsoPieces', { name })}</h2>
              <ProductGrid products={more} onSelect={picked} />
            </section>
          )}
          <div className="mt-16 md:mt-20 pt-6 border-t border-line flex flex-col items-start md:flex-row md:gap-10">
            {wear && category && (
              <LL to={`/shop/${wear}`} className={LINK}>
                {t('quiz.seeAll', { name: categoryLabel(category) })}
              </LL>
            )}
            <button type="button" onClick={onRetake} className={LINK}>
              {t('quiz.retake')}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

export default function Discover() {
  const { t, path } = useLocale()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const result = search.get('result')
  const wear = search.get('wear')
  const piece = search.get('piece')
  useDocumentMeta(t('meta.discoverTitle'), t('meta.discoverDescription'))

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 pt-5 pb-20 md:pt-10 md:pb-28 min-h-[70vh]">
      {isTheme(result) ? (
        <Result
          key={`${result}-${wear}`}
          theme={result}
          wear={isWear(wear) ? wear : null}
          piece={piece}
          onRetake={() => smoothly(() => navigate(path('/discover')))}
        />
      ) : (
        <Quiz page />
      )}
    </div>
  )
}
