import { HELP_SECTIONS } from '../data/help'
import { formatPrice } from './format'
import { PLACED_SLUGS, compositionFor, garmentSpec, hasSleeveMark } from './garmentSpecs'
import { CONTACT_EMAIL, shippingPolicy, store } from './store'

// The words of the pages that say something, for whoever reads them without
// running scripts: some search engines, link readers, browsers with scripts
// turned off. Made at build time from the same translations and figures the
// pages show (vite.config.ts) and written into the HTML by
// server/src/lib/ssrRouteHandler.ts.
export interface PlainSection {
  heading?: string
  text: string
}

type Texts = { [key: string]: string | Texts }

function reader(texts: Texts) {
  const policy = shippingPolicy()
  const flat = formatPrice(policy.shippingFlatRate, 'CAD')
  const threshold = formatPrice(policy.freeShippingThreshold, 'CAD')
  const facts: Record<string, string | number> = {
    flat,
    threshold,
    cadFlat: flat,
    cadFree: threshold,
    days: store.returnWindowDays,
    min: store.fulfillmentDaysMin,
    max: store.fulfillmentDaysMax,
    shipsTo: (texts.store as Texts).shipsTo as string,
    email: CONTACT_EMAIL,
    ...store.transitDays,
  }
  return (key: string, more: Record<string, string | number> = {}): string => {
    const found = key.split('.').reduce<string | Texts | undefined>((at, part) => (typeof at === 'object' ? at[part] : undefined), texts)
    if (typeof found !== 'string') throw new Error(`No text for ${key}`)
    return found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => {
      const value = more[name] ?? facts[name]
      if (value === undefined) throw new Error(`Nothing to fill {{${name}}} in ${key} with`)
      return String(value)
    })
  }
}

export function plainPages(texts: Texts): Record<string, PlainSection[]> {
  const t = reader(texts)
  const row = (heading: string, ...text: string[]): PlainSection => ({ heading: t(heading), text: text.map((key) => t(key)).join(' ') })
  const privacy = (name: string) => [`legal.privacy.${name}Label`, `legal.privacy.${name}Body`]
  const contact: PlainSection = { heading: t('footer.contact'), text: CONTACT_EMAIL }
  const shipping = row('footer.shipping', 'about.shippingBody')
  const returns = row('footer.returns', 'about.returnsBody')

  return {
    '': [
      { text: t('hero.title') },
      { text: t('hero.subtitle') },
      row('home.ideaTitle', 'home.ideaBody'),
      ...['weight', 'back', 'mark'].map((id) => row(`home.details.${id}.title`, `home.details.${id}.body`)),
      { text: ['line1', 'line2', 'line3'].map((line) => t(`manifesto.${line}`)).join(' ') },
    ],
    about: [
      ...['dream', 'observer', 'choice'].map((id) => row(`about.${id}Title`, `about.${id}Body`)),
      row('about.symbolTitle', ...['w', 'i', 't', 'd'].map((letter) => `about.logo.${letter}`)),
      row('about.clothesTitle', 'about.clothesBody'),
      shipping,
      returns,
      contact,
    ],
    help: [
      { text: `${t('help.intro')} ${CONTACT_EMAIL}` },
      ...HELP_SECTIONS.flatMap((section) => section.items.map((id) => row(`help.items.${id}.q`, `help.items.${id}.a`))),
    ],
    community: [
      row('communityPage.title', 'communityPage.body'),
      row('communityPage.insideLater', ...['early', 'talk', 'vote', 'behind'].map((id) => `communityPage.benefits.${id}`)),
    ],
    privacy: [
      row(...(privacy('basics') as [string, string])),
      row(
        'legal.privacy.collectLabel',
        ...['orderInfo', 'accountInfo', 'paymentInfo', 'reviews', 'restock', 'discord', 'cookies', 'attribution'].flatMap(privacy)
      ),
      row(
        'legal.privacy.sharedLabel',
        'legal.privacy.sharedIntro',
        ...['paymentProcessor', 'fulfillment', 'emailProvider', 'imageHost'].flatMap(privacy)
      ),
      row(...(privacy('retention') as [string, string])),
      {
        heading: t('legal.privacy.rightsLabel'),
        text: `${t('legal.privacy.rightsBodyBefore')} ${CONTACT_EMAIL} ${t('legal.privacy.rightsBodyAfter')}`,
      },
      row(...(privacy('children') as [string, string])),
      row('legal.changesLabel', 'legal.privacy.changesBody'),
      contact,
    ],
    terms: [
      row('legal.terms.agreementLabel', 'legal.terms.agreementBody'),
      row('legal.terms.ordersPaymentLabel', 'legal.terms.ordersPaymentBody'),
      row('footer.shipping', 'legal.terms.shippingBody'),
      row('footer.returns', 'legal.terms.returnsBodyBefore', 'footer.returns', 'legal.terms.returnsBodyAfter'),
      ...['discountCodes', 'accounts', 'ip', 'acceptableUse', 'liability', 'governingLaw'].map((id) =>
        row(`legal.terms.${id}Label`, `legal.terms.${id}Body`)
      ),
      row('legal.changesLabel', 'legal.terms.changesBody'),
      contact,
    ],
  }
}

// What a piece is made of, one line per fact, as on its product page. Colors
// made of something else are named, never covered by the general line.
export function plainSpecs(texts: Texts): Record<string, string[]> {
  const t = reader(texts)
  const fibres = (parts: [number, string][]) => parts.map(([percent, fibre]) => `${percent}% ${t(`specs.fibre.${fibre}`)}`).join(', ')
  return Object.fromEntries(
    PLACED_SLUGS.map((slug) => {
      const spec = garmentSpec({ slug, tags: [] })
      if (!spec) return [slug, []]
      return [
        slug,
        [
          `${t('specs.composition')}: ${fibres(compositionFor(spec, null))}`,
          ...Object.keys(spec.compositionByColor ?? {}).map((color) => `${color}: ${fibres(compositionFor(spec, color))}`),
          ...(spec.gsm && spec.ozPerSqYd ? [`${t('specs.weight')}: ${t('specs.weightValue', { gsm: spec.gsm, oz: spec.ozPerSqYd })}`] : []),
          ...(hasSleeveMark({ slug }) ? [`${t('specs.artwork')}: ${t('specs.sleeveMark')}`] : []),
          ...(spec.construction.length > 0 ? [`${t('specs.make')}: ${spec.construction.map((id) => t(`specs.construction.${id}`)).join(', ')}`] : []),
        ],
      ]
    })
  )
}
