import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { LL } from '@/components/LL'
import { useCart } from '@/hooks/useCart'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'
import { useLocale } from '@/hooks/useLocale'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import { adEvent } from '@/lib/adEvents'

const CLEARED_KEY = 'witd:cart-cleared-for'

function wasCleared(sessionId: string): boolean {
  try {
    if (window.localStorage.getItem(CLEARED_KEY) === sessionId) return true
    window.localStorage.setItem(CLEARED_KEY, sessionId)
  } catch {
    /* storage blocked: then the cart was not kept between visits either */
  }
  return false
}

// Stripe redirects here after a successful payment
// (success_url includes ?session_id={CHECKOUT_SESSION_ID}, set server-side).
export default function OrderConfirmation() {
  const [searchParams] = useSearchParams()
  const sessionId = searchParams.get('session_id')
  const { clearCart } = useCart()
  const { email: accountEmail } = useCustomerAuth()
  const { t } = useLocale()
  useDocumentMeta(t('meta.orderConfirmedTitle'))
  const [orderNumber, setOrderNumber] = useState<string | null>(null)

  useEffect(() => {
    if (!sessionId) return
    // Once per order: this page may be opened again later (a restored tab, a
    // bookmark) when the cart already holds something new.
    if (!wasCleared(sessionId)) clearCart()
    fetch(`/api/orders/${sessionId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        setOrderNumber(data?.orderNumber ?? null)
        // Only money that has really arrived is a sale.
        if (data?.paymentStatus === 'paid') adEvent('purchase', data.items, { orderNumber: data.orderNumber, total: data.total })
      })
      .catch(() => setOrderNumber(null))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  return (
    <div className="max-w-content mx-auto px-5 md:px-8 py-24 md:py-32 text-center">
      <h1 className="font-display text-4xl md:text-6xl text-paper">{t(sessionId ? 'orderConfirmation.title' : 'orderConfirmation.noOrderTitle')}</h1>
      {sessionId && <p className="mt-4 text-base text-paper/75">{t('orderConfirmation.subtitle')}</p>}

      {sessionId ? (
        orderNumber ? (
          <>
            <p className="mt-8 text-xs text-mist">
              {t('orderConfirmation.orderNumber')} <span className="text-paper/70">{orderNumber}</span>
            </p>
            <p className="mt-2 text-xs text-mist max-w-sm mx-auto">{t('orderConfirmation.saveThis')}</p>
            {!accountEmail && (
              <p className="mt-6 text-xs text-paper/60">
                {t('orderConfirmation.trackLater')}{' '}
                <LL to="/account" className="text-paper underline underline-offset-4 hover:text-paper/70">
                  {t('orderConfirmation.createAccount')}
                </LL>{' '}
                {t('orderConfirmation.withSameEmail')}
              </p>
            )}
          </>
        ) : (
          <p className="mt-8 text-xs text-mist">
            {t('orderConfirmation.reference')} <span className="text-paper/70">{sessionId}</span>
          </p>
        )
      ) : (
        <p className="mt-8 text-sm text-paper/60 max-w-md mx-auto">{t('orderConfirmation.noReference')}</p>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
        <LL
          to="/shop"
          className="inline-block px-8 py-3.5 border border-paper/50 text-paper text-xs tracking-widest uppercase hover:border-paper transition-colors"
        >
          {t('cart.continueShopping')}
        </LL>
        {orderNumber && (
          <LL
            to="/verify"
            className="inline-block px-8 py-3.5 bg-paper text-black text-xs tracking-widest uppercase hover:bg-white transition-colors"
          >
            {t('orderConfirmation.verifyForCommunity')}
          </LL>
        )}
      </div>
    </div>
  )
}
