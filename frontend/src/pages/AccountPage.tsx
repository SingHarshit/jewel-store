import { useState, useEffect } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Check, Truck, Package, AlertCircle, LogOut, X, User, RotateCcw, MapPin, ExternalLink, CheckCircle2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useJewelryStore } from '../store/useJewelryStore';
import { ordersApi } from '../services/api';
import { formatPrice } from '../utils/pricingEngine';
import type { Order, ReturnRequest, ReturnStatus } from '../types/jewelry';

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

const RETURN_STATUS_LABELS: Record<ReturnStatus, string> = {
  REQUESTED: 'Return Requested',
  CONFIRMED: 'Return Confirmed',
  PICKUP_SCHEDULED: 'Pickup Scheduled',
  PICKED_UP: 'Picked Up',
  RECEIVED: 'Received at Studio',
  REFUNDED: 'Refunded',
  REJECTED: 'Return Declined',
};

const RETURN_REASONS = [
  'Damaged or defective item',
  'Received wrong item',
  'Size or fit issue',
  'Item not as described',
  'Changed my mind',
  'Other',
];

function getItemActiveReturn(order: Order, itemIndex: number, itemId?: string): ReturnRequest | undefined {
  const returns = Array.isArray(order.returnRequests) ? order.returnRequests : [];
  return returns.find((rr) => {
    if (rr.status === 'REJECTED') return false;
    return (rr.items || []).some(
      (it) =>
        (it.itemIndex !== undefined && it.itemIndex === itemIndex) ||
        (itemId && it.itemId && it.itemId === itemId)
    );
  });
}

