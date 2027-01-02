import type { Order } from '../models/Order.js'
import type { Product } from '../models/Product.js'
import { productRepository } from '../data/productsDb.js'
import { localizedUrl } from './seo.js'
import { escapeHtml, localizedProductText } from './ssrHtml.js'

const RESEND_API_KEY = process.env.RESEND_API_KEY
const EMAIL_FROM = process.env.EMAIL_FROM || 'WITD <noreply@wakeinthedream.com>'
const NEWSLETTER_AUDIENCE_ID = process.env.RESEND_NEWSLETTER_AUDIENCE_ID
// Product photos are served from this same backend's own /products static
// route now (see scripts/migrate_product_images.cjs) — unlike the site's own
// pages, an email client has no "relative to this origin" context, so image
// src attributes need the full absolute URL.
const SITE_URL = process.env.FRONTEND_URL || 'https://wakeinthedream.com'

export const isEmailConfigured = Boolean(RESEND_API_KEY)
export const isNewsletterConfigured = Boolean(RESEND_API_KEY && NEWSLETTER_AUDIENCE_ID)

type Locale = 'en' | 'fr' | 'de' | 'es'

// Every order-lifecycle email goes out in the site's locale at checkout time
// (see Order['locale'], set in routes/checkout.ts from whatever language the
// customer was browsing in) — the print on the garment is always English;
// WITD's own words about it don't have to be. The verification-code email
// uses whatever locale the account page was on when it was requested (see
// routes/account.ts). Reuses the exact wording the storefront's cart/
// checkout already use for shared terms (subtotal/shipping/total/etc.) via
// src/i18n/locales/*.json, so an email receipt never says something
// different from what the site showed.
interface EmailCopy {
  shared: {
    orderNo: string
    trackingNo: string
    shippingTo: string
    qty: string
    tagline: string
    subtotal: string
    discount: string
    shipping: string
    free: string
    tax: string
    total: string
    trackPackage: string
  }
  verification: { subject: string; docTitle: string; title: string; subtitle: string; label: string; body: string }
  newsletterWelcome: {
    subject: string
    docTitle: string
    title: string
    subtitle: string
    label: string
    body: string
    bonusNote: string
    ctaLabel: string
    newDropEyebrow: string
    newDropCtaLabel: string
  }
  restock: { subjectPrefix: string; docTitle: string; title: string; subtitle: string; body: string; ctaLabel: string }
  confirmation: { subjectPrefix: string; docTitle: string; title: string; subtitle: string; footer: string }
  inProduction: { subjectPrefix: string; docTitle: string; title: string; subtitle: string; body: string }
  shipped: { subjectPrefix: string; docTitle: string; title: string; subtitle: string; body: (orderNumber: string) => string }
  delivered: { subjectPrefix: string; docTitle: string; title: string; subtitle: string; body: string; review: string }
}

