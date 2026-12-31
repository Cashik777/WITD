import { LL } from './LL'
import { WitdSymbol } from './WitdSymbol'
import { useLocale } from '@/hooks/useLocale'
import { useProducts } from '@/hooks/useProducts'

const socialLinks = [
  { label: 'Instagram', href: 'https://www.instagram.com/wakeinthedream/' },
  { label: 'Threads', href: 'https://www.threads.net/@wakeinthedream' },
  { label: 'TikTok', href: 'https://www.tiktok.com/@wake.in.the.dream' },
  { label: 'Snapchat', href: 'https://www.snapchat.com/add/wakeinthedream' },
  { label: 'X', href: 'https://x.com/WakeInTheDream' },
  { label: 'YouTube', href: 'https://www.youtube.com/channel/UCZBcpjr5Cs3xxTqEB1xvYtA' },
  { label: 'Facebook', href: 'https://www.facebook.com/profile.php?id=61595196042873' },
  { label: 'Pinterest', href: 'https://ca.pinterest.com/WakeInTheDream/' },
]

function useColumns() {
  const { t } = useLocale()
  const { merchandising } = useProducts()
  return [
    {
      heading: t('footer.shop'),
      links: [
        { label: t('footer.allProducts'), to: '/shop' },
        { label: t('footer.newDrop'), to: '/new-drop' },
        // Only once the store has named its bestsellers (admin, Homepage tab).
        ...(merchandising.bestsellers.length > 0
          ? [{ label: t('footer.bestsellers'), to: '/shop?collection=bestsellers' }]
          : []),
        { label: t('nav.shopByMeaning'), to: '/meaning' },
        { label: t('nav.discover'), to: '/discover' },
      ],
    },
    {
      heading: t('footer.witd'),
      links: [
        { label: t('footer.about'), to: '/about' },
        { label: t('footer.community'), to: '/community' },
      ],
    },
    {
      heading: t('footer.support'),
      links: [
        { label: t('nav.help'), to: '/help' },
        { label: t('footer.shipping'), to: '/about#shipping' },
        { label: t('footer.returns'), to: '/about#returns' },
        { label: t('footer.contact'), to: '/about#contact' },
      ],
    },
    {
      heading: t('footer.legal'),
      links: [
        { label: t('footer.privacy'), to: '/privacy' },
        { label: t('footer.terms'), to: '/terms' },
      ],
    },
  ]
}

export function Footer() {
  const { t } = useLocale()
  const columns = useColumns()
  return (
    <footer id="site-footer" className="bg-black border-t border-line">
      <div className="max-w-content mx-auto px-5 md:px-8 py-16 grid grid-cols-2 md:grid-cols-6 gap-10">
        <div className="col-span-2">
          <div className="flex items-center gap-2.5 mb-4">
            <WitdSymbol className="w-10 h-10 text-paper" />
            <span className="font-display text-2xl text-paper">WITD</span>
          </div>
          <p className="text-sm text-mist max-w-[26ch]">{t('footer.tagline')}</p>
        </div>

        {columns.map((col) => (
          <div key={col.heading}>
            <h2 className="text-xs tracking-widest uppercase text-paper mb-3">{col.heading}</h2>
            <ul>
              {col.links.map((link) => (
                <li key={link.label}>
                  <LL to={link.to} className="relative inline-block py-1.5 group text-sm text-mist hover:text-paper transition-colors duration-200">
                    {link.label}
                    <span className="absolute left-0 bottom-0.5 h-px w-full bg-paper scale-x-0 origin-left transition-transform duration-300 ease-witd group-hover:scale-x-100" />
                  </LL>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="max-w-content mx-auto px-5 md:px-8 py-6 border-t border-line flex flex-col-reverse md:flex-row gap-4 md:items-center md:justify-between">
        <p className="text-xs text-mist">
          &copy; {new Date().getFullYear()} WITD. {t('footer.rights')}
        </p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {socialLinks.map((social) => (
            <a
              key={social.label}
              href={social.href}
              target="_blank"
              rel="noopener noreferrer"
              className="relative inline-block py-1.5 group text-xs text-mist hover:text-paper transition-colors duration-200"
            >
              {social.label}
              <span className="absolute left-0 -bottom-0.5 h-px w-full bg-paper scale-x-0 origin-left transition-transform duration-300 ease-witd group-hover:scale-x-100" />
            </a>
          ))}
        </div>
      </div>
    </footer>
  )
}
