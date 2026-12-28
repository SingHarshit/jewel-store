import { Link } from 'react-router-dom';
import { useJewelryStore } from '../../store/useJewelryStore';

const STATIC_FOOTER_LINKS = {
  'Store': [
    { label: 'Shop All', href: '/collections/all' },
    { label: 'Custom Orders', href: '/bespoke' },
    { label: 'Our Promise', href: '/#standards' },
  ],
  'Account': [
    { label: 'My Orders', href: '/account?tab=orders' },
    { label: 'My Profile', href: '/account?tab=profile' },
  ],
  'Standards': [
    { label: 'Handmade Craft', href: '/#standards' },
    { label: 'Quality Check', href: '/#standards' },
    { label: 'Shipping', href: '/#standards' },
    { label: 'Customer Care', href: '/#standards' },
  ],
};

export default function Footer() {
  const { categories } = useJewelryStore();
  const activeCategories = categories.filter((c) => c.isActive !== false);

  const footerColumns: Record<string, { label: string; href: string }[]> = {
    Categories: [
      { label: 'All Products', href: '/collections/all' },
      ...activeCategories.map((c) => ({
        label: c.name,
        href: `/collections/${c.slug}`,
      })),
    ],
    ...STATIC_FOOTER_LINKS,
  };
  return (
    <footer
      className="border-t"
      style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
    >
      <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-10 sm:py-14">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-6 sm:gap-8 mb-10 sm:mb-12">
          {/* Brand */}
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="block mb-4">
              <p style={{ fontFamily: 'var(--font-serif)', fontSize: '1.8rem', fontWeight: 300, color: 'var(--color-ivory)' }}>
                Heliora
              </p>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.58rem', letterSpacing: '0.14em', color: 'rgba(255,255,255,0.52)', textTransform: 'uppercase' }}>
                Handmade &amp; Fancy Finds
              </p>
            </Link>
            <p className="text-sm leading-relaxed" style={{ color: 'rgba(255,255,255,0.58)', fontFamily: 'var(--font-sans)' }}>
              Handmade clothing, crochet, beaded bracelets, ornaments, jewelry &amp; fancy gifts — crafted in small batches in Jaipur and delivered across India.
            </p>
            <div className="mt-4 space-y-1 text-xs" style={{ color: 'rgba(255,255,255,0.5)' }}>
              <p>Email: <a href="mailto:Helioraelan.pvt.ltd@gmail.com" className="hover:text-white transition-colors">Helioraelan.pvt.ltd@gmail.com</a></p>
              <p>WhatsApp: <a href="https://wa.me/917878894597" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">+91 78788 94597</a></p>
            </div>
          </div>

          {/* Links */}
          {Object.entries(footerColumns).map(([heading, links]) => (
            <div key={heading}>
              <p className="section-label mb-4" style={{ color: 'var(--color-champagne)' }}>{heading}</p>
              <ul className="space-y-2.5">
                {links.map((link) => (
                  <li key={link.label}>
                    <Link
                      to={link.href}
                      className="text-sm transition-opacity hover:opacity-100 opacity-50"
                      style={{ color: 'var(--color-ivory)', fontFamily: 'var(--font-sans)' }}
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div
          className="flex flex-col md:flex-row items-start md:items-center justify-between pt-6 border-t gap-4"
          style={{ borderColor: 'rgba(255,255,255,0.08)' }}
        >
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.6rem', color: 'rgba(255,255,255,0.38)', letterSpacing: '0.08em' }}>
            © {new Date().getFullYear()} Heliora Elan Private Limited, Jaipur. All rights reserved. Prices inclusive of GST (INR).
          </p>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {['Privacy Policy', 'Terms of Service', 'Cookie Policy'].map((label) => (
              <a
                key={label}
                href="#"
                className="text-[0.6rem] tracking-widest uppercase font-mono opacity-30 hover:opacity-70 transition-opacity"
                style={{ color: 'var(--color-ivory)' }}
              >
                {label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