// Real UTF-8 characters throughout, not HTML entities — the subject line is
// sent as plain text to Resend's API, never parsed as HTML, so an entity
// like "&eacute;" would show up literally as those six characters in a
// customer's inbox instead of "é". Every modern client (and Resend's API)
// handles UTF-8 subjects and bodies natively; the <meta charset="utf-8"> on
// the HTML shell below covers the body half of that.
const EMAIL_COPY: Record<Locale, EmailCopy> = {
  en: {
    shared: {
      orderNo: 'Order No.',
      trackingNo: 'Tracking No.',
      shippingTo: 'Shipping To',
      qty: 'Qty',
      tagline: 'The dream does not end. You wake up inside it.',
      subtotal: 'Subtotal',
      discount: 'Discount',
      shipping: 'Shipping',
      free: 'Free',
      tax: 'Tax',
      total: 'Total',
      trackPackage: 'Track Package',
    },
    verification: {
      subject: 'Your WITD verification code',
      docTitle: 'Verification Code — WITD',
      title: 'Verification Code',
      subtitle: 'A small proof you’re really here.',
      label: 'Verification&nbsp;Code',
      body: 'This code expires in 15 minutes. If you didn’t request this, you can safely ignore this email.',
    },
    newsletterWelcome: {
      subject: 'You’re awake. Here’s something for noticing.',
      docTitle: 'Welcome — WITD',
      title: 'Welcome',
      subtitle: 'Something for noticing.',
      label: 'Welcome&nbsp;Code',
      body: 'Most people skim and scroll past everything that lands in their inbox. You didn’t — so here’s something for the ones who actually read. 10% off your first order, one use, yours alone, valid for 30 days. We don’t send noise. When we do write, it’s because there’s a drop, a restock, or something worth saying.',
      bonusNote: 'There’s a shape waiting on the homepage. Connect all the dots — it stacks with this code, up to 30% off your first order.',
      ctaLabel: 'Connect All the Dots',
      newDropEyebrow: 'Before anyone else sees it',
      newDropCtaLabel: 'See the Drop',
    },
    restock: {
      subjectPrefix: 'Back in stock',
      docTitle: 'Back in Stock — WITD',
      title: 'It Came Back',
      subtitle: 'You asked us to tell you.',
      body: 'This is the one email you asked for. We have deleted your address from the list for this piece.',
      ctaLabel: 'See the Piece',
    },
    confirmation: {
      subjectPrefix: 'Order confirmed',
      docTitle: 'Order Confirmed — WITD',
      title: 'Order Confirmed',
      subtitle: 'You’re officially awake.',
      footer:
        'Ships in 3–5 business days. Keep this order number with your email on hand to verify the purchase for community access.',
    },
    inProduction: {
      subjectPrefix: 'Your order is in production',
      docTitle: 'In Production — WITD',
      title: 'In Production',
      subtitle: 'Your pieces are being made.',
      body: 'Your pieces are being made right now. We’ll send a tracking link the moment they ship.',
    },
    shipped: {
      subjectPrefix: 'Your order has shipped',
      docTitle: 'Order Shipped — WITD',
      title: 'On Its Way',
      subtitle: 'The dream is in transit.',
      body: (orderNumber) =>
        `Order ${orderNumber}. Delivery times vary by destination — the tracking link above has the latest from the carrier.`,
    },
    delivered: {
      subjectPrefix: 'Your order has arrived',
      docTitle: 'Delivered — WITD',
      title: 'Delivered',
      subtitle: 'It found you.',
      body: 'It found you. Keep this order number with your email on hand to verify the purchase for community access.',
      review: 'Write a review',
    },
  },
  fr: {
    shared: {
      orderNo: 'N° de Commande',
      trackingNo: 'N° de Suivi',
      shippingTo: 'Expédié À',
      qty: 'Qté',
      tagline: 'Le rêve ne se termine pas. Vous vous réveillez à l’intérieur.',
      subtotal: 'Sous-total',
      discount: 'Remise',
      shipping: 'Livraison',
      free: 'Gratuit',
      tax: 'Taxe',
      total: 'Total',
      trackPackage: 'Suivre le Colis',
    },
    verification: {
      subject: 'Votre code de vérification WITD',
      docTitle: 'Code de Vérification — WITD',
      title: 'Code de Vérification',
      subtitle: 'Une petite preuve que vous êtes bien là.',
      label: 'Code de Vérification',
      body: 'Ce code expire dans 15 minutes. Si vous n’avez pas demandé ceci, vous pouvez ignorer cet e-mail en toute sécurité.',
    },
    newsletterWelcome: {
      subject: 'Vous êtes éveillé. Voici quelque chose pour l’avoir remarqué.',
      docTitle: 'Bienvenue — WITD',
      title: 'Bienvenue',
      subtitle: 'Quelque chose pour l’avoir remarqué.',
      label: 'Code de Bienvenue',
      body: 'La plupart des gens survolent et défilent tout ce qui atterrit dans leur boîte de réception. Pas vous — voici donc quelque chose pour ceux qui lisent vraiment. 10 % de réduction sur votre première commande, à usage unique, rien qu’à vous, valable 30 jours. Nous n’envoyons pas de bruit. Quand nous écrivons, c’est qu’il y a un drop, un réassort, ou quelque chose qui vaut la peine d’être dit.',
      bonusNote: 'Une forme vous attend sur la page d’accueil. Reliez tous les points — ça se cumule avec ce code, jusqu’à 30 % de réduction sur votre première commande.',
      ctaLabel: 'Relier Tous les Points',
      newDropEyebrow: 'Avant que quiconque d’autre ne le voie',
      newDropCtaLabel: 'Voir le Drop',
    },
    restock: {
      subjectPrefix: 'De retour en stock',
      docTitle: 'De retour en stock — WITD',
      title: 'De retour',
      subtitle: 'Vous nous aviez demandé de vous prévenir.',
      body: 'C’est le seul e-mail que vous aviez demandé. Nous avons supprimé votre adresse de la liste pour cette pièce.',
      ctaLabel: 'Voir la pièce',
    },
    confirmation: {
      subjectPrefix: 'Commande confirmée',
      docTitle: 'Commande Confirmée — WITD',
      title: 'Commande Confirmée',
      subtitle: 'Vous êtes officiellement éveillé.',
      footer:
        'Expédition sous 3 à 5 jours ouvrés. Gardez ce numéro de commande avec votre e-mail à portée de main pour vérifier l’achat et accéder à la communauté.',
    },
    inProduction: {
      subjectPrefix: 'Votre commande est en production',
      docTitle: 'En Production — WITD',
      title: 'En Production',
      subtitle: 'Vos pièces sont en cours de fabrication.',
      body: 'Vos pièces sont fabriquées en ce moment même. Nous vous enverrons un lien de suivi dès leur expédition.',
    },
    shipped: {
      subjectPrefix: 'Votre commande a été expédiée',
      docTitle: 'Commande Expédiée — WITD',
      title: 'En Chemin',
      subtitle: 'Le rêve est en transit.',
      body: (orderNumber) =>
        `Commande ${orderNumber}. Les délais de livraison varient selon la destination — le lien de suivi ci-dessus affiche les dernières informations du transporteur.`,
    },
    delivered: {
      subjectPrefix: 'Votre commande est arrivée',
      docTitle: 'Livrée — WITD',
      title: 'Livrée',
      subtitle: 'Elle vous a trouvé.',
      body: 'Elle vous a trouvé. Gardez ce numéro de commande avec votre e-mail à portée de main pour vérifier l’achat et accéder à la communauté.',
      review: 'Écrire un avis',
    },
  },
  de: {
    shared: {
      orderNo: 'Bestellnr.',
      trackingNo: 'Sendungsnr.',
      shippingTo: 'Versand An',
      qty: 'Menge',
      tagline: 'Der Traum endet nicht. Sie erwachen in ihm.',
      subtotal: 'Zwischensumme',
      discount: 'Rabatt',
      shipping: 'Versand',
      free: 'Kostenlos',
      tax: 'Steuer',
      total: 'Gesamt',
      trackPackage: 'Sendung Verfolgen',
    },
    verification: {
      subject: 'Ihr WITD-Bestätigungscode',
      docTitle: 'Bestätigungscode — WITD',
      title: 'Bestätigungscode',
      subtitle: 'Ein kleiner Beweis, dass Sie wirklich hier sind.',
      label: 'Bestätigungscode',
      body: 'Dieser Code läuft in 15 Minuten ab. Wenn Sie dies nicht angefordert haben, können Sie diese E-Mail bedenkenlos ignorieren.',
    },
    newsletterWelcome: {
      subject: 'Sie sind wach. Hier ist etwas dafür, dass Sie es bemerkt haben.',
      docTitle: 'Willkommen — WITD',
      title: 'Willkommen',
      subtitle: 'Etwas dafür, dass Sie es bemerkt haben.',
      label: 'Willkommens-Code',
      body: 'Die meisten Menschen überfliegen und scrollen an allem vorbei, was in ihrem Posteingang landet. Sie nicht — hier ist also etwas für diejenigen, die wirklich lesen. 10 % Rabatt auf Ihre erste Bestellung, einmal einlösbar, nur für Sie, 30 Tage gültig. Wir senden keinen Lärm. Wenn wir schreiben, dann weil es einen Drop, einen Restock oder etwas Erwähnenswertes gibt.',
      bonusNote: 'Auf der Startseite wartet eine Form. Verbinden Sie alle Punkte — das kombiniert sich mit diesem Code, bis zu 30 % Rabatt auf Ihre erste Bestellung.',
      ctaLabel: 'Alle Punkte Verbinden',
      newDropEyebrow: 'Bevor es sonst jemand sieht',
      newDropCtaLabel: 'Den Drop Ansehen',
    },
    restock: {
      subjectPrefix: 'Wieder vorrätig',
      docTitle: 'Wieder vorrätig — WITD',
      title: 'Wieder da',
      subtitle: 'Sie wollten, dass wir Bescheid geben.',
      body: 'Das ist die eine E-Mail, um die Sie gebeten haben. Ihre Adresse haben wir von der Liste für dieses Teil gelöscht.',
      ctaLabel: 'Zum Teil',
    },
    confirmation: {
      subjectPrefix: 'Bestellung bestätigt',
      docTitle: 'Bestellung Bestätigt — WITD',
      title: 'Bestellung Bestätigt',
      subtitle: 'Sie sind offiziell erwacht.',
      footer:
        'Versand innerhalb von 3–5 Werktagen. Halten Sie diese Bestellnummer zusammen mit Ihrer E-Mail bereit, um den Kauf für den Community-Zugang zu bestätigen.',
    },
    inProduction: {
      subjectPrefix: 'Ihre Bestellung wird gefertigt',
      docTitle: 'In Produktion — WITD',
      title: 'In Produktion',
      subtitle: 'Ihre Teile werden gerade gefertigt.',
      body: 'Ihre Teile werden gerade jetzt hergestellt. Sobald sie versandt werden, senden wir Ihnen einen Tracking-Link.',
    },
    shipped: {
      subjectPrefix: 'Ihre Bestellung wurde versandt',
      docTitle: 'Bestellung Versandt — WITD',
      title: 'Unterwegs',
      subtitle: 'Der Traum ist unterwegs.',
      body: (orderNumber) =>
        `Bestellung ${orderNumber}. Die Lieferzeiten variieren je nach Ziel — der Tracking-Link oben zeigt die neuesten Informationen des Zustelldienstes.`,
    },
    delivered: {
      subjectPrefix: 'Ihre Bestellung ist angekommen',
      docTitle: 'Zugestellt — WITD',
      title: 'Zugestellt',
      subtitle: 'Es hat Sie gefunden.',
      body: 'Es hat Sie gefunden. Halten Sie diese Bestellnummer zusammen mit Ihrer E-Mail bereit, um den Kauf für den Community-Zugang zu bestätigen.',
      review: 'Bewertung schreiben',
    },
  },
  es: {
    shared: {
      orderNo: 'N.º de Pedido',
      trackingNo: 'N.º de Seguimiento',
      shippingTo: 'Enviado A',
      qty: 'Cant.',
      tagline: 'El sueño no termina. Despiertas dentro de él.',
      subtotal: 'Subtotal',
      discount: 'Descuento',
      shipping: 'Envío',
      free: 'Gratis',
      tax: 'Impuesto',
      total: 'Total',
      trackPackage: 'Rastrear Paquete',
    },
    verification: {
      subject: 'Tu código de verificación de WITD',
      docTitle: 'Código de Verificación — WITD',
      title: 'Código de Verificación',
      subtitle: 'Una pequeña prueba de que realmente estás aquí.',
      label: 'Código de Verificación',
      body: 'Este código caduca en 15 minutos. Si no lo solicitaste, puedes ignorar este correo con tranquilidad.',
    },
    newsletterWelcome: {
      subject: 'Estás despierto. Aquí tienes algo por darte cuenta.',
      docTitle: 'Bienvenida — WITD',
      title: 'Bienvenida',
      subtitle: 'Algo por darte cuenta.',
      label: 'Código de Bienvenida',
      body: 'La mayoría de las personas hojean y pasan de largo todo lo que llega a su bandeja de entrada. Tú no — así que aquí tienes algo para quienes realmente leen. 10% de descuento en tu primer pedido, de un solo uso, solo para ti, válido por 30 días. No enviamos ruido. Cuando escribimos, es porque hay un lanzamiento, una reposición, o algo que vale la pena decir.',
      bonusNote: 'Hay una forma esperando en la página de inicio. Conecta todos los puntos — se combina con este código, hasta un 30% de descuento en tu primer pedido.',
      ctaLabel: 'Conectar Todos los Puntos',
      newDropEyebrow: 'Antes de que nadie más lo vea',
      newDropCtaLabel: 'Ver el Drop',
    },
    restock: {
      subjectPrefix: 'Disponible de nuevo',
      docTitle: 'Disponible de nuevo — WITD',
      title: 'Ha vuelto',
      subtitle: 'Nos pediste que te avisáramos.',
      body: 'Este es el único correo que pediste. Hemos borrado tu dirección de la lista de esta prenda.',
      ctaLabel: 'Ver la prenda',
    },
    confirmation: {
      subjectPrefix: 'Pedido confirmado',
      docTitle: 'Pedido Confirmado — WITD',
      title: 'Pedido Confirmado',
      subtitle: 'Oficialmente has despertado.',
      footer:
        'Se envía en 3–5 días hábiles. Ten a mano este número de pedido junto con tu correo para verificar la compra y acceder a la comunidad.',
    },
    inProduction: {
      subjectPrefix: 'Tu pedido está en producción',
      docTitle: 'En Producción — WITD',
      title: 'En Producción',
      subtitle: 'Tus piezas se están haciendo.',
      body: 'Tus piezas se están fabricando en este momento. Te enviaremos un enlace de seguimiento en cuanto se envíen.',
    },
    shipped: {
      subjectPrefix: 'Tu pedido ha sido enviado',
      docTitle: 'Pedido Enviado — WITD',
      title: 'En Camino',
      subtitle: 'El sueño está en tránsito.',
      body: (orderNumber) =>
        `Pedido ${orderNumber}. Los tiempos de entrega varían según el destino — el enlace de seguimiento de arriba tiene la información más reciente del transportista.`,
    },
    delivered: {
      subjectPrefix: 'Tu pedido ha llegado',
      docTitle: 'Entregado — WITD',
      title: 'Entregado',
      subtitle: 'Te encontró.',
      body: 'Te encontró. Ten a mano este número de pedido junto con tu correo para verificar la compra y acceder a la comunidad.',
      review: 'Escribir una reseña',
    },
  },
}

