import { Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'
import {
  supportedLocales,
  getLocaleFromPathname,
  getChosenLocale,
  rememberChosenLocale,
} from '@/lib/locale'
import { track } from '@/lib/track'
import { Header } from '@/components/Header'
import { Footer } from '@/components/Footer'
import { CartDrawer } from '@/components/CartDrawer'
import { WideScreenAtmosphere } from '@/components/WideScreenAtmosphere'
import Home from '@/pages/Home'
import Shop from '@/pages/Shop'
import ProductDetail from '@/pages/ProductDetail'
import Drop from '@/pages/Drop'
import About from '@/pages/About'
import Community from '@/pages/Community'
import CartPage from '@/pages/CartPage'
import Checkout from '@/pages/Checkout'
import OrderConfirmation from '@/pages/OrderConfirmation'
import VerifyPurchase from '@/pages/VerifyPurchase'
import SearchPage from '@/pages/SearchPage'
import NotFound from '@/pages/NotFound'
import { Privacy, Terms } from '@/pages/Legal'
import Account from '@/pages/Account'
import { AdminAuthProvider } from '@/context/AdminAuthContext'
import AdminLogin from '@/pages/admin/AdminLogin'
import AdminLayout from '@/pages/admin/AdminLayout'
import AdminProducts from '@/pages/admin/AdminProducts'
import AdminProductForm from '@/pages/admin/AdminProductForm'
import AdminOrders from '@/pages/admin/AdminOrders'
import AdminCategories from '@/pages/admin/AdminCategories'
import AdminTraffic from '@/pages/admin/AdminTraffic'
import AdminCustomers from '@/pages/admin/AdminCustomers'
import AdminNewsletter from '@/pages/admin/AdminNewsletter'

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

function ScrollToTop() {
  const { pathname, hash } = useLocation()
  // The browser's own scroll restoration races our hash-driven smooth scroll
  // below — on a production build it was winning, snapping the page back to
  // 0 mid-animation right after we scrolled to an anchor. 'manual' hands all
  // scroll-position responsibility to this component instead.
  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
  }, [])
  useEffect(() => {
    // Footer/Checkout etc. link to /about#shipping, #returns, #contact —
    // this used to force scroll-to-top on every route change regardless of
    // hash, so those anchor links silently landed at the top of the page
    // instead of the section they pointed to.
    if (hash) {
      const el = document.getElementById(hash.slice(1))
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' })
        // On an image-heavy page (e.g. the homepage's #quest, linked from
        // the newsletter welcome email) product photos below the target
        // are often still loading when this fires, pushing the target
        // further down mid-animation — the scroll lands short of it.
        // Re-aim a couple of times as more images finish; each call is a
        // no-op once the element is already in view.
        const retry = () => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' })
        const t1 = window.setTimeout(retry, 400)
        const t2 = window.setTimeout(retry, 1200)
        return () => {
          window.clearTimeout(t1)
          window.clearTimeout(t2)
        }
      }
    }
    window.scrollTo(0, 0)
  }, [pathname, hash])
  return null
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
      <Route path="product/:slug" element={<ProductDetail />} />
      <Route path="drop/:collection" element={<Drop />} />
      <Route path="about" element={<About />} />
      <Route path="community" element={<Community />} />
      <Route path="cart" element={<CartPage />} />
      <Route path="checkout" element={<Checkout />} />
      <Route path="order-confirmation" element={<OrderConfirmation />} />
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
  return (
    <div className="min-h-screen flex flex-col bg-black">
      <WideScreenAtmosphere />
      <Header />
      <main className="flex-1">
        <StorefrontRoutes />
      </main>
      <Footer />
      <CartDrawer />
    </div>
  )
}

function AdminSection() {
  return (
    <div className="min-h-screen bg-black">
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
          <Route path="/admin/newsletter" element={<AdminNewsletter />} />
        </Route>
      </Routes>
    </div>
  )
}

export default function App() {
  const { pathname } = useLocation()
  const isAdmin = pathname.startsWith('/admin')

  return (
    <>
      <ScrollToTop />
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