function ReturnOrderModal({
  order,
  onClose,
  onSubmitted,
}: {
  order: Order;
  onClose: () => void;
  onSubmitted: (msg: string) => void;
}) {
  const eligibleItems = (order.items ?? [])
    .map((item, idx) => ({ item, idx }))
    .filter(({ item, idx }) => item.isReturnable === true && !getItemActiveReturn(order, idx, item.id));

  const [selectedIndices, setSelectedIndices] = useState<number[]>(() =>
    eligibleItems.map(({ idx }) => idx)
  );
  const [reason, setReason] = useState(RETURN_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleIndex = (idx: number) => {
    setSelectedIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIndices.length === 0) {
      setError('Please select at least one returnable item.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const payloadItems = selectedIndices.map((idx) => {
        const it = order.items[idx];
        return {
          itemIndex: idx,
          ...(it?.id ? { itemId: it.id } : {}),
          productId: it?.productId,
          quantity: it?.quantity || 1,
        };
      });
      const res = await ordersApi.requestReturn(order.id, {
        items: payloadItems,
        reason,
        notes: notes.trim() || undefined,
      });
      const retNum = res.returnRequest?.returnNumber || '';
      onSubmitted(
        `Return ${retNum} confirmed! Our delivery partner will contact you in the next 4 to 5 days. A confirmation email has been sent to you.`
      );
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Could not submit return request. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-lg bg-[#FAF9F5] border border-[#E5E1D8] p-6 shadow-2xl rounded-xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E1D8]">
          <div className="flex items-center gap-2">
            <RotateCcw size={16} className="text-[#8A6F45]" />
            <h3 className="text-lg font-medium text-[#141413]">Request Return</h3>
          </div>
          <button onClick={onClose} className="p-1 opacity-60 hover:opacity-100" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="bg-[#F0FBF4] border border-[#BCE5CC] rounded-lg p-3 text-xs text-[#146C3B] leading-relaxed">
            Once submitted, your return will be <strong>confirmed immediately</strong> and our delivery partner will contact you in the next <strong>4 to 5 days</strong> to arrange pickup. You&apos;ll also receive confirmation and status updates by email.
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
              <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="section-label block mb-2">Select Item(s) to Return</label>
            <div className="space-y-2">
              {eligibleItems.map(({ item, idx }) => {
                const checked = selectedIndices.includes(idx);
                return (
                  <label
                    key={item.id || idx}
                    className="flex items-start gap-3 p-3 rounded-lg border bg-white cursor-pointer transition-all"
                    style={{
                      borderColor: checked ? '#141413' : 'var(--color-hairline)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIndex(idx)}
                      className="mt-1 accent-[#141413]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#141413]">
                        {item.productName || item.sku || 'Handmade Item'}
                      </p>
                      <p className="text-xs text-stone-500">
                        Qty: {item.quantity || 1}
                        {item.sku ? ` · ${item.sku}` : ''}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className="section-label block mb-1.5">Reason for Return *</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#E5E1D8] rounded-lg bg-white text-[#141413] outline-none focus:border-[#141413]"
            >
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="section-label block mb-1.5">Additional Notes (Optional)</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Share any details that will help us process your return smoothly..."
              className="w-full px-3 py-2 text-sm border border-[#E5E1D8] rounded-lg bg-white text-[#141413] outline-none focus:border-[#141413] resize-none"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-[#E5E1D8] rounded-lg text-xs font-mono uppercase tracking-wider text-stone-600 hover:bg-stone-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || selectedIndices.length === 0}
              className="flex-1 py-2.5 bg-[#141413] text-[#F3F1EC] rounded-lg text-xs font-mono uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Submitting...' : 'Confirm Return'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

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
  const [returnOrderTarget, setReturnOrderTarget] = useState<Order | null>(null);
  const [returnSuccessBanner, setReturnSuccessBanner] = useState<string | null>(null);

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
          {returnSuccessBanner && (
            <div className="p-4 rounded-xl bg-[#F0FBF4] border border-[#BCE5CC] text-[#146C3B] text-sm flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 size={18} className="flex-shrink-0 mt-0.5" />
                <span>{returnSuccessBanner}</span>
              </div>
              <button onClick={() => setReturnSuccessBanner(null)} className="opacity-70 hover:opacity-100" aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          )}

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
              const orderAddr = (order.shippingAddress ?? {}) as Record<string, any>;
              const mapUrl =
                orderAddr.googleMapsUrl ||
                (typeof orderAddr.latitude === 'number' && typeof orderAddr.longitude === 'number'
                  ? `https://www.google.com/maps?q=${orderAddr.latitude},${orderAddr.longitude}`
                  : null);
              const hasReturnableAvailable =
                !isCancelled &&
                isPaid &&
                (order.items ?? []).some(
                  (it, idx) => it.isReturnable === true && !getItemActiveReturn(order, idx, it.id)
                );
              const returnRequests = Array.isArray(order.returnRequests) ? order.returnRequests : [];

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
                      {(order.items ?? []).map((item, idx) => {
                        const activeRet = getItemActiveReturn(order, idx, item.id);
                        return (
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
                              <div className="flex items-center flex-wrap gap-1.5 mt-1.5">
                                {activeRet ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6rem] font-semibold uppercase tracking-wider bg-[#FEF6E7] text-[#9A6700] border border-[#F2DAA8]">
                                    <RotateCcw size={10} />
                                    {RETURN_STATUS_LABELS[activeRet.status] || activeRet.status} ({activeRet.returnNumber})
                                  </span>
                                ) : item.isReturnable === true ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[0.6rem] font-medium bg-[#F0FBF4] text-[#146C3B] border border-[#BCE5CC]">
                                    Return Eligible
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[0.6rem] font-medium bg-[#FAF9F6] text-stone-500 border border-[#E5E1D8]">
                                    Non-returnable
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="text-sm font-medium flex-shrink-0" style={{ color: 'var(--color-espresso)' }}>
                              {formatPrice(Number(item.priceUSD || 0) * Number(item.quantity || 1), currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Google Maps Delivery Pin */}
                    {mapUrl && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F6] border text-xs" style={{ borderColor: 'var(--color-hairline)' }}>
                        <span className="inline-flex items-center gap-1.5 text-stone-600 truncate">
                          <MapPin size={13} className="text-[#8A6F45] flex-shrink-0" />
                          <span className="truncate">{orderAddr.mapAddress || 'Delivery pin attached'}</span>
                        </span>
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#146C3B] flex-shrink-0 underline"
                        >
                          Map <ExternalLink size={11} />
                        </a>
                      </div>
                    )}

                    {/* Return Requests Summary */}
                    {returnRequests.length > 0 && (
                      <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--color-hairline)' }}>
                        <p className="section-label">Return Status</p>
                        {returnRequests.map((rr) => (
                          <div
                            key={rr.id}
                            className="p-3 rounded-lg bg-[#FAF9F6] border text-xs space-y-1"
                            style={{ borderColor: 'var(--color-hairline)' }}
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-mono font-semibold text-[#141413]">{rr.returnNumber}</span>
                              <span className="px-2 py-0.5 rounded-full text-[0.6rem] font-semibold uppercase tracking-wider bg-[#E8F7EE] text-[#157A43]">
                                {RETURN_STATUS_LABELS[rr.status] || rr.status}
                              </span>
                            </div>
                            <p className="text-stone-600">Reason: {rr.reason}</p>
                            {rr.status === 'CONFIRMED' && (
                              <p className="text-[#146C3B]">
                                Our delivery partner will contact you in the next 4 to 5 days to arrange pickup.
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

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

                      <div className="flex items-center gap-2 flex-wrap">
                        {hasReturnableAvailable && (
                          <button
                            type="button"
                            onClick={() => setReturnOrderTarget(order)}
                            className="inline-flex items-center gap-1.5 text-[0.65rem] font-mono uppercase tracking-wider px-3 py-1.5 rounded-lg border text-[#141413] border-[#141413] hover:bg-[#141413] hover:text-[#F3F1EC] transition-colors"
                          >
                            <RotateCcw size={11} />
                            Request Return
                          </button>
                        )}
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

      {/* Request Return Modal */}
      <AnimatePresence>
        {returnOrderTarget && (
          <ReturnOrderModal
            order={returnOrderTarget}
            onClose={() => setReturnOrderTarget(null)}
            onSubmitted={(msg) => {
              setReturnSuccessBanner(msg);
              fetchOrders();
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
