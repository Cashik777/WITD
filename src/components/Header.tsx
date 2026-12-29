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
    { label: t('nav.newDrop'), to: '/shop?sort=newest' },
    { label: t('nav.meaning'), to: '/meaning' },
    { label: t('nav.discover'), to: '/discover' },
    { label: t('nav.about'), to: '/about' },
    { label: t('nav.community'), to: '/community' },
  ]
}

// SHOP and NEW DROP both point at /shop (one plain, one with ?sort=newest), so react-router's NavLink — which only matches on pathname —
// used to mark both active at once whenever either was selected. Match on
// the full pathname+search instead so exactly one link is active.
function isNavLinkActive(to: string, pathname: string, search: string): boolean {
  const [linkPath, linkQuery] = to.split('?')
  if (linkPath === '/meaning') return pathname.startsWith(linkPath)
  if (linkPath !== pathname) return false
  const isNewest = (query: string) => new URLSearchParams(query).get('sort') === 'newest'
  return isNewest(linkQuery ?? '') === isNewest(search)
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
      <div className="site-bar sticky top-0 z-50 bg-black border-b border-line">
        <p className="max-w-content mx-auto px-5 md:px-8 h-9 flex items-center justify-center text-center text-[11px] tracking-wide text-paper/70">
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

          <LL to="/" className="flex items-center gap-2.5 shrink-0" aria-label={t('nav.home')}>
            <WitdSymbol className="w-6 h-6 md:w-7 md:h-7 text-paper" />
            <span className="font-display text-lg md:text-xl tracking-wide text-paper">WITD</span>
          </LL>

          <nav className="hidden lg:flex items-center gap-6 xl:gap-8">
            {navLinks.map((link) => {
              const isActive = isNavLinkActive(link.to, barePathname, location.search)
              return (
                <LL
                  key={link.label}
                  to={link.to}
                  className="relative group text-xs tracking-[.12em] xl:tracking-widest uppercase whitespace-nowrap text-paper/80 hover:text-paper transition-colors duration-200 py-2"
                >
                  {link.label}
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
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-paper text-black text-[10px] leading-4 text-center font-sans font-medium">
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
