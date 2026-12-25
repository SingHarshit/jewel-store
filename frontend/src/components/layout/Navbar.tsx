import { useState, useRef, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Search, ShoppingBag, ChevronDown, User, LogOut,
  BookOpen, Archive, Package, Ruler, Sparkles, Shield, Menu, X,
} from 'lucide-react';
import { useJewelryStore } from '../../store/useJewelryStore';

// ── Tier pill colours ─────────────────────────────────────────
const TIER_COLORS: Record<string, { bg: string; text: string }> = {
  'Private Client':  { bg: 'rgba(197,168,128,0.12)', text: '#C5A880' },
  'Collector':       { bg: 'rgba(197,168,128,0.22)', text: '#A8895E' },
  'Founding Author': { bg: 'rgba(20,20,19,0.08)',    text: '#141413' },
  'Founding Member': { bg: 'rgba(20,20,19,0.08)',    text: '#141413' },
};

const JEWELRY_SECONDARY_LINKS: Record<string, { heading: string; links: { label: string; href: string }[] }> = {
  RG: {
    heading: 'BY OCCASION',
    links: [
      { label: 'Engagement',    href: '/collections/rings?occasion=engagement' },
      { label: 'Wedding Bands', href: '/collections/rings?occasion=wedding' },
      { label: 'Right Hand',    href: '/collections/rings?occasion=fashion' },
      { label: 'Anniversary',   href: '/collections/rings?occasion=anniversary' },
    ],
  },
  PD: {
    heading: 'BY STONE',
    links: [
      { label: 'Lab Diamond', href: '/collections/pendants?stone=WLD' },
      { label: 'Sapphire',    href: '/collections/pendants?stone=SAP' },
      { label: 'Emerald',     href: '/collections/pendants?stone=EMR' },
      { label: 'Ruby',        href: '/collections/pendants?stone=RBY' },
    ],
  },
};

