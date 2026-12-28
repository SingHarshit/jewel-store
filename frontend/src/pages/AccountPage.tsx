import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Check, Truck, Package, AlertCircle, LogOut, X, User } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useJewelryStore } from '../store/useJewelryStore';
import { formatPrice } from '../utils/pricingEngine';
import type { Order } from '../types/jewelry';

type SimpleAccountTab = 'orders' | 'profile';

const TABS: { id: SimpleAccountTab; label: string }[] = [
  { id: 'orders', label: 'My Orders' },
  { id: 'profile', label: 'My Profile' },
];

const ORDER_STATUS_LABELS: Record<string, string> = {
  PENDING_PAYMENT: 'Awaiting Payment',
  PLACED: 'Order Confirmed',
  IN_PRODUCTION: 'Being Handcrafted',
  COMPLETED: 'Delivered',
  CANCELLED: 'Cancelled',
};

function CancelOrderModal({
  order,
  onClose,
  onConfirm,
}: {
  order: Order;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('Changed my mind before dispatch');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await onConfirm(reason);
    setLoading(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-md bg-[#FAF9F5] border border-[#E5E1D8] p-6 shadow-2xl rounded-xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E1D8]">
          <h3 className="text-lg font-medium text-[#141413]">Cancel Order</h3>
          <button onClick={onClose} className="p-1 opacity-60 hover:opacity-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <p className="text-xs text-stone-600 leading-relaxed">
            Are you sure you want to cancel order <strong>{order.orderNumber}</strong>?
          </p>

          <div>
            <label className="section-label block mb-1.5">Reason for Cancellation</label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="input-underline resize-none w-full"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-[#E5E1D8] rounded-lg text-xs font-mono uppercase tracking-wider text-stone-600 hover:bg-stone-100"
            >
              Keep Order
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 bg-red-600 text-white rounded-lg text-xs font-mono uppercase tracking-wider hover:bg-red-700 disabled:opacity-50"
            >
              {loading ? 'Cancelling...' : 'Confirm Cancel'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

export default function AccountPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const rawTab = searchParams.get('tab');
  const activeTab: SimpleAccountTab = rawTab === 'profile' ? 'profile' : 'orders';

  const {
    orders,
    currency,
    authUser,
    isAuthenticated,
    signOut,
    cancelOrder,
    fetchOrders,
  } = useJewelryStore();

  const [cancelOrderTarget, setCancelOrderTarget] = useState<Order | null>(null);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const setTab = (tab: SimpleAccountTab) => setSearchParams({ tab });

  const displayName = authUser
    ? [authUser.firstName, authUser.lastName].filter(Boolean).join(' ').trim() || authUser.email
    : 'Guest';
  const displayInitials = authUser
    ? `${authUser.firstName?.trim().charAt(0) || ''}${authUser.lastName?.trim().charAt(0) || ''}`.toUpperCase() || 'U'
    : 'U';
  const memberSince = authUser?.createdAt
    ? new Date(authUser.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : '';

  return (
    <div className="max-w-screen-xl mx-auto px-4 md:px-8 py-10 animate-fade-up">
      {/* Page header */}
      <div className="flex items-start justify-between gap-4 mb-8 flex-wrap">
        <div className="flex items-center gap-4">
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center text-lg font-medium flex-shrink-0"
            style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-champagne)' }}
          >
            {displayInitials}
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-medium" style={{ color: 'var(--color-espresso)' }}>
              {displayName}
            </h1>
            {authUser?.email && (
              <p className="text-xs font-mono mt-0.5" style={{ color: 'var(--color-stone)' }}>
                {authUser.email}
              </p>
            )}
            {memberSince && (
              <p className="text-[0.65rem] font-mono uppercase tracking-wider mt-1" style={{ color: 'var(--color-champagne-dark)' }}>
                Member since {memberSince}
              </p>
            )}
          </div>
        </div>
        {isAuthenticated && (
          <button
            onClick={() => { signOut(); navigate('/'); }}
            className="flex items-center gap-2 px-4 py-2 border rounded-lg text-[0.65rem] tracking-widest uppercase font-mono transition-all hover:border-[var(--color-espresso)]"
            style={{ borderColor: 'var(--color-hairline)', color: 'var(--color-stone)' }}
          >
            <LogOut size={12} /> Sign Out
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex border-b mb-8 overflow-x-auto no-scrollbar" style={{ borderColor: 'var(--color-hairline)' }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setTab(tab.id)}
            className="flex-shrink-0 pb-3 px-1 mr-6 sm:mr-8 text-[0.72rem] tracking-widest uppercase font-mono transition-all"
            style={{
              borderBottom: `2px solid ${activeTab === tab.id ? 'var(--color-espresso)' : 'transparent'}`,
              marginBottom: '-1px',
              color: activeTab === tab.id ? 'var(--color-espresso)' : 'var(--color-stone)',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── TAB: MY ORDERS ─────────────────────────────────── */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          {orders.length === 0 ? (
            <div className="text-center py-16 border rounded-xl bg-white" style={{ borderColor: 'var(--color-hairline)' }}>
              <Package size={36} className="mx-auto mb-3 opacity-30" style={{ color: 'var(--color-espresso)' }} />
              <p className="text-lg font-medium mb-1" style={{ color: 'var(--color-espresso)' }}>
                No orders yet
              </p>
              <p className="text-sm mb-5" style={{ color: 'var(--color-stone)' }}>
                Explore our handcrafted collection to place your first order.
              </p>
              <Link
                to="/collections/all"
                className="inline-flex px-6 py-3 rounded-lg text-xs font-mono uppercase tracking-widest"
                style={{ backgroundColor: 'var(--color-espresso)', color: 'var(--color-ivory)' }}
              >
                Shop Handmade
              </Link>
            </div>
          ) : (
            orders.map((order) => {
              const statusLabel = ORDER_STATUS_LABELS[order.orderStatus || 'PLACED'] || order.orderStatus || 'Processing';
              const isCancelled = order.orderStatus === 'CANCELLED';
              const isPaid = order.paymentStatus === 'CAPTURED';

              return (
                <div
                  key={order.id}
                  className="rounded-xl border bg-white overflow-hidden"
                  style={{ borderColor: 'var(--color-hairline)' }}
                >
                  <div
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b"
                    style={{ borderColor: 'var(--color-hairline)', backgroundColor: '#FAF9F6' }}
                  >
                    <div>
                      <p className="font-mono text-xs font-semibold" style={{ color: 'var(--color-espresso)' }}>
                        {order.orderNumber}
                      </p>
                      <p className="text-[0.68rem] mt-0.5" style={{ color: 'var(--color-stone)' }}>
                        Placed {new Date(order.placedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>

                    <div className="flex items-center flex-wrap gap-2">
                      <span
                        className="px-2.5 py-1 rounded-full text-[0.62rem] font-semibold uppercase tracking-wider"
                        style={{
                          backgroundColor: isCancelled ? '#FEECEE' : isPaid ? '#E8F7EE' : '#FEF6E7',
                          color: isCancelled ? '#B42318' : isPaid ? '#157A43' : '#9A6700',
                        }}
                      >
                        {statusLabel}
                      </span>
                      <span className="text-base font-semibold" style={{ color: 'var(--color-espresso)' }}>
                        {formatPrice(order.totalUSD, currency)}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-4">
                    {/* Items */}
                    <div className="space-y-3">
                      {(order.items ?? []).map((item, idx) => (
                        <div key={item.id || idx} className="flex items-start justify-between gap-4 pb-3 border-b last:border-b-0 last:pb-0" style={{ borderColor: 'var(--color-hairline)' }}>
                          <div className="min-w-0">
                            <p className="text-sm font-medium" style={{ color: 'var(--color-espresso)' }}>
                              {item.productName || item.sku || 'Handmade Product'}
                            </p>
                            <p className="text-xs mt-0.5" style={{ color: 'var(--color-stone)' }}>
                              Qty: {item.quantity || 1}
                              {item.selectedOptions && Object.keys(item.selectedOptions).length > 0 && (
                                <> · {Object.entries(item.selectedOptions).map(([k, v]) => `${k}: ${v}`).join(' · ')}</>
                              )}
                            </p>
                            {item.engraving && (
                              <p className="text-xs italic mt-0.5" style={{ color: 'var(--color-stone)' }}>
                                Note: &ldquo;{item.engraving}&rdquo;
                              </p>
                            )}
                          </div>
                          <span className="text-sm font-medium flex-shrink-0" style={{ color: 'var(--color-espresso)' }}>
                            {formatPrice(Number(item.priceUSD || 0) * Number(item.quantity || 1), currency)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Status / Tracking footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--color-hairline)' }}>
                      <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-stone)' }}>
                        {isCancelled ? (
                          <>
                            <AlertCircle size={14} style={{ color: '#B42318' }} />
                            <span>{order.cancellationReason || 'Order cancelled'}</span>
                          </>
                        ) : order.trackingNumber ? (
                          <>
                            <Truck size={14} style={{ color: '#157A43' }} />
                            <span>Tracking: <strong className="font-mono text-[#141413]">{order.trackingNumber}</strong></span>
                          </>
                        ) : (
                          <>
                            <Check size={14} style={{ color: '#A8895E' }} />
                            <span>We&apos;ll email tracking details once your order ships.</span>
                          </>
                        )}
                      </div>

                      {!isCancelled && order.orderStatus !== 'COMPLETED' && (
                        <button
                          type="button"
                          onClick={() => setCancelOrderTarget(order)}
                          className="text-[0.65rem] font-mono uppercase tracking-wider px-3 py-1.5 rounded-lg border text-red-700 border-red-200 hover:bg-red-50 transition-colors"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── TAB: MY PROFILE ─────────────────────────────────── */}
      {activeTab === 'profile' && (
        <div className="max-w-xl rounded-xl border bg-white p-6 space-y-5" style={{ borderColor: 'var(--color-hairline)' }}>
          <div className="flex items-center gap-2 pb-3 border-b" style={{ borderColor: 'var(--color-hairline)' }}>
            <User size={16} style={{ color: 'var(--color-champagne-dark)' }} />
            <h2 className="text-lg font-medium" style={{ color: 'var(--color-espresso)' }}>
              Account Details
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <p className="section-label mb-1">First Name</p>
              <p style={{ color: 'var(--color-espresso)' }}>{authUser?.firstName || '—'}</p>
            </div>
            <div>
              <p className="section-label mb-1">Last Name</p>
              <p style={{ color: 'var(--color-espresso)' }}>{authUser?.lastName || '—'}</p>
            </div>
            <div className="sm:col-span-2">
              <p className="section-label mb-1">Email Address</p>
              <p style={{ color: 'var(--color-espresso)' }}>{authUser?.email || '—'}</p>
            </div>
            {memberSince && (
              <div>
                <p className="section-label mb-1">Member Since</p>
                <p style={{ color: 'var(--color-espresso)' }}>{memberSince}</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cancel Order Modal */}
      <AnimatePresence>
        {cancelOrderTarget && (
          <CancelOrderModal
            order={cancelOrderTarget}
            onClose={() => setCancelOrderTarget(null)}
            onConfirm={async (reason) => {
              await cancelOrder(cancelOrderTarget.id, reason);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