function copyFor(locale: string | undefined): EmailCopy {
  return EMAIL_COPY[locale as Locale] ?? EMAIL_COPY.en
}

// Same reasoning as src/lib/productImage.ts on the frontend: photos are
// pre-rendered locally (scripts/migrate_product_images.cjs) into every fixed
// size actually used, including these 112x140 / 96x120 email sizes — already
// flattened onto the brand's dark canvas and encoded as JPEG, which is what
// keeps emails small and renders reliably in Outlook and other clients that
// don't handle transparency or modern formats well.
//
// Unlike the frontend's version, an email has no "relative to this site"
// context, so a relative base (the bulk-migrated catalog's `/products/...`
// paths) needs SITE_URL prepended to become a real <img src>. A product
// added through the admin panel instead stores a full R2 URL already (see
// uploadProductImage in lib/r2.ts) — prepending SITE_URL to that just
// concatenates two URLs into one broken one, which is exactly what silently
// broke every admin-uploaded product's photo in every order email (caught
// from a real customer-facing screenshot: a blank/broken image where
// "Illusion of Knowing" should have been, while the bulk-migrated items in
// the same email rendered fine).
function productImage(base: string, width: number, height: number): string {
  const absoluteBase = /^https?:\/\//.test(base) ? base : `${SITE_URL}${base}`
  return `${absoluteBase}-${width}x${height}.jpg`
}

