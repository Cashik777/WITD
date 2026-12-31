import { Routes, Route, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { Suspense, lazy, useEffect, useLayoutEffect, useRef } from 'react'
import {
  supportedLocales,
  getLocaleFromPathname,
  getChosenLocale,
  rememberChosenLocale,
} from '@/lib/locale'
import { track } from '@/lib/track'
import { clearFirstPaint } from '@/lib/firstPaint'
import { useLocale } from '@/hooks/useLocale'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { CartDrawer } from '@/components/CartDrawer'
import { WideScreenAtmosphere } from '@/components/WideScreenAtmosphere'
import Home from '@/pages/Home'
import NotFound from '@/pages/NotFound'
import { AdminAuthProvider } from '@/context/AdminAuthContext'

// The homepage is in the main bundle; every other page is fetched when it is
// first needed, so a visitor never downloads the admin panel or the checkout
// just to look at a hoodie. The three pages people go to next are fetched
// ahead of time once the browser is idle (see PagePrefetch).
const loadShop = () => import('@/pages/Shop')
const loadProduct = () => import('@/pages/ProductDetail')
const loadMeaning = () => import('@/pages/Meaning')

const Shop = lazy(loadShop)
const ProductDetail = lazy(loadProduct)
const MeaningTheme = lazy(loadMeaning)
const MeaningIndex = lazy(() => loadMeaning().then((m) => ({ default: m.MeaningIndex })))
const Discover = lazy(() => import('@/pages/Discover'))
const Wishlist = lazy(() => import('@/pages/Wishlist'))
const Help = lazy(() => import('@/pages/Help'))
const Drop = lazy(() => import('@/pages/Drop'))
const NewDrop = lazy(() => import('@/pages/NewDrop'))
const About = lazy(() => import('@/pages/About'))
const Community = lazy(() => import('@/pages/Community'))
const CartPage = lazy(() => import('@/pages/CartPage'))
const Checkout = lazy(() => import('@/pages/Checkout'))
const OrderConfirmation = lazy(() => import('@/pages/OrderConfirmation'))
const VerifyPurchase = lazy(() => import('@/pages/VerifyPurchase'))
const WriteReview = lazy(() => import('@/pages/WriteReview'))
const SearchPage = lazy(() => import('@/pages/SearchPage'))
const Privacy = lazy(() => import('@/pages/Legal').then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => import('@/pages/Legal').then((m) => ({ default: m.Terms })))
const Account = lazy(() => import('@/pages/Account'))
const AdminLogin = lazy(() => import('@/pages/admin/AdminLogin'))
const AdminLayout = lazy(() => import('@/pages/admin/AdminLayout'))
const AdminProducts = lazy(() => import('@/pages/admin/AdminProducts'))
const AdminProductForm = lazy(() => import('@/pages/admin/AdminProductForm'))
const AdminOrders = lazy(() => import('@/pages/admin/AdminOrders'))
const AdminHomepage = lazy(() => import('@/pages/admin/AdminHomepage'))
const AdminContent = lazy(() => import('@/pages/admin/AdminContent'))
const AdminCategories = lazy(() => import('@/pages/admin/AdminCategories'))
const AdminTraffic = lazy(() => import('@/pages/admin/AdminTraffic'))
const AdminCustomers = lazy(() => import('@/pages/admin/AdminCustomers'))
const AdminNewsletter = lazy(() => import('@/pages/admin/AdminNewsletter'))
const AdminReviews = lazy(() => import('@/pages/admin/AdminReviews'))

function PagePrefetch() {
  useEffect(() => {
    const id = window.setTimeout(() => {
      for (const load of [loadShop, loadProduct, loadMeaning]) load().catch(() => {})
    }, 3000)
    return () => window.clearTimeout(id)
  }, [])
  return null
}

// One-time, IP-based "which language should this person see" check (see
// server/src/routes/geo.ts). Only ever acts once per browser: landing
// directly on a /fr, /de or /es
// link remembers that locale without a redirect (already correct), and
// picking a language by hand in the header (LanguageMenu) remembers that
// choice immediately — either way, once something is remembered, this never
// runs again, so it can't silently flip a visitor back after they've chosen.
function LocaleGeoRedirect() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    if (getChosenLocale()) return

    const currentLocale = getLocaleFromPathname(location.pathname)
    if (currentLocale !== 'en') {
      rememberChosenLocale(currentLocale)
      return
    }

    let cancelled = false
    fetch('/api/geo')
      .then((res) => res.json())
      .then((data: { locale?: string }) => {
        if (cancelled || getChosenLocale()) return
        const suggested = data.locale
        const match = (supportedLocales as readonly string[]).find((l) => l === suggested)
        if (match && match !== 'en') {
          rememberChosenLocale(match as (typeof supportedLocales)[number])
          navigate(`/${match}${location.pathname}${location.search}`, { replace: true })
        } else {
          rememberChosenLocale('en')
        }
      })
      .catch(() => {
        if (!cancelled) rememberChosenLocale('en')
      })
    return () => {
      cancelled = true
    }
    // Deliberately once-on-mount — this is a first-visit check, not
    // something that should re-run on every route change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}

const INTERNAL_COOKIE = 'witd_internal'

// One-time "this browser is us, not a real visitor" marker — visit
// /?internal=1 once per browser to set a year-long cookie read by
// src/lib/track.ts on every event. Lets the admin Traffic tab's "Exclude
// internal traffic" checkbox filter out our own testing/QA clicks without
// touching IP addresses (which change per device/network and would be
// unreliable — see the Traffic page for the actual filter). Strips the
// query param immediately so it never ends up bookmarked or shared.
function InternalMarker() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('internal') !== '1') return
    document.cookie = `${INTERNAL_COOKIE}=1; max-age=${365 * 24 * 60 * 60}; path=/; samesite=lax`
    params.delete('internal')
    const rest = params.toString()
    navigate(`${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`, { replace: true })
    // Deliberately once per load — re-checking on every route change would
    // be pointless (the param only ever arrives on first landing) and the
    // cookie write itself only needs to happen once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}

