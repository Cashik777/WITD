import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { WitdSymbol } from './WitdSymbol'
import { SearchIcon, BagIcon, UserIcon, MenuIcon, HeartIcon } from './icons'
import { useWishlist } from '@/context/WishlistContext'
import { useProducts } from '@/hooks/useProducts'
import { useCategoryLabel } from '@/hooks/useFilterLabels'
import { slugify } from '@/lib/catalogUrl'
import { useCart } from '@/hooks/useCart'
import { formatPrice } from '@/lib/format'
import { shippingPolicy, store } from '@/lib/store'
import { MobileNav } from './MobileNav'
import { LL } from './LL'
import { useLocale } from '@/hooks/useLocale'
import { stripLocalePrefix } from '@/lib/locale'
import { LanguageMenu } from './LanguageMenu'

function useNavLinks() {
  const { t } = useLocale()
  return [
    { label: t('nav.shop'), to: '/shop' },
    { label: t('nav.newDrop'), to: '/new-drop' },
    { label: t('nav.meaning'), full: t('nav.shopByMeaning'), to: '/meaning' },
    { label: t('nav.discover'), to: '/discover' },
    { label: t('nav.about'), to: '/about' },
    { label: t('nav.community'), to: '/community' },
  ]
}

function isNavLinkActive(to: string, pathname: string): boolean {
  if (to === '/meaning' || to === '/new-drop') return pathname.startsWith(to)
  return to === pathname
}

export function Header() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { itemCount, openCart } = useCart()
  const policy = shippingPolicy()
  const location = useLocation()
  const { t } = useLocale()
  const navLinks = useNavLinks()
  const { items: saved } = useWishlist()
  const { categoryNames, products } = useProducts()
  const categoryLabel = useCategoryLabel()
  const moreLinks = [
    ...categoryNames
      .slice(1)
      .filter((c) => products.some((p) => p.category === c))
      .map((c) => ({ label: categoryLabel(c), to: `/shop/${slugify(c)}` })),
    { label: t('nav.wishlist'), to: '/wishlist' },
    { label: t('nav.account'), to: '/account' },
    { label: t('nav.help'), to: '/help' },
  ]
  const barePathname = stripLocalePrefix(location.pathname)

  return (
    <>
      <div
        role="region" aria-label={t('footer.shipping')} className="site-bar sticky top-0 z-50 bg-black border-b border-line">
        <p className="max-w-content mx-auto px-5 md:px-8 h-9 flex items-center justify-center text-center text-xs min-[400px]:tracking-wide text-paper/70">
          {t('header.freeShipping', { amount: formatPrice(policy.freeShippingThreshold, 'CAD') })} &nbsp;/&nbsp;{' '}
          {t('header.freeReturns', { days: store.returnWindowDays })}
        </p>
      </div>
      <header className="sticky top-9 z-40 bg-black/95 backdrop-blur border-b border-line">
        <div className="max-w-content mx-auto px-5 md:px-8 h-16 md:h-20 flex items-center justify-between">
          <button
            type="button"
            className="lg:hidden p-3 -ml-3 text-paper"
            aria-label={t('nav.openMenu')}
            onClick={() => setMobileOpen(true)}
          >
            <MenuIcon />
          </button>

          <LL to="/" className="flex items-center gap-2.5 md:gap-3 shrink-0" aria-label={t('nav.home')}>
            <WitdSymbol className="w-9 h-9 md:w-10 md:h-10 text-paper" />
            <span className="font-display text-2xl md:text-[1.75rem] leading-none tracking-wide text-paper">WITD</span>
          </LL>

          <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
            {navLinks.map((link) => {
              const isActive = isNavLinkActive(link.to, barePathname)
              return (
                <LL
                  key={link.label}
                  to={link.to}
                  className="relative group text-xs tracking-[.12em] xl:tracking-widest uppercase whitespace-nowrap text-paper/80 hover:text-paper transition-colors duration-200 py-2"
                >
                  {link.full ? (
                    <>
                      <span className="min-[1500px]:hidden">{link.label}</span>
                      <span className="hidden min-[1500px]:inline">{link.full}</span>
                    </>
                  ) : (
                    link.label
                  )}
                  <span
                    className={`absolute left-0 bottom-0.5 h-px w-full bg-paper origin-left transition-transform duration-300 ease-witd ${
                      isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                    }`}
                  />
                </LL>
              )
            })}
          </nav>

          <div className="flex items-center text-paper -mr-3">
            <LanguageMenu />
            <LL to="/search" aria-label={t('nav.search')} className="p-3 hover:opacity-70 transition-opacity">
              <SearchIcon />
            </LL>
            <LL to="/account" aria-label={t('nav.account')} className="hidden md:inline-flex p-3 hover:opacity-70 transition-opacity">
              <UserIcon />
            </LL>
            <LL
              to="/wishlist"
              aria-label={saved.length > 0 ? t('nav.wishlistCount', { count: saved.length }) : t('nav.wishlist')}
              className="hidden md:inline-flex p-3 hover:opacity-70 transition-opacity"
            >
              <HeartIcon filled={saved.length > 0} />
            </LL>
            <button
              type="button"
              aria-label={itemCount > 0 ? t('nav.cartCount', { count: itemCount }) : t('nav.cart')}
              onClick={openCart}
              className="relative p-3 hover:opacity-70 transition-opacity"
            >
              <BagIcon />
              {itemCount > 0 && (
                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-paper text-black text-[12px] leading-[18px] text-center font-sans font-medium">
                  {itemCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} links={navLinks} moreLinks={moreLinks} />
    </>
  )
}