// Shared visual language for every transactional email — one dark card on a
// starfield void, one serif/sans pairing, one wordmark. Email-safe font
// stacks: a serif display face for anything that wants the site's Fraunces
// feel, and system sans for everything else. No webfont is loaded — Outlook,
// most webmail, and many mobile mail apps strip <link>/@import in email, so
// designing around the fallback (not the enhancement) is what actually keeps
// this consistent everywhere.
const serif = `Georgia, 'Times New Roman', Times, serif`
const sans = `-apple-system, 'Segoe UI', Helvetica, Arial, sans-serif`
const ink = '#F4F2EC' // primary text
const mist = '#9A968D' // secondary text — one muted tone only, not three
const line = '#242019' // hairline dividers
const bg = '#0B0B0A'
const card = '#100F0C' // a hair lighter than bg, just enough to read as a card

// A quiet easter egg, not a feature: a faint scattered-dot "starfield" on
// the void around the card, never on the card itself (that stays clean and
// readable). Pure CSS radial-gradient, no image — clients that ignore
// background-image (Outlook chief among them) just fall back to the solid
// bg color already in use, no broken-image risk either way.
const starfield = `background-color: ${bg}; background-image: radial-gradient(circle, rgba(154,150,141,0.12) 1px, transparent 1.4px); background-size: 25px 25px; background-position: 6px 4px;`

const hairlineRule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
  <tr><td style="height: 1px; line-height: 1px; font-size: 1px; background: ${line};">&nbsp;</td></tr>
  <tr><td style="height: 3px; line-height: 1px; font-size: 1px;">&nbsp;</td></tr>
  <tr><td style="height: 1px; line-height: 1px; font-size: 1px; background: ${line};">&nbsp;</td></tr>
</table>`

// Wraps a card's inner content (everything between the title/subtitle and
// the closing tagline) in the shared wordmark + card + footer shell used by
// every email this brand sends. `title`/`subtitle` render exactly like
// "Order Confirmed" / "You're officially awake." did originally.
function renderEmailShell(opts: { lang: Locale; docTitle: string; title: string; subtitle: string; bodyHtml: string; tagline: string }): string {
  const { lang, docTitle, title, subtitle, bodyHtml, tagline } = opts
  return `<!doctype html>
<html lang="${lang}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="dark" />
    <title>${docTitle}</title>
  </head>
  <body style="margin: 0; padding: 0; ${starfield}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="${starfield}">
      <tr>
        <td align="center" style="padding: 48px 16px; ${starfield}">

          <!-- Wordmark -->
          <table role="presentation" width="100%" style="max-width: 520px;" cellpadding="0" cellspacing="0">
            <tr>
              <td align="center" style="padding-bottom: 40px;">
                <span style="font-family: ${sans}; font-size: 12px; letter-spacing: 3px; color: ${mist};">&#9651;&nbsp;&nbsp;</span><span style="font-family: ${sans}; font-size: 13px; letter-spacing: 7px; color: ${ink};">WITD</span><span style="font-family: ${sans}; font-size: 12px; letter-spacing: 3px; color: ${mist};">&nbsp;&nbsp;&#9661;</span>
              </td>
            </tr>
          </table>

          <!-- Card -->
          <table role="presentation" width="100%" style="max-width: 520px; background: ${card}; border: 1px solid ${line};" cellpadding="0" cellspacing="0">

            <tr>
              <td align="center" style="padding: 52px 36px 8px;">
                <h1 style="margin: 0; font-family: ${serif}; font-weight: 400; font-size: 32px; line-height: 1.25; color: ${ink};">
                  ${title}
                </h1>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding: 0 36px 40px;">
                <p style="margin: 0; font-family: ${serif}; font-style: italic; font-size: 15px; color: ${mist};">
                  ${subtitle}
                </p>
              </td>
            </tr>

            ${bodyHtml}

            <tr>
              <td align="center" style="padding: 44px 36px 44px;">
                <p style="margin: 0 0 14px; font-family: ${sans}; font-size: 13px; color: #3A362D;">&#9671;</p>
                <p style="margin: 0; font-family: ${serif}; font-style: italic; font-size: 13px; color: ${mist};">
                  ${tagline}
                </p>
              </td>
            </tr>

          </table>

          <table role="presentation" width="100%" style="max-width: 520px;" cellpadding="0" cellspacing="0">
            <tr>
              <td align="center" style="padding-top: 28px;">
                <p style="margin: 0; font-family: ${sans}; font-size: 11px; color: #4D4A42;">Wake In The Dream &middot; wakeinthedream.com</p>
              </td>
            </tr>
          </table>

        </td>
      </tr>
    </table>
  </body>