const WELCOME_COUPON_KEY = 'witd_welcome_coupon'
const WELCOME_COUPON_EXPIRES_KEY = 'witd_welcome_coupon_expires'

// The newsletter welcome email's CTA carries the customer's own code as
// ?wc=<code>&wce=<expiresAtMs> so clicking it is enough — no copy-pasting
// into checkout later. Mirrors exactly how the homepage's trace-the-shape
// toy hands its own code to Checkout.tsx (same key *shape*, different pair
// of keys so the two prefills never collide and can combine for up to 30%).
// Strips both params immediately, same reasoning as InternalMarker below.
function WelcomeCouponMarker() {
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const code = params.get('wc')
    if (!code) return
    const expiresAt = Number(params.get('wce'))
    window.localStorage.setItem(WELCOME_COUPON_KEY, code)
    if (Number.isFinite(expiresAt) && expiresAt > 0) {
      window.localStorage.setItem(WELCOME_COUPON_EXPIRES_KEY, String(expiresAt))
    }
    params.delete('wc')
    params.delete('wce')
    const rest = params.toString()
    navigate(`${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}

const VISIT_SENT_KEY = 'witd:visit-sent'

// One "visit" event per browser session (sessionStorage, not localStorage —
// deliberately cleared when the tab/browser closes, same lifetime as the
// witd_src attribution cookie this pairs with server-side). Never runs on
// admin pages — this component is only ever mounted in the storefront
// branch below, never inside <AdminSection>.
function VisitTracker() {
  useEffect(() => {
    if (sessionStorage.getItem(VISIT_SENT_KEY)) return
    sessionStorage.setItem(VISIT_SENT_KEY, '1')
    track('visit')
  }, [])
  return null
}

const SCROLL_KEY = 'witd:scroll'

function savedScroll(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(SCROLL_KEY) ?? '{}')
  } catch {
    return {}
  }
}

// Where the page is scrolled to after a navigation:
// - back or forward: exactly where the visitor left that page, so returning
//   from a product lands on the same card in the shop;
// - a #section link: that section;
// - a filter or sort change (state.keepScroll): nowhere, it stays put;
// - anything else: the top.
function ScrollManager() {
  const { pathname, hash, key, state } = useLocation()
  const navigationType = useNavigationType()
  // The browser's own scroll restoration races the ones below. 'manual' hands
  // all scroll-position responsibility to this component instead.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
  }, [])

  useEffect(() => {
    let timer = 0
    const save = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        const entries = Object.entries({ ...savedScroll(), [key]: Math.round(window.scrollY) })
        try {
          sessionStorage.setItem(SCROLL_KEY, JSON.stringify(Object.fromEntries(entries.slice(-50))))
        } catch {
          /* storage blocked: going back lands at the top, nothing worse */
        }
      }, 100)
    }
    window.addEventListener('scroll', save, { passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('scroll', save)
    }
  }, [key])

  // The photo that came with the page belongs to the page it came with.
  const arrivedAt = useRef(pathname)
  useLayoutEffect(() => {
    if (pathname !== arrivedAt.current) clearFirstPaint()
  }, [pathname])

  useLayoutEffect(() => {
    if ((state as { keepScroll?: boolean } | null)?.keepScroll && navigationType !== 'POP') return

    const saved = navigationType === 'POP' ? savedScroll()[key] : undefined
    if (saved !== undefined) {
      // The page may still be loading its code or products and be too short
      // to scroll that far, so keep aiming until it fits, or until the
      // visitor scrolls by themselves.
      const started = Date.now()
      let frame = 0
      const aim = () => {
        window.scrollTo({ top: saved, behavior: 'instant' })
        if (Math.abs(window.scrollY - saved) > 2 && Date.now() - started < 3000) frame = requestAnimationFrame(aim)
      }
      const stop = () => cancelAnimationFrame(frame)
      aim()
      window.addEventListener('wheel', stop, { passive: true, once: true })
      window.addEventListener('touchstart', stop, { passive: true, once: true })
      return () => {
        stop()
        window.removeEventListener('wheel', stop)
        window.removeEventListener('touchstart', stop)
      }
    }

    if (hash) {
      // Footer/Checkout etc. link to /about#shipping, #returns, #contact.
      // The section may not exist yet (its page is still being fetched), and
      // photos loading above it keep pushing it down, so aim a few times.
      const aim = () => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
      const timers = [0, 400, 1200].map((ms) => window.setTimeout(aim, ms))
      return () => timers.forEach((id) => window.clearTimeout(id))
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pathname, hash])
  return null
}

// Fills the screen while a page's code arrives, so the footer doesn't jump up
// and back down again.
function PageLoading() {
  return <div className="min-h-screen" aria-busy="true" />
}

// Relative (no leading slash) so this same route list can be mounted under
// "/*" (default English) and under "/fr/*", "/de/*", "/es/*" alike, without
// duplicating every <Route>.
function StorefrontRoutes() {
  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="shop" element={<Shop />} />
      <Route path="shop/:category" element={<Shop />} />
      <Route path="meaning" element={<MeaningIndex />} />
      <Route path="meaning/:theme" element={<MeaningTheme />} />
      <Route path="discover" element={<Discover />} />
      <Route path="wishlist" element={<Wishlist />} />
      <Route path="help" element={<Help />} />
      <Route path="product/:slug" element={<ProductDetail />} />
      <Route path="drop/:collection" element={<Drop />} />
      <Route path="new-drop" element={<NewDrop />} />
      <Route path="new-drop/:slug" element={<NewDrop />} />
      <Route path="about" element={<About />} />
      <Route path="community" element={<Community />} />
      <Route path="cart" element={<CartPage />} />
      <Route path="checkout" element={<Checkout />} />
      <Route path="order-confirmation" element={<OrderConfirmation />} />
      <Route path="review" element={<WriteReview />} />
      <Route path="verify" element={<VerifyPurchase />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="account" element={<Account />} />
      <Route path="privacy" element={<Privacy />} />
      <Route path="terms" element={<Terms />} />
      <Route path="404" element={<NotFound />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

function StorefrontLayout() {
  const { t } = useLocale()
  return (
    <div className="min-h-screen flex flex-col bg-black">
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:z-[80] focus:top-2 focus:left-2 focus:px-5 focus:py-3 focus:bg-paper focus:text-black text-sm"
      >
        {t('common.skipToContent')}
      </a>
      <WideScreenAtmosphere />
      <Header />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        <Suspense fallback={<PageLoading />}>
          <StorefrontRoutes />
        </Suspense>
      </main>
      <Footer />
      <CartDrawer />
    </div>
  )
}

function AdminSection() {
  return (
    <div className="min-h-screen bg-black">
      <Suspense fallback={<PageLoading />}>
      <Routes>
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<AdminProducts />} />
          <Route path="/admin/products/new" element={<AdminProductForm />} />
          <Route path="/admin/products/:id/edit" element={<AdminProductForm />} />
          <Route path="/admin/orders" element={<AdminOrders />} />
          <Route path="/admin/traffic" element={<AdminTraffic />} />
          <Route path="/admin/categories" element={<AdminCategories />} />
          <Route path="/admin/customers" element={<AdminCustomers />} />
          <Route path="/admin/homepage" element={<AdminHomepage />} />
          <Route path="/admin/content" element={<AdminContent />} />
          <Route path="/admin/reviews" element={<AdminReviews />} />
          <Route path="/admin/newsletter" element={<AdminNewsletter />} />
        </Route>
      </Routes>
      </Suspense>
    </div>
  )
}

export default function App() {
  const { pathname } = useLocation()
  const isAdmin = pathname.startsWith('/admin')

  return (
    <>
      <ScrollManager />
      {isAdmin ? (
        <AdminAuthProvider>
          <AdminSection />
        </AdminAuthProvider>
      ) : (
        <>
          <LocaleGeoRedirect />
          <InternalMarker />
          <WelcomeCouponMarker />
          <VisitTracker />
          <PagePrefetch />
          <Routes>
            {/* One explicit route per translated locale (not a generic
                "/:lang/*") — a dynamic segment there would out-rank the
                English "/*" below for every path, including plain English
                ones like "/shop", since react-router scores a param above a
                bare wildcard regardless of what it actually matches. */}
            <Route path="/fr/*" element={<StorefrontLayout />} />
            <Route path="/de/*" element={<StorefrontLayout />} />
            <Route path="/es/*" element={<StorefrontLayout />} />
            <Route path="/*" element={<StorefrontLayout />} />
          </Routes>
        </>
      )}
    </>
  )
}
