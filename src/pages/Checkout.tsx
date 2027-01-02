import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { LL } from '@/components/LL'
import { track, trackEvent } from '@/lib/track'
import { adEvent } from '@/lib/adEvents'
import { useCart } from '@/hooks/useCart'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'
import { formatPrice } from '@/lib/format'
import { CONTACT_EMAIL, calculateShipping } from '@/lib/store'
import { useLocale } from '@/hooks/useLocale'
import { useFilterLabels } from '@/hooks/useFilterLabels'
import { useProducts } from '@/hooks/useProducts'
import { localizedProductText } from '@/lib/productText'
import { sizeLabel } from '@/lib/sizeLabel'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { ChevronDown } from '@/components/icons'

function CheckoutSteps({ current }: { current: number }) {
  const { t } = useLocale()
  const steps = [t('checkout.stepCart'), t('checkout.stepDetails'), t('checkout.stepPayment'), t('checkout.stepDone')]
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tracking-wide sm:tracking-widest uppercase mb-10">
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-2">
          <span className={i <= current ? 'text-paper' : 'text-mist'} aria-current={i === current ? 'step' : undefined}>{step}</span>
          {i < steps.length - 1 && <span aria-hidden="true" className="text-mist/50">&rarr;</span>}
        </li>
      ))}
    </ol>
  )
}

// Enter after a code must not open the payment page: the discount is worked out
// right here first.
const keepOnPage = (e: KeyboardEvent) => {
  if (e.key === 'Enter') e.preventDefault()
}

// What the server may answer instead of a payment page (`code` in
// server/src/routes/checkout.ts and lib/couponValidation.ts). The words are in
// the translation files under checkout.errors.
const KNOWN_ERRORS = new Set(['tooMany', 'emptyCart', 'email', 'gone', 'quantity', 'variant', 'soldOut', 'failed', 'couponInvalid', 'couponUsed', 'couponExpired', 'couponFirstOrder'])