</html>`
}

// Returns Resend's own id for the sent message — the only identifier its
// delivery webhook (routes/webhooks.ts) carries back, so callers that care
// about delivery/bounce status (see sendVerificationEmail) need to keep it.
async function sendEmail(to: string, subject: string, html: string): Promise<string> {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: EMAIL_FROM, to, subject, html }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Failed to send email (${res.status}): ${text}`)
  }
  const data = (await res.json().catch(() => ({}))) as { id?: string }
  return data.id ?? ''
}

// Without a RESEND_API_KEY (not yet provided — see CLAUDE.md), verification
// still works end-to-end in dev: the code just lands in the server log
// instead of an inbox, mirroring how MockProvider stands in for
// Printful/Printify until real fulfillment keys are set.
export async function sendVerificationEmail(to: string, code: string, locale: string = 'en'): Promise<string | null> {
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — verification code for ${to}: ${code}`)
    return null
  }

  const c = copyFor(locale)

  const bodyHtml = `
    <tr>
      <td style="padding: 0 36px;">
        ${hairlineRule}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding: 22px 0; font-family: ${sans}; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: ${mist};">
              ${c.verification.label}<br />
              <span style="font-size: 22px; letter-spacing: 6px; color: ${ink}; white-space: nowrap;">${code}</span>
            </td>
          </tr>
        </table>
        ${hairlineRule}
      </td>
    </tr>

    <tr>
      <td style="padding: 36px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.verification.body}
        </p>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: (locale as Locale) in EMAIL_COPY ? (locale as Locale) : 'en',
    docTitle: c.verification.docTitle,
    title: c.verification.title,
    subtitle: c.verification.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  return sendEmail(to, c.verification.subject, html)
}

// The one email a shopper asked for on a sold-out piece (lib/restock.ts).
export async function sendRestockEmail(to: string, product: Product, locale: string = 'en'): Promise<string> {
  const lang: Locale = (locale as Locale) in EMAIL_COPY ? (locale as Locale) : 'en'
  const c = copyFor(lang).restock
  const { name } = localizedProductText(product, lang)
  const url = `${localizedUrl(`/product/${encodeURIComponent(product.slug)}`, lang)}?s=em`
  const photo = product.imagesByColor[product.colors[0]]?.[0] ?? product.images[0]
  const bodyHtml = `
    <tr>
      <td align="center" style="padding: 0 36px;">
        ${photo ? `<img src="${escapeHtml(productImage(photo, 200, 240))}" width="140" height="168" alt="" style="display: block; border: 1px solid ${line};" />` : ''}
        <p style="margin: 16px 0 0; font-family: ${serif}; font-size: 20px; color: ${ink};">${escapeHtml(name)}</p>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding: 24px 36px 0;">
        <a href="${url}" style="display: inline-block; font-family: ${sans}; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: ${ink}; border: 1px solid ${mist}; padding: 14px 32px;">${c.ctaLabel}</a>
      </td>
    </tr>
    <tr>
      <td style="padding: 28px 36px 0;">
        <p style="margin: 0; text-align: center; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">${c.body}</p>
      </td>
    </tr>`
  const html = renderEmailShell({ lang, docTitle: c.docTitle, title: c.title, subtitle: c.subtitle, bodyHtml, tagline: copyFor(lang).shared.tagline })
  return sendEmail(to, `${c.subjectPrefix}: ${name}`, html)
}

// Fired once from routes/newsletter.ts, only for a genuinely new subscriber
// (checked against Resend's own Audience before this is ever called) — never
// re-sent on a repeat signup with the same email, which is also what keeps
// someone from re-subscribing to mint themselves a fresh 10% code.
// Finds whatever "drop" is currently early-access only (visibility:
// 'unlisted' — see models/Product.ts), so the welcome email always points at
// whatever is newest without anyone having to edit this file per drop. Picks
// by collection, not by product, since one drop is usually several blanks/
// colorways sharing a collection name (see routes/products.ts's
// by-collection lookup, which this URL feeds). Returns null if nothing is
// currently unlisted — the welcome email just skips this section then.
async function latestUnlistedDrop(): Promise<{ collection: string; image: string } | null> {
  const products = await productRepository.findAll()
  const unlisted = products.filter((p) => p.visibility === 'unlisted')
  if (unlisted.length === 0) return null
  unlisted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  const latest = unlisted[0]
  const image = latest.imagesByColor[latest.colors[0]]?.[0] ?? latest.images[0]
  return { collection: latest.collection, image }
}

