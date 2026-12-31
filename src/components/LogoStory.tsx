import { useState } from 'react'
import { useLocale } from '@/hooks/useLocale'

// The mark, taken apart. These are the original shapes (the same paths as
// WitdSymbol.tsx), only grouped by the letter each one is; nothing is redrawn.
// It stands on light ground because the "I" is black and would vanish on ours.
const LETTERS = ['w', 'i', 't', 'd'] as const
type Letter = (typeof LETTERS)[number]

const SHAPES: Record<Letter, JSX.Element> = {
  w: (
    <path
      fill="#ec1c24"
      d="M13.37,27.49c2.92.58,4.13,1.88,3.61,3.89l3.28,1.16,82.74,82.85.73.02,43-43.1,1.71.41c.49-3.22,3.16-3.23,3.65,0l1.43-.69,42.91,43.03c27.87-27.08,55.57-54.58,83.1-82.52l3.27-1.15c-.78-1.87.42-3.17,3.6-3.9.68,0,2.03-.25,2.2.43.18.72.16,1.8.12,2.86l-92.27,92.28c-1.88.59-2.46-.33-1.42-1.95l-3.22-1.1-41.2-41.33c-14.13,13.34-28.1,27.12-41.89,41.33l-3.22,1.1c1.3,1.62.1,2.55-1.71,2.39L10.67,30.38c-.75-.75-.47-2.63.12-2.84.64-.23,1.94-.06,2.59-.06h-.01Z"
    />
  ),
  t: (
    <path
      fill="#3f48cb"
      d="M286.39,27.48c-.85,1.62-2.37,2.66-3.6,3.9l-3.15,1.5h-125.99l-.06,38.96-1.5.88c-1.06-1.11-2.58-1.11-3.65,0l-1.5-.68-.06-38.88-.53-.43-126.23.15-3.14-1.5c-1.23-1.23-2.76-2.28-3.61-3.89h273.02Z"
    />
  ),
  d: <polygon fill="none" stroke="#6bff00" strokeWidth="5" strokeMiterlimit="10" points="106.78 122.9 193.7 122.46 149.98 162.43 106.78 122.9" />,
  i: (
    <>
      <path fill="#000" d="M152.27,125.06l-.29,37.05c-.61.61-1.2,1.29-1.85,1.19-.51-.08-1.68-.19-2.27-.78l.35-37.46s4.06,0,4.06,0Z" />
      <circle fill="#000" stroke="#000" strokeWidth="5" strokeMiterlimit="10" cx="150.24" cy="103.48" r="2.26" />
    </>
  ),
}
// Painting order of the original file.
const ORDER: Letter[] = ['w', 't', 'd', 'i']

export function LogoStory() {
  const { t } = useLocale()
  const [chosen, setChosen] = useState<Letter | null>(null)
  const [hovered, setHovered] = useState<Letter | null>(null)
  const shown = hovered ?? chosen

  return (
    <div className="w-full max-w-3xl">
      <div className="bg-paper px-8 py-12 sm:px-16 md:py-16">
        <svg viewBox="7 24 282 141" className="block w-full max-w-md mx-auto" role="img" aria-label={t('about.logo.alt')}>
          {ORDER.map((letter) => (
            <g
              key={letter}
              className="transition-opacity duration-300 motion-reduce:transition-none"
              style={{ opacity: shown && shown !== letter ? 0.12 : 1 }}
            >
              {SHAPES[letter]}
            </g>
          ))}
        </svg>
      </div>
      <div className="grid grid-cols-4" role="group" aria-label={t('about.logo.choose')}>
        {LETTERS.map((letter) => (
          <button
            key={letter}
            type="button"
            aria-pressed={chosen === letter}
            onClick={() => setChosen((c) => (c === letter ? null : letter))}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(letter)}
            onPointerLeave={() => setHovered(null)}
            className={`h-16 border border-line font-display text-2xl uppercase transition-colors ${
              chosen === letter ? 'bg-paper text-black' : 'text-paper hover:bg-white/5'
            }`}
          >
            {letter.toUpperCase()}
          </button>
        ))}
      </div>
      {/* All texts share one cell, so choosing a letter moves nothing. */}
      <div className="mt-6 grid text-base md:text-lg text-paper/85 leading-relaxed" aria-live="polite">
        {[null, ...LETTERS].map((letter) => (
          <p key={letter ?? 'all'} className={`[grid-area:1/1] ${shown === letter ? '' : 'invisible'}`}>
            {t(`about.logo.${letter ?? 'all'}`)}
          </p>
        ))}
      </div>
    </div>
  )
}
