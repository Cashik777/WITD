import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { LocaleProvider } from '@/context/LocaleContext'
import { CartProvider } from '@/context/CartContext'
import { ProductsProvider } from '@/context/ProductsContext'
import { CustomerAuthProvider } from '@/context/CustomerAuthContext'
import { WishlistProvider } from '@/context/WishlistContext'
import '@/styles/index.css'
import { loadLocale } from '@/i18n/config'
import { getLocaleFromPathname } from '@/lib/locale'
import { watchFirstPaint } from '@/lib/firstPaint'

// Pages are separate files whose names change with every deploy. A tab left
// open since before one asks for a file that is gone; reloading gets the
// current version. At most once a minute, so a real outage can't loop.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('witd:reloaded') ?? 0)
  if (Date.now() - last < 60_000) return
  sessionStorage.setItem('witd:reloaded', String(Date.now()))
  event.preventDefault()
  window.location.reload()
})

function start() {
  watchFirstPaint()
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      {/* Navigations apply at once. As React transitions, two filters clicked in
          quick succession would both start from the same old address, and the
          first one would be lost. */}
      <BrowserRouter useTransitions={false}>
        <LocaleProvider>
          <ProductsProvider>
            <CustomerAuthProvider>
              <WishlistProvider>
                <CartProvider>
                  <App />
                </CartProvider>
              </WishlistProvider>
            </CustomerAuthProvider>
          </ProductsProvider>
        </LocaleProvider>
      </BrowserRouter>
    </React.StrictMode>
  )
}

// English is built in. A visitor on /fr, /de or /es waits for that one file
// rather than seeing the page in English first.
loadLocale(getLocaleFromPathname(window.location.pathname)).finally(start)