export async function sendNewsletterWelcomeEmail(
  to: string,
  code: string,
  expiresAt: string,
  locale: string = 'en'
): Promise<string | null> {
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — newsletter welcome code for ${to}: ${code}`)
    return null
  }

  const c = copyFor(locale)
  // Mirrors the frontend's localizePath() (src/lib/locale.ts) — English
  // carries no prefix, fr/de/es do.
  const resolvedLocale: Locale = (locale as Locale) in EMAIL_COPY ? (locale as Locale) : 'en'
  // ?s=em tags this click with the 'em' traffic source (see
  // server/src/lib/traffic.ts) so Admin Traffic can show how many visits —
  // and first orders — actually came from this specific email, same as any
  // ?s= link shared on social. ?wc=/?wce= hand the code itself to
  // WelcomeCouponMarker (src/App.tsx), which drops it into localStorage so
  // Checkout.tsx prefills it automatically — clicking is enough, no
  // copy-pasting. #quest scrolls straight to the shape-trace game (via the
  // existing ScrollToTop hash handler) so the second, stackable 20% code is
  // one tracing away instead of a scroll-and-search.
  const homeUrl = `${SITE_URL}${resolvedLocale === 'en' ? '' : `/${resolvedLocale}`}?s=em&wc=${encodeURIComponent(code)}&wce=${new Date(expiresAt).getTime()}#quest`
  const drop = await latestUnlistedDrop().catch(() => null)
  const dropUrl = drop
    ? `${SITE_URL}${resolvedLocale === 'en' ? '' : `/${resolvedLocale}`}/drop/${encodeURIComponent(drop.collection)}?s=em`
    : null

  const dropHtml = drop
    ? `
    <tr>
      <td style="padding: 28px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding-bottom: 16px;">
              <img src="${productImage(drop.image, 200, 240)}" width="140" height="168" alt="" style="display: block; border: 1px solid ${line};" />
            </td>
          </tr>
        </table>
        <p style="margin: 0 0 6px; text-align: center; font-family: ${sans}; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: ${mist};">
          ${c.newsletterWelcome.newDropEyebrow}
        </p>
        <p style="margin: 0; text-align: center; font-family: ${serif}; font-size: 20px; color: ${ink};">
          ${drop.collection}
        </p>
      </td>
    </tr>
    <tr>
      <td align="center" style="padding: 16px 36px 0;">
        <a href="${dropUrl}" style="display: inline-block; font-family: ${sans}; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: ${ink}; border: 1px solid ${mist}; padding: 14px 32px;">
          ${c.newsletterWelcome.newDropCtaLabel}
        </a>
      </td>
    </tr>`
    : ''

  const bodyHtml = `
    ${dropHtml}
    <tr>
      <td style="padding: 0 36px;">
        ${hairlineRule}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding: 22px 0; font-family: ${sans}; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: ${mist};">
              ${c.newsletterWelcome.label}<br />
              <span style="font-size: 22px; letter-spacing: 6px; color: ${ink}; white-space: nowrap;">${code}</span>
            </td>
          </tr>
        </table>
        ${hairlineRule}
      </td>
    </tr>

    <tr>
      <td style="padding: 36px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.newsletterWelcome.body}
        </p>
      </td>
    </tr>

    <tr>
      <td style="padding: 20px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.newsletterWelcome.bonusNote}
        </p>
      </td>
    </tr>

    <tr>
      <td align="center" style="padding: 24px 36px 0;">
        <a href="${homeUrl}" style="display: inline-block; font-family: ${sans}; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: ${ink}; border: 1px solid ${mist}; padding: 14px 32px;">
          ${c.newsletterWelcome.ctaLabel}
        </a>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: resolvedLocale,
    docTitle: c.newsletterWelcome.docTitle,
    title: c.newsletterWelcome.title,
    subtitle: c.newsletterWelcome.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  return sendEmail(to, c.newsletterWelcome.subject, html)
}

const formatMoney = (amount: number, currency: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(amount)

// Fired from the Stripe webhook once an order is marked paid — the only
// customer-facing confirmation that an order went through, since the
// on-site /order-confirmation page is only reachable immediately after the
// Stripe redirect and can't be revisited later. Mirrors sendVerificationEmail's
// log-instead-of-send fallback when Resend isn't configured.
export async function sendOrderConfirmationEmail(order: Order): Promise<void> {
  const to = order.customer.email
  if (!to) {
    console.warn(`[email] Order ${order.orderNumber} has no customer email — skipping confirmation.`)
    return
  }
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — order confirmation for ${order.orderNumber} not sent.`)
    return
  }

  const c = copyFor(order.locale)

  // Product photos are already flattened to a fixed 4:5 ratio on the brand's
  // dark background (see scripts/migrate_product_images.cjs), so a plain
  // width/height resize to another 4:5 box (56x70) never distorts or needs
  // cropping — no object-fit required, which email clients support
  // inconsistently anyway.
  const itemRows = order.items
    .map(
      (item, i) => `
        <tr>
          <td style="padding: ${i === 0 ? '0' : '26px'} 0 26px; ${i === order.items.length - 1 ? '' : `border-bottom: 1px solid ${line};`} vertical-align: top;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                ${
                  item.image
                    ? `<td style="width: 56px; padding-right: 16px; vertical-align: top;">
                        <img src="${productImage(item.image!, 112, 140)}" width="56" height="70" alt="" style="display: block; border: 1px solid ${line};" />
                      </td>`
                    : ''
                }
                <td style="font-family: ${serif}; font-size: 16px; color: ${ink}; vertical-align: top;">
                  ${item.name}
                  <div style="font-family: ${sans}; font-size: 12px; color: ${mist}; margin-top: 5px; letter-spacing: 0.2px;">
                    ${item.color} &nbsp;&middot;&nbsp; ${item.size} &nbsp;&middot;&nbsp; ${c.shared.qty} ${item.quantity}
                  </div>
                </td>
                <td style="font-family: ${sans}; font-size: 14px; color: ${ink}; text-align: right; white-space: nowrap; vertical-align: top; padding-left: 16px;">
                  ${formatMoney(item.unitPrice * item.quantity, order.currency)}
                </td>
              </tr>
            </table>
          </td>
        </tr>`
    )
    .join('')

  const summaryRow = (label: string, value: string) => `
    <tr>
      <td style="padding: 5px 0; font-family: ${sans}; font-size: 13px; color: ${mist};">${label}</td>
      <td style="padding: 5px 0; font-family: ${sans}; font-size: 13px; color: ${mist}; text-align: right;">${value}</td>
    </tr>`

  const addr = order.shippingAddress
  const addressSection = addr
    ? `
      <tr>
        <td style="padding: 32px 36px 0;">
          <p style="margin: 0 0 12px; font-family: ${sans}; font-size: 10px; letter-spacing: 1.8px; text-transform: uppercase; color: ${mist};">${c.shared.shippingTo}</p>
          <p style="margin: 0 0 3px; font-family: ${sans}; font-size: 14px; color: ${ink};">${addr.name ?? ''}</p>
          <p style="margin: 0; font-family: ${sans}; font-size: 13px; line-height: 1.7; color: ${mist};">
            ${addr.line1 ?? ''}${addr.line2 ? `, ${addr.line2}` : ''}<br />
            ${[addr.city, addr.state, addr.postalCode].filter(Boolean).join(', ')}<br />
            ${addr.country ?? ''}
          </p>
        </td>
      </tr>`
    : ''

  const bodyHtml = `
    <tr>
      <td style="padding: 0 36px;">
        ${hairlineRule}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding: 22px 0; font-family: ${sans}; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: ${mist};">
              ${c.shared.orderNo}<br />
              <span style="font-size: 15px; letter-spacing: 3px; color: ${ink};">${order.orderNumber}</span>
            </td>
          </tr>
        </table>
        ${hairlineRule}
      </td>
    </tr>

    <tr>
      <td style="padding: 36px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${itemRows}
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding: 28px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${summaryRow(c.shared.subtotal, formatMoney(order.subtotal, order.currency))}
          ${order.discount > 0 ? summaryRow(c.shared.discount, `&minus;${formatMoney(order.discount, order.currency)}`) : ''}
          ${summaryRow(c.shared.shipping, order.shipping === 0 ? c.shared.free : formatMoney(order.shipping, order.currency))}
          ${order.tax > 0 ? summaryRow(c.shared.tax, formatMoney(order.tax, order.currency)) : ''}
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding: 16px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top: 1px solid ${line};">
          <tr>
            <td style="padding-top: 16px; font-family: ${sans}; font-size: 15px; color: ${ink};">${c.shared.total}</td>
            <td style="padding-top: 16px; font-family: ${sans}; font-size: 15px; color: ${ink}; text-align: right;">${formatMoney(order.total, order.currency)}</td>
          </tr>
        </table>
      </td>
    </tr>

    ${addressSection}

    <tr>
      <td style="padding: 36px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.confirmation.footer}
        </p>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: (order.locale as Locale) in EMAIL_COPY ? (order.locale as Locale) : 'en',
    docTitle: c.confirmation.docTitle,
    title: c.confirmation.title,
    subtitle: c.confirmation.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  await sendEmail(to, `${c.confirmation.subjectPrefix} — ${order.orderNumber}`, html)
}

// Compact item list (no price — these fire after checkout, not at it) shared
// by every fulfillment-lifecycle email below.
function renderItemList(order: Order, qtyLabel: string): string {
  return order.items
    .map(
      (item, i) => `
        <tr>
          <td style="padding: ${i === 0 ? '0' : '18px'} 0 18px; ${i === order.items.length - 1 ? '' : `border-bottom: 1px solid ${line};`} vertical-align: top;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
              <tr>
                ${
                  item.image
                    ? `<td style="width: 48px; padding-right: 14px; vertical-align: top;">
                        <img src="${productImage(item.image!, 96, 120)}" width="48" height="60" alt="" style="display: block; border: 1px solid ${line};" />
                      </td>`
                    : ''
                }
                <td style="font-family: ${serif}; font-size: 15px; color: ${ink}; vertical-align: top;">
                  ${item.name}
                  <div style="font-family: ${sans}; font-size: 12px; color: ${mist}; margin-top: 4px; letter-spacing: 0.2px;">
                    ${item.color} &nbsp;&middot;&nbsp; ${item.size} &nbsp;&middot;&nbsp; ${qtyLabel} ${item.quantity}
                  </div>
                </td>
              </tr>
            </table>
          </td>
        </tr>`
    )
    .join('')
}

// Shared by every fulfillment-lifecycle email (production/shipped/delivered)
// — same seal-block treatment the order-confirmation email uses for its
// order number, just showing whatever's most relevant at this stage.
function renderSealBlock(label: string, value: string): string {
  return `
    <tr>
      <td style="padding: 0 36px;">
        ${hairlineRule}
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td align="center" style="padding: 22px 0; font-family: ${sans}; font-size: 10px; letter-spacing: 2px; text-transform: uppercase; color: ${mist};">
              ${label}<br />
              <span style="font-size: 15px; letter-spacing: 3px; color: ${ink};">${value}</span>
            </td>
          </tr>
        </table>
        ${hairlineRule}
      </td>
    </tr>`
}

// Fired when fulfillmentStatus transitions to 'in_production' — Printful's
// order_updated webhook reports this when their status becomes "inprocess"
// (see routes/webhooks.ts). Lets the customer know the order moved past
// "placed" into actually being made, before there's a tracking number yet.
export async function sendInProductionEmail(order: Order): Promise<void> {
  const to = order.customer.email
  if (!to) {
    console.warn(`[email] Order ${order.orderNumber} has no customer email — skipping production notice.`)
    return
  }
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — production notice for ${order.orderNumber} not sent.`)
    return
  }

  const c = copyFor(order.locale)

  const bodyHtml = `
    ${renderSealBlock(c.shared.orderNo, order.orderNumber)}

    <tr>
      <td style="padding: 36px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${renderItemList(order, c.shared.qty)}
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding: 32px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.inProduction.body}
        </p>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: (order.locale as Locale) in EMAIL_COPY ? (order.locale as Locale) : 'en',
    docTitle: c.inProduction.docTitle,
    title: c.inProduction.title,
    subtitle: c.inProduction.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  await sendEmail(to, `${c.inProduction.subjectPrefix} — ${order.orderNumber}`, html)
}

// Fired when fulfillmentStatus transitions to 'shipped' — either the
// Printful webhook (routes/webhooks.ts) or a manual admin edit
// (routes/admin.ts) can trigger that transition, so both call this. Without
// it, a customer's only way to learn their order shipped was to go check
// the account page themselves; nothing ever pushed the news to them.
export async function sendShippingNotificationEmail(order: Order): Promise<void> {
  const to = order.customer.email
  if (!to) {
    console.warn(`[email] Order ${order.orderNumber} has no customer email — skipping shipping notice.`)
    return
  }
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — shipping notice for ${order.orderNumber} not sent.`)
    return
  }

  const c = copyFor(order.locale)

  const trackButton = order.trackingUrl
    ? `<tr>
        <td align="center" style="padding: 24px 36px 0;">
          <a href="${order.trackingUrl}" style="display: inline-block; font-family: ${sans}; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: ${ink}; border: 1px solid ${mist}; padding: 14px 32px;">
            ${c.shared.trackPackage}
          </a>
        </td>
      </tr>`
    : ''

  const bodyHtml = `
    ${renderSealBlock(order.trackingNumber ? c.shared.trackingNo : c.shared.orderNo, order.trackingNumber ?? order.orderNumber)}

    ${trackButton}

    <tr>
      <td style="padding: 36px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${renderItemList(order, c.shared.qty)}
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding: 32px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.shipped.body(order.orderNumber)}
        </p>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: (order.locale as Locale) in EMAIL_COPY ? (order.locale as Locale) : 'en',
    docTitle: c.shipped.docTitle,
    title: c.shipped.title,
    subtitle: c.shipped.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  await sendEmail(to, `${c.shipped.subjectPrefix} — ${order.orderNumber}`, html)
}

// Fired when fulfillmentStatus transitions to 'delivered'. Printful has no
// reliable "delivered" signal of its own (that's carrier-level, not
// fulfillment-level), so unlike the two emails above, nothing calls this
// automatically from the Printful webhook today — it only fires from a
// manual admin edit (routes/admin.ts), once someone's actually confirmed
// via the tracking link that the package arrived.
export async function sendDeliveredEmail(order: Order): Promise<void> {
  const to = order.customer.email
  if (!to) {
    console.warn(`[email] Order ${order.orderNumber} has no customer email — skipping delivered notice.`)
    return
  }
  if (!isEmailConfigured) {
    console.warn(`[email] RESEND_API_KEY not set — delivered notice for ${order.orderNumber} not sent.`)
    return
  }

  const c = copyFor(order.locale)
  const reviewUrl = `${SITE_URL}${order.locale === 'en' ? '' : `/${order.locale}`}/review?order=${encodeURIComponent(order.orderNumber)}`

  const bodyHtml = `
    ${renderSealBlock(c.shared.orderNo, order.orderNumber)}

    <tr>
      <td style="padding: 36px 36px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${renderItemList(order, c.shared.qty)}
        </table>
      </td>
    </tr>

    <tr>
      <td style="padding: 32px 36px 0;">
        <p style="margin: 0; font-family: ${sans}; font-size: 12px; line-height: 1.8; color: ${mist};">
          ${c.delivered.body}
        </p>
      </td>
    </tr>

    <tr>
      <td align="center" style="padding: 28px 36px 0;">
        <a href="${reviewUrl}" style="display: inline-block; font-family: ${sans}; font-size: 11px; letter-spacing: 2px; text-transform: uppercase; color: ${ink}; border: 1px solid ${mist}; padding: 14px 32px;">
          ${c.delivered.review}
        </a>
      </td>
    </tr>`

  const html = renderEmailShell({
    lang: (order.locale as Locale) in EMAIL_COPY ? (order.locale as Locale) : 'en',
    docTitle: c.delivered.docTitle,
    title: c.delivered.title,
    subtitle: c.delivered.subtitle,
    bodyHtml,
    tagline: c.shared.tagline,
  })

  await sendEmail(to, `${c.delivered.subjectPrefix} — ${order.orderNumber}`, html)
}

// Adds an address to the Resend Audience backing the "Enter the dream"
// Checked *before* subscribeToNewsletter — its upsert-by-email behavior
// means we can't tell new-vs-repeat from that call's own result, and the
// welcome coupon (routes/newsletter.ts) must only ever be issued once per
// address, not on every re-submit of the same signup form.
export async function isNewNewsletterContact(email: string): Promise<boolean> {
  if (!isNewsletterConfigured) return false
  const res = await fetch(`https://api.resend.com/audiences/${NEWSLETTER_AUDIENCE_ID}/contacts/${encodeURIComponent(email)}`, {
    headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
  })
  if (res.status === 404) return true
  if (res.ok) return false
  // An unexpected error (rate limit, Resend outage) shouldn't block the
  // actual subscribe call below it — err toward not re-issuing a coupon
  // rather than risking one per failed lookup.
  const text = await res.text().catch(() => '')
  console.error(`Could not check newsletter contact (${res.status}): ${text}`)
  return false
}