export default function Checkout() {
  const { t, locale } = useLocale()
  useDocumentMeta(t('meta.checkoutTitle'))
  const { colorLabel } = useFilterLabels()
  const { getProductById } = useProducts()
  // Same snapshot-vs-live-catalog reasoning as CartItem.tsx: resolve each
  // line's name against the current locale instead of trusting whatever
  // language was active when it was added to the cart.
  const lineName = (productId: string, fallback: string) => {
    const product = getProductById(productId)
    return product ? localizedProductText(product, locale).name : fallback
  }
  const PAYMENTS_NOT_OPEN_MESSAGE = t('checkout.paymentsNotOpen')
  const { lines } = useCart()
  useEffect(() => {
    track('checkout_started')
    adEvent('begin_checkout', lines.map((l) => ({ id: l.productId, quantity: l.quantity, price: l.cadPrice })))
    // Once per visit to this page, not once per change of the cart.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const { email: accountEmail } = useCustomerAuth()
  const [email, setEmail] = useState('')
  const [couponCode, setCouponCode] = useState('')
  const [welcomeCouponCode, setWelcomeCouponCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState(false)
  const emailField = useRef<HTMLInputElement>(null)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [discountPercentOff, setDiscountPercentOff] = useState(0)
  const [couponError, setCouponError] = useState<string | null>(null)
  const [welcomeCouponError, setWelcomeCouponError] = useState<string | null>(null)

  // The trace-the-shape toy on the homepage writes its earned code here once
  // 20 shapes are completed — prefill it so the reward doesn't require
  // copy-pasting, but leave it editable. Skip a code that's already expired
  // (the toy itself clears these keys once it notices, but that only runs
  // while the homepage panel is mounted, so a stale pair can still be
  // sitting in localStorage if the customer jumped straight to checkout).
  useEffect(() => {
    const earned = window.localStorage.getItem('witd_quest_coupon')
    const expiresAt = Number(window.localStorage.getItem('witd_quest_coupon_expires'))
    if (earned && Number.isFinite(expiresAt) && expiresAt > Date.now()) setCouponCode(earned)
  }, [])

  // The newsletter welcome email's CTA link hands its code to App.tsx's
  // WelcomeCouponMarker, which drops it here — same prefill-but-editable
  // treatment as the game coupon above, just a separate pair of keys so a
  // customer who has both can get both (up to 30% combined) without typing
  // either one in.
  useEffect(() => {
    const earned = window.localStorage.getItem('witd_welcome_coupon')
    const expiresAt = Number(window.localStorage.getItem('witd_welcome_coupon_expires'))
    if (earned && Number.isFinite(expiresAt) && expiresAt > Date.now()) setWelcomeCouponCode(earned)
  }, [])

  // Previews the real combined discount (and, per field, why a code isn't
  // applying) so the Order Summary total reflects it *before* checkout is
  // submitted — otherwise a customer who already typed/auto-filled both
  // codes sees the full, undiscounted total right up until Stripe, which
  // reads as "the codes didn't work" and is exactly the kind of doubt that
  // loses an order. Debounced so typing doesn't fire a request per
  // keystroke; `ignore` guards against an in-flight older request
  // overwriting a newer one's result.
  useEffect(() => {
    if (!couponCode.trim() && !welcomeCouponCode.trim()) {
      setDiscountPercentOff(0)
      setCouponError(null)
      setWelcomeCouponError(null)
      return
    }
    let ignore = false
    const timer = window.setTimeout(() => {
      fetch('/api/checkout/preview-discount', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          couponCode: couponCode.trim() || undefined,
          welcomeCouponCode: welcomeCouponCode.trim() || undefined,
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (ignore || !data) return
          setDiscountPercentOff(data.percentOff ?? 0)
          const reason = (code?: string | null) => (code ? t(`checkout.errors.${KNOWN_ERRORS.has(code) ? code : 'couponInvalid'}`) : null)
          setCouponError(couponCode.trim() ? reason(data.gameErrorCode) : null)
          setWelcomeCouponError(welcomeCouponCode.trim() ? reason(data.welcomeErrorCode) : null)
        })
        .catch(() => {
          /* Preview is a nice-to-have — a failed lookup just leaves the
             total undiscounted until the next successful check, same as
             if the field were empty. The real validation still runs
             server-side at actual checkout. */
        })
    }, 500)
    return () => {
      ignore = true
      window.clearTimeout(timer)
    }
  }, [couponCode, welcomeCouponCode, email, t])

  // Logged-in customers shouldn't have to retype an email we already know —
  // prefill (and lock) it from their account instead. useState's initializer
  // only runs on mount, and CustomerAuthContext's /account/me check is still
  // in flight at that point, so this has to happen in an effect once it
  // resolves rather than in the useState call above.
  useEffect(() => {
    if (accountEmail) setEmail(accountEmail)
  }, [accountEmail])

  // handleCheckout's success path never resets `loading` — it doesn't need
  // to, since window.location.href = url is about to navigate away from
  // this page entirely. But if the browser restores this exact page from
  // bfcache (hitting Back from Stripe, or from anywhere after), that stuck
  // loading=true comes back with it — the button is permanently disabled,
  // stuck on "Redirecting to payment…", with no way to retry. This is
  // exactly what breaks after editing the cart (e.g. dropping back under
  // the free-shipping threshold) and returning to checkout. pageshow's
  // `persisted` flag is true specifically for a bfcache restore, so reset
  // loading there instead of on every normal mount.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setLoading(false)
    }
    window.addEventListener('pageshow', onPageShow)
    return () => window.removeEventListener('pageshow', onPageShow)
  }, [])

  // Reads each line's price fresh from the live catalog rather than
  // trusting the line's own cadPrice snapshot, which could be stale if the
  // product's price changed since it was added to the cart.
  const cadLines = lines.map((l) => ({ ...l, cadPrice: getProductById(l.productId)?.price ?? l.cadPrice }))
  const subtotal = cadLines.reduce((sum, l) => sum + l.cadPrice * l.quantity, 0)
  const shipping = calculateShipping(subtotal)
  const discount = discountPercentOff > 0 ? Math.round(subtotal * (discountPercentOff / 100) * 100) / 100 : 0
  const total = subtotal - discount + shipping

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (!emailValid) {
      setEmailError(true)
      emailField.current?.focus()
      return
    }
    setLoading(true)
    setError(null)
    try {
      // The server re-validates every product id, size, color and price
      // against its own data — never trust the browser's numbers. See
      // server/src/routes/checkout.ts.
      const res = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          couponCode: couponCode.trim() || undefined,
          welcomeCouponCode: welcomeCouponCode.trim() || undefined,
          locale,
          items: lines.map((l) => ({
            productId: l.productId,
            size: l.size,
            color: l.color,
            quantity: l.quantity,
          })),
        }),
      })

      if (!res.ok) {
        if (res.status === 503) throw new Error(PAYMENTS_NOT_OPEN_MESSAGE)
        const body = await res.json().catch(() => ({}))
        const line = lines.find((l) => l.productId === body.product)
        throw new Error(
          KNOWN_ERRORS.has(body.code)
            ? t(`checkout.errors.${body.code}`, { name: line ? lineName(line.productId, line.name) : '' })
            : t('checkout.checkoutUnavailable', { status: res.status })
        )
      }

      const { url } = await res.json()
      if (!url) throw new Error(t('checkout.noCheckoutUrl'))
      // Address and card are entered on Stripe's page, which this site can't see.
      trackEvent('payment_opened')
      window.location.href = url
    } catch (err) {
      setError(err instanceof Error ? err.message : t('checkout.somethingWentWrong'))
      setLoading(false)
    }
  }

  if (lines.length === 0) {
    return (
      <div className="max-w-content mx-auto px-5 md:px-8 py-24 text-center">
        <h1 className="font-display text-3xl text-paper mb-6">{t('cart.empty')}</h1>
        <LL to="/shop" className="inline-block px-7 py-3.5 bg-paper text-black text-xs tracking-widest uppercase">
          {t('hero.shopDrop')}
        </LL>
      </div>
    )
  }

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-12 md:py-16">
      <h1 className="font-display text-4xl md:text-5xl text-paper mb-6">{t('cart.checkout')}</h1>
      <CheckoutSteps current={1} />

      <div className="md:hidden mb-8 border border-line">
        <button
          type="button"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-4 text-left px-4 py-3.5 text-xs tracking-widest uppercase text-paper"
        >
          <span>
            {t(
              `checkout.${summaryOpen ? 'hide' : 'show'}Summary${lines.length === 1 ? '' : '_plural'}`,
              { count: lines.length }
            )}
          </span>
          <span className="flex items-center gap-2 whitespace-nowrap">
            {formatPrice(total, 'CAD')}
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${summaryOpen ? 'rotate-180' : ''}`} />
          </span>
        </button>
        {summaryOpen && (
          <div className="px-4 pb-4 space-y-3 border-t border-line pt-4">
            {cadLines.map((l) => (
              <div key={`${l.productId}-${l.size}-${l.color}`} className="flex justify-between text-sm">
                <span className="text-paper/80">
                  {lineName(l.productId, l.name)} ({colorLabel(l.color)}/{sizeLabel(l.size, t)}) &times; {l.quantity}
                </span>
                <span className="text-paper">{formatPrice(l.cadPrice * l.quantity, 'CAD')}</span>
              </div>
            ))}
            <div className="flex justify-between text-sm pt-3 border-t border-line">
              <span className="text-mist">{t('cart.subtotal')}</span>
              <span className="text-paper">{formatPrice(subtotal, 'CAD')}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t('cart.shipping')}</span>
              <span className="text-paper">{shipping === 0 ? t('cart.free') : formatPrice(shipping, 'CAD')}</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-mist">{t('cart.discount', { percent: discountPercentOff })}</span>
                <span className="text-paper">&minus;{formatPrice(discount, 'CAD')}</span>
              </div>
            )}
            <p className="text-xs text-mist leading-relaxed pt-1">{t('checkout.billedInCad')}</p>
          </div>
        )}
      </div>

      <div className="grid md:grid-cols-[1fr_400px] gap-12">
        <form onSubmit={handleCheckout} noValidate>
          <label htmlFor="checkout-email" className="block text-xs tracking-widest uppercase text-paper mb-3">{t('checkout.email')}</label>
          <input
            ref={emailField}
            id="checkout-email"
            type="email"
            autoComplete="email"
            aria-required="true"
            aria-invalid={emailError && !emailValid}
            aria-describedby="checkout-email-note"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            readOnly={Boolean(accountEmail)}
            placeholder={t('product.emailPlaceholder')}
            className={`w-full bg-transparent border border-mist/50 focus:border-paper px-4 py-3 text-base text-paper placeholder:text-mist outline-none transition-colors ${accountEmail ? 'opacity-70 cursor-not-allowed' : ''}`}
          />
          {accountEmail && <p className="mt-2 text-xs text-mist">{t('checkout.usingAccountEmail')}</p>}
          <div id="checkout-email-note" role="alert">
            {emailError && !emailValid && <p className="mt-2 text-sm text-[#D98A72]">{t('checkout.enterValidEmail')}</p>}
          </div>

          <label htmlFor="checkout-coupon" className="block text-xs tracking-widest uppercase text-paper mb-3 mt-6">{t('checkout.couponCode')}</label>
          <input
            id="checkout-coupon"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onKeyDown={keepOnPage}
            aria-describedby="checkout-coupon-note"
            value={couponCode}
            onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
            placeholder={t('checkout.optional')}
            className="w-full bg-transparent border border-mist/50 focus:border-paper px-4 py-3 text-base text-paper placeholder:text-mist outline-none transition-colors tracking-widest"
          />
          <div id="checkout-coupon-note" role="status">{couponError && <p className="mt-2 text-sm text-[#D98A72]">{couponError}</p>}</div>

          {/* A separate slot, not a second line in the same box — this code
              and the one above stack on a first order (one of each kind;
              see server/src/routes/checkout.ts), so each needs its own
              field rather than forcing one box to hold two codes. */}
          <label htmlFor="checkout-welcome" className="block text-xs tracking-widest uppercase text-paper mb-3 mt-6">{t('checkout.welcomeCouponCode')}</label>
          <input
            id="checkout-welcome"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onKeyDown={keepOnPage}
            aria-describedby="checkout-welcome-note"
            value={welcomeCouponCode}
            onChange={(e) => setWelcomeCouponCode(e.target.value.toUpperCase())}
            placeholder={t('checkout.optional')}
            className="w-full bg-transparent border border-mist/50 focus:border-paper px-4 py-3 text-base text-paper placeholder:text-mist outline-none transition-colors tracking-widest"
          />
          <div id="checkout-welcome-note" role="status">{welcomeCouponError && <p className="mt-2 text-sm text-[#D98A72]">{welcomeCouponError}</p>}</div>

          <p className="mt-3 text-xs text-mist leading-relaxed">{t('checkout.securityNote')}</p>

          {error && (
            <div role="alert" className="mt-6 border border-line px-4 py-3 text-sm text-paper/80">
              <p>{error}</p>
              {error !== PAYMENTS_NOT_OPEN_MESSAGE && (
                <p className="mt-1 text-xs text-mist">{t('checkout.errorHelp', { email: CONTACT_EMAIL })}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-8 w-full md:w-auto px-10 py-4 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors disabled:opacity-50"
          >
            {loading ? t('checkout.redirecting') : t('checkout.continueToPayment')}
          </button>
        </form>

        <div className="hidden md:block border border-line p-6 h-fit space-y-4">
          <h2 className="text-xs tracking-widest uppercase text-paper">{t('cart.orderSummary')}</h2>
          <div className="space-y-3 max-h-64 overflow-y-auto">
            {cadLines.map((l) => (
              <div key={`${l.productId}-${l.size}-${l.color}`} className="flex justify-between text-sm">
                <span className="text-paper/80">
                  {lineName(l.productId, l.name)} ({colorLabel(l.color)}/{sizeLabel(l.size, t)}) &times; {l.quantity}
                </span>
                <span className="text-paper">{formatPrice(l.cadPrice * l.quantity, 'CAD')}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between text-sm pt-3 border-t border-line">
            <span className="text-mist">{t('cart.subtotal')}</span>
            <span className="text-paper">{formatPrice(subtotal, 'CAD')}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-mist">{t('cart.shipping')}</span>
            <span className="text-paper">{shipping === 0 ? t('cart.free') : formatPrice(shipping, 'CAD')}</span>
          </div>
          {discount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-mist">{t('cart.discount', { percent: discountPercentOff })}</span>
              <span className="text-paper">&minus;{formatPrice(discount, 'CAD')}</span>
            </div>
          )}
          <div className="flex justify-between text-sm pt-3 border-t border-line">
            <span className="text-paper">{t('cart.total')}</span>
            <span className="text-paper">{formatPrice(total, 'CAD')}</span>
          </div>
          <p className="text-xs text-mist leading-relaxed">{t('checkout.billedInCad')}</p>
        </div>
      </div>
    </div>
  )
}