export default function Navbar() {
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unauthorizedFlash, setUnauthorizedFlash] = useState(false);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  const {
    cartOpen, searchOpen, cartCount,
    authUser, isAuthenticated, openAuthModal, signOut,
    savedDesigns, vaultItems, categories, catalog,
  } = useJewelryStore();
  const count = cartCount();
  const location = useLocation();
  const isAdmin = authUser?.role === 'admin';
  const userInitials = authUser
    ? `${authUser.firstName?.trim().charAt(0) || ''}${authUser.lastName?.trim().charAt(0) || ''}` || 'U'
    : '';

  const activeCategories = useMemo(
    () => categories.filter((c) => c.isActive !== false),
    [categories]
  );

  // Build dynamic mega-menu items from live categories + static utility links
  const navCategories = useMemo(() => {
    return activeCategories.map((cat) => {
      const catProducts = catalog.filter(
        (p) =>
          p.isActive !== false &&
          (p.categoryId === cat.id || p.category.toUpperCase() === cat.code.toUpperCase())
      );
      const featuredProduct =
        catProducts.find((p) => p.isNew) ||
        catProducts.find((p) => p.isBestseller) ||
        catProducts[0];

      const sections: { heading: string; links: { label: string; href: string }[] }[] = [];

      if (catProducts.length > 0) {
        sections.push({
          heading: cat.isJewelry ? 'BY STYLE' : 'FEATURED PIECES',
          links: catProducts.slice(0, 4).map((p) => ({
            label: p.name,
            href: p.isConfigurable === false ? `/products/${p.slug}` : `/configure/${p.slug}`,
          })),
        });
      }

      if (JEWELRY_SECONDARY_LINKS[cat.code]) {
        sections.push(JEWELRY_SECONDARY_LINKS[cat.code]);
      }

      return {
        id: cat.id,
        label: cat.name,
        slug: cat.slug,
        href: `/collections/${cat.slug}`,
        description: cat.description,
        sections,
        editorial: featuredProduct
          ? {
              label: `${featuredProduct.isNew ? 'NEW — ' : featuredProduct.isBestseller ? 'ICON — ' : ''}${featuredProduct.name}`,
              href:
                featuredProduct.isConfigurable === false
                  ? `/products/${featuredProduct.slug}`
                  : `/configure/${featuredProduct.slug}`,
              tag: featuredProduct.isNew ? 'New' : featuredProduct.isBestseller ? 'Bestseller' : cat.name,
            }
          : null,
      };
    });
  }, [activeCategories, catalog]);

  // Show up to 5 top-level categories directly, put overflow into "More" dropdown so navbar stays clean
  const primaryCategories = navCategories.slice(0, 5);
  const overflowCategories = navCategories.slice(5);

  const staticLinks = [
    { label: 'Shop Bespoke',  href: '/bespoke' },
    { label: 'Our Standards', href: '/#standards' },
    { label: 'Sizing Kits',   href: '/sizing-kit' },
  ];

  // Detect unauthorized redirect
  useEffect(() => {
    if (location.search.includes('unauthorized=1')) {
      setUnauthorizedFlash(true);
      const t = setTimeout(() => setUnauthorizedFlash(false), 4000);
      return () => clearTimeout(t);
    }
  }, [location.search]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
    setOpenMenu(null);
  }, [location.pathname]);

  // Close user menu on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleMouseEnter = (label: string) => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    setOpenMenu(label);
  };
  const handleMouseLeave = () => {
    hoverTimeout.current = setTimeout(() => setOpenMenu(null), 150);
  };

  const tierColors = authUser ? TIER_COLORS[authUser.membershipTier] : null;

  return (
    <>
      {/* Unauthorized access flash */}
      {unauthorizedFlash && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 text-[0.65rem] tracking-widest uppercase font-mono shadow-2xl"
          style={{ backgroundColor: '#CC2244', color: '#fff', borderRadius: 2 }}
        >
          ⚠ Unauthorized Access — Admin privileges required
        </div>
      )}
    <header
      className="sticky top-0 z-40 border-b"
      style={{ backgroundColor: 'var(--color-alabaster)', borderColor: 'var(--color-hairline)' }}
    >
      <div className="max-w-screen-xl mx-auto px-4 md:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-3">
            {/* Mobile menu toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 -ml-1.5 transition-opacity hover:opacity-60"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={20} style={{ color: 'var(--color-espresso)' }} /> : <Menu size={20} style={{ color: 'var(--color-espresso)' }} />}
            </button>

            {/* Logo */}
            <Link to="/" className="flex flex-col leading-none" style={{ fontFamily: 'var(--font-serif)' }}>
              <span className="text-2xl font-light tracking-[-0.04em]" style={{ color: 'var(--color-espresso)' }}>
                Heliora
              </span>
              <span className="text-[0.5rem] tracking-[0.12em] uppercase" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-stone)' }}>
                Made with Art, Worn with Grace.
              </span>
            </Link>
          </div>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {primaryCategories.map((item) => {
              const hasDropdown = item.sections.length > 0 || Boolean(item.editorial);
              return (
                <div
                  key={item.id}
                  className="relative"
                  onMouseEnter={() => hasDropdown ? handleMouseEnter(item.label) : undefined}
                  onMouseLeave={handleMouseLeave}
                >
                  <Link
                    to={item.href}
                    className="flex items-center gap-0.5 px-3 py-2 text-[0.75rem] tracking-[0.08em] uppercase transition-colors whitespace-nowrap"
                    style={{
                      fontFamily: 'var(--font-mono)',
                      color: location.pathname === item.href ? 'var(--color-champagne)' : 'var(--color-espresso)',
                    }}
                  >
                    {item.label}
                    {hasDropdown && <ChevronDown size={10} />}
                  </Link>

                  {/* Mega-menu dropdown */}
                  {openMenu === item.label && hasDropdown && (
                    <div
                      className="absolute left-0 top-full mt-0 min-w-[540px] p-8 shadow-2xl grid grid-cols-3 gap-8 z-50"
                      style={{ backgroundColor: 'var(--color-alabaster)', border: '1px solid var(--color-hairline)' }}
                      onMouseEnter={() => handleMouseEnter(item.label)}
                      onMouseLeave={handleMouseLeave}
                    >
                      {item.sections.map((section) => (
                        <div key={section.heading}>
                          <p className="section-label mb-4">{section.heading}</p>
                          <ul className="space-y-3">
                            {section.links.map((link) => (
                              <li key={link.label}>
                                <Link
                                  to={link.href}
                                  onClick={() => setOpenMenu(null)}
                                  className="text-sm transition-colors hover:opacity-60"
                                  style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontSize: '1rem', fontWeight: 300 }}
                                >
                                  {link.label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                      {item.editorial && (
                        <div className="col-span-1">
                          <p className="section-label mb-4">FEATURED</p>
                          <Link
                            to={item.editorial.href}
                            onClick={() => setOpenMenu(null)}
                            className="block p-4 border transition-colors hover:border-[var(--color-champagne)]"
                            style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}
                          >
                            <span className="text-[0.6rem] tracking-widest uppercase mb-2 block" style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-champagne)' }}>
                              {item.editorial.tag}
                            </span>
                            <span style={{ fontFamily: 'var(--font-serif)', fontSize: '0.95rem', color: 'var(--color-espresso)' }}>
                              {item.editorial.label}
                            </span>
                          </Link>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Overflow Categories Dropdown when admin adds more */}
            {overflowCategories.length > 0 && (
              <div
                className="relative"
                onMouseEnter={() => handleMouseEnter('__more')}
                onMouseLeave={handleMouseLeave}
              >
                <button
                  type="button"
                  onClick={() => setOpenMenu(openMenu === '__more' ? null : '__more')}
                  className="flex items-center gap-0.5 px-3 py-2 text-[0.75rem] tracking-[0.08em] uppercase transition-colors whitespace-nowrap"
                  style={{ fontFamily: 'var(--font-mono)', color: 'var(--color-espresso)' }}
                >
                  More Categories
                  <ChevronDown size={10} />
                </button>
                {openMenu === '__more' && (
                  <div
                    className="absolute left-0 top-full mt-0 w-64 p-5 shadow-2xl z-50 space-y-3"
                    style={{ backgroundColor: 'var(--color-alabaster)', border: '1px solid var(--color-hairline)' }}
                    onMouseEnter={() => handleMouseEnter('__more')}
                    onMouseLeave={handleMouseLeave}
                  >
                    <p className="section-label mb-2">COLLECTIONS</p>
                    {overflowCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={cat.href}
                        onClick={() => setOpenMenu(null)}
                        className="block py-1 text-base transition-colors hover:opacity-60"
                        style={{ fontFamily: 'var(--font-serif)', color: 'var(--color-espresso)', fontWeight: 300 }}
                      >
                        {cat.label}
                      </Link>
                    ))}
                    <div className="pt-2 border-t" style={{ borderColor: 'var(--color-hairline)' }}>
                      <Link
                        to="/collections/all"
                        onClick={() => setOpenMenu(null)}
                        className="section-label hover:opacity-70"
                        style={{ color: 'var(--color-champagne)' }}
                      >
                        View All Collections →
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {staticLinks.map((item) => (
              <Link
                key={item.label}
                to={item.href}
                className="flex items-center gap-0.5 px-3 py-2 text-[0.75rem] tracking-[0.08em] uppercase transition-colors whitespace-nowrap"
                style={{
                  fontFamily: 'var(--font-mono)',
                  color: location.pathname === item.href ? 'var(--color-champagne)' : 'var(--color-espresso)',
                }}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right icons */}
          <div className="flex items-center gap-1">
            {/* Admin Console Badge */}
            {isAdmin && (
              <Link
                to="/admin"
                className="hidden md:flex items-center gap-1.5 mr-2 px-3 py-1.5 text-[0.58rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90"
                style={{ backgroundColor: 'var(--color-champagne)', color: 'var(--color-espresso)' }}
              >
                <Shield size={10} />
                Admin Console
              </Link>
            )}

            <button onClick={searchOpen} className="p-2 transition-opacity hover:opacity-60" aria-label="Search">
              <Search size={18} style={{ color: 'var(--color-espresso)' }} />
            </button>

            {/* ── Auth Area ─────────────────────────────── */}
            {isAuthenticated && authUser ? (
              <div className="relative" ref={userMenuRef}>
                <button
                  id="navbar-user-menu-btn"
                  onClick={() => setUserMenuOpen(!userMenuOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 border transition-all hover:border-[var(--color-espresso)]"
                  style={{ borderColor: 'var(--color-hairline)' }}
                >
                  {/* Avatar initials */}
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center text-[0.55rem] font-mono flex-shrink-0"
                    style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-champagne)' }}
                  >
                    {userInitials}
                  </div>
                  <div className="hidden md:block text-left">
                    <p className="text-[0.65rem] tracking-wide font-medium" style={{ color: 'var(--color-espresso)' }}>
                      {authUser.firstName || authUser.email.split('@')[0]}
                    </p>
                    {tierColors && (
                      <span
                        className="text-[0.52rem] tracking-widest uppercase font-mono px-1.5 py-0.5 rounded-sm"
                        style={{ backgroundColor: tierColors.bg, color: tierColors.text }}
                      >
                        {authUser.membershipTier === 'Founding Author' ? 'Founding Member' : authUser.membershipTier}
                      </span>
                    )}
                  </div>
                  <ChevronDown size={10} style={{ color: 'var(--color-stone)' }} />
                </button>

                {/* Dropdown */}
                {userMenuOpen && (
                  <div
                    className="absolute right-0 top-full mt-1 w-56 py-2 z-50 shadow-xl"
                    style={{ backgroundColor: 'var(--color-alabaster)', border: '1px solid var(--color-hairline)' }}
                  >
                    <div className="px-4 py-3 border-b" style={{ borderColor: 'var(--color-hairline)' }}>
                      <p className="text-xs font-mono" style={{ color: 'var(--color-espresso)' }}>
                        {authUser.firstName} {authUser.lastName}
                      </p>
                      <p className="text-[0.6rem] font-mono mt-0.5" style={{ color: 'var(--color-stone)' }}>
                        {authUser.email}
                      </p>
                    </div>

                    {[
                      ...(isAdmin ? [{ icon: <Shield size={13} />, label: 'Admin Console', to: '/admin' }] : []),
                      { icon: <Archive size={13} />, label: `My Vault (${vaultItems.length})`, to: '/account?tab=vault' },
                      { icon: <BookOpen size={13} />, label: `My Designs (${savedDesigns.length})`, to: '/account?tab=designs' },
                      { icon: <Package size={13} />, label: 'Orders & Live QC', to: '/account?tab=orders' },
                      { icon: <Ruler size={13} />, label: 'Ring Size Profile', to: '/account?tab=profile' },
                    ].map(({ icon, label, to }) => (
                      <Link
                        key={label}
                        to={to}
                        onClick={() => setUserMenuOpen(false)}
                        className="flex items-center gap-3 px-4 py-2.5 text-[0.65rem] tracking-wide font-mono transition-colors hover:bg-[var(--color-ivory)]"
                        style={{
                          color: label === 'Admin Console' ? 'var(--color-champagne)' : 'var(--color-espresso)',
                          fontWeight: label === 'Admin Console' ? 500 : undefined,
                        }}
                      >
                        <span style={{ color: label === 'Admin Console' ? 'var(--color-champagne)' : 'var(--color-stone)' }}>{icon}</span>
                        {label}
                      </Link>
                    ))}

                    <div className="border-t mt-1" style={{ borderColor: 'var(--color-hairline)' }}>
                      <button
                        id="navbar-signout-btn"
                        onClick={() => { signOut(); setUserMenuOpen(false); }}
                        className="flex items-center gap-3 w-full px-4 py-2.5 text-[0.65rem] tracking-wide font-mono transition-colors hover:bg-[var(--color-ivory)]"
                        style={{ color: 'var(--color-stone)' }}
                      >
                        <LogOut size={13} />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Logged-out state */
              <button
                id="navbar-signin-btn"
                onClick={() => openAuthModal('login')}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 border text-[0.62rem] tracking-widest uppercase font-mono transition-all hover:border-[var(--color-espresso)] hover:bg-[var(--color-ivory)]"
                style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
              >
                <User size={12} />
                Sign In
              </button>
            )}

            {/* Mobile user icon (logged out) */}
            {!isAuthenticated && (
              <button
                className="md:hidden p-2 transition-opacity hover:opacity-60"
                onClick={() => openAuthModal('login')}
                aria-label="Sign in"
              >
                <User size={18} style={{ color: 'var(--color-espresso)' }} />
              </button>
            )}

            {/* Cart */}
            <button
              onClick={cartOpen}
              className="p-2 transition-opacity hover:opacity-60 relative"
              aria-label={`Cart (${count} items)`}
            >
              <ShoppingBag size={18} style={{ color: 'var(--color-espresso)' }} />
              {count > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full text-[0.55rem] flex items-center justify-center text-white font-mono"
                  style={{ backgroundColor: 'var(--color-champagne)' }}
                >
                  {count}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <div
          className="lg:hidden border-t px-4 py-5 space-y-5"
          style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-alabaster)' }}
        >
          <div>
            <p className="section-label mb-3">Categories</p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/collections/all"
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-2 border text-xs font-mono uppercase tracking-wider"
                style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
              >
                All Collections
              </Link>
              {navCategories.map((cat) => (
                <Link
                  key={cat.id}
                  to={cat.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3 py-2 border text-xs font-mono uppercase tracking-wider"
                  style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-espresso)' }}
                >
                  {cat.label}
                </Link>
              ))}
            </div>
          </div>
          <div className="border-t pt-4 flex flex-wrap gap-4" style={{ borderColor: 'var(--color-hairline)' }}>
            {staticLinks.map((link) => (
              <Link
                key={link.label}
                to={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-mono uppercase tracking-wider"
                style={{ color: 'var(--color-stone)' }}
              >
                {link.label}
              </Link>
            ))}
            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setMobileMenuOpen(false)}
                className="text-xs font-mono uppercase tracking-wider"
                style={{ color: 'var(--color-champagne)' }}
              >
                Admin Console
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Logged-in quick-action bar (thin strip below nav) */}
      {isAuthenticated && authUser && (
        <div
          className="border-t px-4 md:px-8 py-1.5 flex items-center gap-6 overflow-x-auto"
          style={{ borderColor: 'var(--color-hairline)', backgroundColor: isAdmin ? 'rgba(197,168,128,0.08)' : 'var(--color-ivory)' }}
        >
          {isAdmin ? (
            <>
              <span className="text-[0.58rem] tracking-widest uppercase font-mono flex items-center gap-1.5 whitespace-nowrap" style={{ color: 'var(--color-champagne)' }}>
                <Shield size={9} style={{ color: 'var(--color-champagne)' }} />
                Store Admin — Master Jeweller Access
              </span>
              <div className="h-3 w-px flex-shrink-0" style={{ backgroundColor: 'var(--color-hairline)' }} />
              <Link to="/admin" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-champagne)' }}>
                Dashboard
              </Link>
              <Link to="/admin?tab=categories" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                Categories
              </Link>
              <Link to="/admin?tab=catalog" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                Catalog
              </Link>
              <Link to="/admin?tab=pricing" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                Pricing
              </Link>
              <Link to="/admin?tab=orders" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                Orders
              </Link>
            </>
          ) : (
            <>
              <span className="text-[0.58rem] tracking-widest uppercase font-mono flex items-center gap-1.5 whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                <Sparkles size={9} style={{ color: 'var(--color-champagne)' }} />
                {authUser.membershipTier}
              </span>
              <div className="h-3 w-px flex-shrink-0" style={{ backgroundColor: 'var(--color-hairline)' }} />
              <Link to="/account?tab=vault" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                My Vault
              </Link>
              <Link to="/account?tab=designs" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                My Designs
              </Link>
              <Link to="/account?tab=orders" className="text-[0.58rem] tracking-widest uppercase font-mono hover:opacity-70 transition-opacity whitespace-nowrap" style={{ color: 'var(--color-stone)' }}>
                Live Orders
              </Link>
            </>
          )}
        </div>
      )}
    </header>
    </>
  );
}