// newsletter signup (see Newsletter.tsx). Resend's contacts endpoint upserts
// by email, so re-subscribing an existing address is a harmless no-op.
export async function subscribeToNewsletter(email: string): Promise<void> {
  if (!isNewsletterConfigured) {
    throw new Error('Newsletter signup is not configured (RESEND_NEWSLETTER_AUDIENCE_ID missing).')
  }

  const res = await fetch(`https://api.resend.com/audiences/${NEWSLETTER_AUDIENCE_ID}/contacts`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, unsubscribed: false }),
  })

  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Failed to subscribe to newsletter (${res.status}): ${text}`)
  }
}

export interface NewsletterContact {
  email: string
  createdAt: string
  unsubscribed: boolean
}

// Signups go straight into Resend's own Audience (see subscribeToNewsletter
// above) — we never store them ourselves, so the admin Newsletter tab reads
// the list back from Resend rather than keeping a second copy in sync.
export async function listNewsletterContacts(): Promise<NewsletterContact[]> {
  if (!isNewsletterConfigured) {
    throw new Error('Newsletter signup is not configured (RESEND_NEWSLETTER_AUDIENCE_ID missing).')
  }

  const res = await fetch(`https://api.resend.com/audiences/${NEWSLETTER_AUDIENCE_ID}/contacts`, {
    headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
  })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(`Failed to list newsletter contacts (${res.status}): ${text}`)
  }
  const data = (await res.json()) as { data: { email: string; created_at: string; unsubscribed: boolean }[] }
  return data.data
    .map((c) => ({ email: c.email, createdAt: c.created_at, unsubscribed: c.unsubscribed }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
