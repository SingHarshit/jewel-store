import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Trash2, Plus, Minus, ShieldCheck, Truck, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useJewelryStore } from '../../store/useJewelryStore';
import ProductImage from '../common/ProductImage';
import { formatPrice, formatBNPL } from '../../utils/pricingEngine';

export default function CartDrawer() {
  const {
    isCartOpen, cartClose, cart, removeFromCart, updateCartItemQty,
    clearCart, currency, checkoutOpen, authUser,
  } = useJewelryStore();
  const isAdmin = authUser?.role === 'admin';

  const getQty = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1;
  };
  const getPrice = (val: unknown) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  };

  const totalPieces = cart.reduce((s, i) => s + getQty(i.quantity), 0);
  const subtotalUSD = cart.reduce((s, i) => s + getPrice(i.priceUSD) * getQty(i.quantity), 0);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') cartClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [cartClose]);

  // Prevent body scroll when open
  useEffect(() => {
    if (isCartOpen) document.body.style.overflow = 'hidden';
    else document.body.style.overflow = '';
    return () => { document.body.style.overflow = ''; };
  }, [isCartOpen]);

  return (
    <AnimatePresence>
      {isCartOpen && (
        <>
          {/* Overlay */}
          <motion.div
            className="drawer-overlay"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={cartClose}
          />

          {/* Drawer */}
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'tween', duration: 0.35, ease: [0.25, 0.1, 0.25, 1] }}
            className="fixed right-0 top-0 h-[100dvh] w-full max-w-md flex flex-col z-50 shadow-2xl"
            style={{ backgroundColor: 'var(--color-alabaster)' }}
            aria-label="Shopping bag"
            role="dialog"
          >
            {/* Header */}
            <div
              className="flex items-center justify-between px-4 sm:px-6 py-4 sm:py-5 border-b"
              style={{ borderColor: 'var(--color-hairline)' }}
            >
              <div>
                <h2 className="text-xl font-medium" style={{ color: 'var(--color-espresso)' }}>
                  Your Bag
                </h2>
                <p className="section-label mt-0.5">{totalPieces} {totalPieces === 1 ? 'item' : 'items'}</p>
              </div>
              <button onClick={cartClose} className="p-2 hover:opacity-60 transition-opacity" aria-label="Close bag">
                <X size={20} style={{ color: 'var(--color-espresso)' }} />
              </button>
            </div>

            {/* Cart items */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 space-y-5">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full gap-4 py-12 text-center">
                  <div
                    className="w-16 h-16 rounded-full flex items-center justify-center"
                    style={{ backgroundColor: 'var(--color-ivory)', border: '1px solid var(--color-hairline)' }}
                  >
                    <Sparkles size={26} style={{ color: 'var(--color-champagne)' }} />
                  </div>
                  <p className="text-xl font-medium" style={{ color: 'var(--color-espresso)' }}>
                    Your bag is empty
                  </p>
                  <p className="text-sm max-w-xs" style={{ color: 'var(--color-stone)' }}>
                    Explore our handcrafted finds to discover something made with love.
                  </p>
                  <Link
                    to="/collections/all"
                    onClick={cartClose}
                    className="mt-2 px-6 py-3 rounded-lg text-[0.7rem] tracking-widest uppercase transition-all"
                    style={{
                      backgroundColor: 'var(--color-espresso)',
                      color: 'var(--color-ivory)',
                      fontFamily: 'var(--font-mono)',
                    }}
                  >
                    Shop All Handmade
                  </Link>
                </div>
              ) : (
                cart.map((item) => {
                  const qty = getQty(item.quantity);
                  const unitPrice = getPrice(item.priceUSD);
                  return (
                    <div
                      key={item.id}
                      className="flex gap-4 pb-5 border-b"
                      style={{ borderColor: 'var(--color-hairline)' }}
                    >
                      {/* Thumbnail */}
                      <div
                        className="w-20 h-20 rounded-lg flex-shrink-0 overflow-hidden flex items-center justify-center"
                        style={{ backgroundColor: '#FAF9F6', border: '1px solid var(--color-hairline)' }}
                      >
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.productName ?? item.sku}
                          className="w-full h-full object-cover"
                          fallback={<Sparkles size={20} style={{ color: 'var(--color-champagne)' }} />}
                        />
                      </div>

                      {/* Details */}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium line-clamp-2 leading-snug" style={{ color: 'var(--color-espresso)' }}>
                          {item.productName ?? item.sku}
                        </p>

                        {item.selectedOptions && Object.keys(item.selectedOptions).length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1.5">
                            {Object.entries(item.selectedOptions).map(([optName, optVal]) => (
                              <span
                                key={optName}
                                className="text-[0.65rem] px-2 py-0.5 border font-mono rounded"
                                style={{
                                  borderColor: 'var(--color-hairline)',
                                  backgroundColor: 'var(--color-ivory)',
                                  color: 'var(--color-espresso)',
                                }}
                              >
                                {optName}: {optVal}
                              </span>
                            ))}
                          </div>
                        )}

                        {item.engraving && (
                          <p className="text-xs mt-1 italic" style={{ color: 'var(--color-stone)' }}>
                            Note: &ldquo;{item.engraving}&rdquo;
                          </p>
                        )}

                        {/* Qty + remove */}
                        <div className="flex items-center justify-between mt-3">
                          <div className="flex items-center gap-2 relative z-10">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (qty > 1) updateCartItemQty(item.id, qty - 1);
                              }}
                              className="w-7 h-7 rounded flex-shrink-0 flex items-center justify-center border hover:border-[var(--color-champagne)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                              style={{ borderColor: 'var(--color-hairline)' }}
                              disabled={qty <= 1}
                              aria-label="Decrease quantity"
                            >
                              <Minus size={12} />
                            </button>
                            <span className="text-xs font-mono min-w-[1.5rem] text-center select-none">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateCartItemQty(item.id, qty + 1);
                              }}
                              className="w-7 h-7 rounded flex-shrink-0 flex items-center justify-center border hover:border-[var(--color-champagne)] transition-colors cursor-pointer"
                              style={{ borderColor: 'var(--color-hairline)' }}
                              aria-label="Increase quantity"
                            >
                              <Plus size={12} />
                            </button>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-sm font-semibold" style={{ color: 'var(--color-espresso)' }}>
                              {formatPrice(unitPrice * qty, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFromCart(item.id);
                              }}
                              className="opacity-40 hover:opacity-100 transition-opacity cursor-pointer"
                              aria-label="Remove item"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            {cart.length > 0 && (
              <div className="px-6 py-5 border-t" style={{ borderColor: 'var(--color-hairline)', backgroundColor: 'var(--color-ivory)' }}>
                {/* Trust badges */}
                <div className="flex items-center gap-4 mb-4">
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-stone)' }}>
                    <ShieldCheck size={14} style={{ color: 'var(--color-champagne-dark)' }} />
                    <span className="text-[0.62rem] font-mono uppercase tracking-wider">
                      Quality Checked
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--color-stone)' }}>
                    <Truck size={14} style={{ color: 'var(--color-champagne-dark)' }} />
                    <span className="text-[0.62rem] font-mono uppercase tracking-wider">
                      Insured Shipping
                    </span>
                  </div>
                </div>

                {/* Totals */}
                <div className="flex items-baseline justify-between mb-1">
                  <span className="section-label">Subtotal</span>
                  <span className="text-xl font-semibold" style={{ color: 'var(--color-espresso)' }}>
                    {formatPrice(subtotalUSD, currency)}
                  </span>
                </div>
                <p className="text-xs mb-4" style={{ color: 'var(--color-stone)' }}>
                  Or 4× {formatBNPL(subtotalUSD, currency)} interest-free
                </p>

                {isAdmin && (
                  <p className="mb-3 p-2.5 rounded-lg text-xs text-amber-800 bg-amber-50 border border-amber-200">
                    Admin accounts cannot place orders. Sign in with a customer account to checkout.
                  </p>
                )}

                <button
                  disabled={isAdmin}
                  onClick={() => checkoutOpen()}
                  className="w-full py-3.5 rounded-lg text-[0.75rem] tracking-[0.15em] uppercase font-mono transition-all hover:opacity-90 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
                >
                  {isAdmin ? 'Admin Cannot Checkout' : 'Proceed to Checkout'}
                </button>

                <button
                  onClick={() => { clearCart(); cartClose(); }}
                  className="w-full mt-2 py-2 text-[0.65rem] tracking-widest uppercase font-mono opacity-40 hover:opacity-70 transition-opacity"
                  style={{ color: 'var(--color-espresso)' }}
                >
                  Clear Bag
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
