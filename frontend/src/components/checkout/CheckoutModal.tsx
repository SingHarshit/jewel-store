import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  X,
  ShieldCheck,
  Truck,
  Lock,
  Check,
  AlertCircle,
  Sparkles,
  CreditCard,
  Layers,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useJewelryStore } from '../../store/useJewelryStore';
import { ordersApi, isMockToken } from '../../services/api';
import { formatPrice, formatBNPL } from '../../utils/pricingEngine';
import { openRazorpayCheckout } from '../../utils/razorpay';
import GoogleMapLocationPicker, { type SelectedMapLocation } from './GoogleMapLocationPicker';
import type { ShippingAddress, PaymentMethod } from '../../types/jewelry';

export default function CheckoutModal() {
  const navigate = useNavigate();
  const {
    isCheckoutOpen,
    checkoutClose,
    cart,
    currency,
    authUser,
    isAuthenticated,
    token,
    openAuthModal,
    onPaymentSuccess,
    setActiveAccountTab,
  } = useJewelryStore();

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successOrder, setSuccessOrder] = useState<any | null>(null);

  // Form State — never pre-fill fake customer addresses
  const [fullName, setFullName] = useState(
    authUser ? [authUser.firstName, authUser.lastName].filter(Boolean).join(' ').trim() : ''
  );
  const [email, setEmail] = useState(authUser?.email || '');
  const [phone, setPhone] = useState('');
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('India');
  const [mapLocation, setMapLocation] = useState<SelectedMapLocation | null>(null);
  const [orderNotes, setOrderNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('RAZORPAY');

  const handleMapLocationChange = (loc: SelectedMapLocation | null) => {
    setMapLocation(loc);
    if (!loc) return;
    if (loc.street) setStreet(loc.street);
    if (loc.city) setCity(loc.city);
    if (loc.state) setState(loc.state);
    if (loc.postalCode) setPostalCode(loc.postalCode);
    if (loc.country) setCountry(loc.country);
  };

  // Sync name & email from authenticated user
  useEffect(() => {
    if (authUser) {
      const derivedName = [authUser.firstName, authUser.lastName].filter(Boolean).join(' ').trim();
      if (derivedName) setFullName((prev) => prev || derivedName);
      if (authUser.email) setEmail((prev) => prev || authUser.email);
    }
  }, [authUser]);

  // Require real non-admin authentication whenever checkout modal is open
  useEffect(() => {
    if (!isCheckoutOpen || successOrder) return;
    const liveToken = token || localStorage.getItem('heirest-token');
    if (!isAuthenticated || !liveToken || isMockToken(liveToken)) {
      checkoutClose();
      openAuthModal('login', undefined, 'Please sign in to proceed to checkout and payment.');
      return;
    }
    if (authUser?.role === 'admin') {
      checkoutClose();
    }
  }, [isCheckoutOpen, successOrder, isAuthenticated, token, authUser, checkoutClose, openAuthModal]);

  const subtotalUSD = cart.reduce((sum, item) => sum + item.priceUSD * item.quantity, 0);
  const finalTotalUSD = Math.max(0, subtotalUSD);

  const handlePay = async () => {
    const liveToken = token || localStorage.getItem('heirest-token');
    if (!isAuthenticated || !liveToken || isMockToken(liveToken)) {
      checkoutClose();
      openAuthModal('login', undefined, 'Please sign in to proceed to payment.');
      return;
    }

    if (authUser?.role === 'admin') {
      setErrorMessage('Admin accounts cannot place customer orders. Please use a customer account.');
      return;
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();
    const phoneDigits = trimmedPhone.replace(/\D/g, '');
    const trimmedStreet = street.trim();
    const trimmedCity = city.trim();
    const trimmedState = state.trim();
    const trimmedPostal = postalCode.trim();
    const trimmedCountry = country.trim();

    if (trimmedName.length < 2) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address for order confirmation.');
      return;
    }
    if (phoneDigits.length < 7 || phoneDigits.length > 15) {
      setErrorMessage('Please enter a valid contact phone number (7–15 digits).');
      return;
    }
    if (trimmedStreet.length < 5) {
      setErrorMessage('Please enter your complete street address.');
      return;
    }
    if (trimmedCity.length < 2) {
      setErrorMessage('Please enter your city or suburb.');
      return;
    }
    if (trimmedState.length < 2) {
      setErrorMessage('Please enter your state or province.');
      return;
    }
    if (trimmedPostal.length < 3) {
      setErrorMessage('Please enter a valid postal / PIN code.');
      return;
    }
    if (trimmedCountry.length < 2) {
      setErrorMessage('Please enter your country.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    const shippingAddress: ShippingAddress & { email: string } = {
      fullName: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      street: trimmedStreet,
      city: trimmedCity,
      state: trimmedState,
      postalCode: trimmedPostal,
      country: trimmedCountry,
      name: trimmedName,
      line1: trimmedStreet,
      postcode: trimmedPostal,
      ...(mapLocation
        ? {
            ...(Number.isFinite(mapLocation.latitude) && (mapLocation.latitude !== 0 || mapLocation.longitude !== 0)
              ? { latitude: mapLocation.latitude, longitude: mapLocation.longitude }
              : {}),
            mapAddress: mapLocation.mapAddress,
            googleMapsUrl: mapLocation.googleMapsUrl,
          }
        : {}),
    };

    try {
      // 1. Create order and initiate Razorpay checkout on backend
      const checkoutRes = await ordersApi.checkout({
        items: cart,
        shippingAddress,
        currency,
        orderNotes: orderNotes.trim() || undefined,
        paymentMethod,
      });

      const razorpayOrderId = checkoutRes.razorpayOrderId;
      const razorpayKeyId = checkoutRes.razorpayKeyId;
      if (!razorpayKeyId) {
        throw new Error('Payment gateway is not configured on the server.');
      }
      const orderId = checkoutRes.id;
      const amountInCents = checkoutRes.amountInCents || Math.round(finalTotalUSD * 100);

      // 2. Open Razorpay Gateway
      await openRazorpayCheckout(
        {
          key: razorpayKeyId,
          amount: amountInCents,
          currency: currency || 'INR',
          name: 'HELIORA',
          description: `Order ${checkoutRes.orderNumber}`,
          order_id: razorpayOrderId,
          prefill: {
            name: trimmedName,
            email: trimmedEmail,
            contact: trimmedPhone,
          },
          notes: {
            orderId,
            orderNumber: checkoutRes.orderNumber,
          },
          handler: async (response) => {
            try {
              // 3. Verify Payment Signature on Backend
              const verificationRes = await ordersApi.verifyPayment({
                orderId,
                razorpayOrderId: response.razorpay_order_id,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpaySignature: response.razorpay_signature,
                method: paymentMethod,
              });

              const capturedOrder = verificationRes.order || checkoutRes;
              onPaymentSuccess(capturedOrder);
              setSuccessOrder(capturedOrder);
            } catch (err: any) {
              setErrorMessage(err?.response?.data?.error?.message || 'Payment signature verification failed.');
            } finally {
              setLoading(false);
            }
          },
          modal: {
            ondismiss: () => {
              setLoading(false);
            },
          },
        },
        async (error) => {
          // Record payment failure on backend
          await ordersApi.reportPaymentFailure({
            orderId,
            razorpayOrderId,
            errorCode: error?.code,
            errorDescription: error?.description || 'Payment cancelled or declined by issuing bank',
            metadata: error,
          });
          setErrorMessage(error?.description || 'Payment was declined or cancelled. Please select another card or retry.');
          setLoading(false);
        }
      );
    } catch (err: any) {
      if (err?.response?.status === 401) {
        checkoutClose();
        openAuthModal('login', undefined, 'Your session expired. Please sign in to complete payment.');
        setLoading(false);
        return;
      }
      const errObj = err?.response?.data?.error;
      const fieldErrs = errObj?.details?.fieldErrors;
      let detail = '';
      if (fieldErrs && typeof fieldErrs === 'object') {
        const parts: string[] = [];
        Object.entries(fieldErrs).forEach(([k, v]) => {
          if (Array.isArray(v) && v.length > 0) parts.push(`${k}: ${v.join(', ')}`);
        });
        if (parts.length > 0) detail = ` (${parts.join(' · ')})`;
      }
      setErrorMessage((errObj?.message || err?.message || 'Checkout failed. Please try again.') + detail);
      setLoading(false);
    }
  };

  if (!isCheckoutOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => {
            if (!loading && !successOrder) checkoutClose();
          }}
          className="fixed inset-0 bg-[#141413]/70 backdrop-blur-sm"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.28, ease: [0.25, 0.1, 0.25, 1] }}
          className="relative w-full max-w-4xl bg-[#FAF9F5] border border-[#E5E1D8] shadow-2xl z-10 my-auto max-h-[94dvh] flex flex-col rounded-sm overflow-hidden"
          style={{ fontFamily: 'var(--font-sans)' }}
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#E5E1D8] bg-[#141413] text-[#F3F1EC]">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[0.6rem] tracking-[0.2em] font-mono text-[#C5A880] uppercase">
                  HELIORA &bull; SECURE CHECKOUT
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-light mt-0.5 text-[#F3F1EC]">
                {successOrder ? 'Order Confirmed' : 'Shipping & Payment'}
              </h2>
            </div>
            {!loading && (
              <button
                onClick={checkoutClose}
                className="p-2 opacity-60 hover:opacity-100 transition-opacity text-[#F3F1EC]"
                aria-label="Close checkout"
              >
                <X size={20} />
              </button>
            )}
          </div>

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 sm:space-y-8">
            {successOrder ? (
              // ── ORDER SUCCESS SCREEN ──
              <div className="text-center py-6 sm:py-10 max-w-lg mx-auto space-y-6 animate-fade-in">
                <div className="w-16 h-16 rounded-full bg-[#C5A880]/15 border border-[#C5A880] flex items-center justify-center mx-auto text-[#C5A880]">
                  <Sparkles size={28} />
                </div>

                <div>
                  <span className="text-[0.65rem] font-mono tracking-[0.2em] text-[#C5A880] uppercase">
                    ORDER PLACED &bull; PAYMENT CAPTURED
                  </span>
                  <h3 className="text-3xl font-light text-[#141413] mt-1">
                    Thank You for Your Order!
                  </h3>
                  <p className="text-xs font-mono text-stone-500 mt-2">
                    ORDER NUMBER: <strong className="text-[#141413]">{successOrder.orderNumber}</strong>
                  </p>
                </div>

                {/* Order confirmation note */}
                <div className="bg-white border border-[#E5E1D8] rounded-lg p-5 text-left space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700">
                    <Check size={16} />
                    <span className="text-xs font-mono tracking-widest uppercase font-medium">
                      Handcrafted Order Confirmed
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 leading-relaxed font-sans">
                    We&apos;ve received your order and payment. Our team is carefully preparing, quality-checking, and packing your items for insured dispatch.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-4">
                  <button
                    onClick={() => {
                      checkoutClose();
                      setActiveAccountTab('orders');
                      navigate('/account?tab=orders');
                    }}
                    className="flex-1 py-3.5 rounded-lg bg-[#141413] text-[#F3F1EC] text-xs font-mono uppercase tracking-widest hover:opacity-90 transition-all"
                  >
                    Track My Order
                  </button>
                  <button
                    onClick={() => {
                      checkoutClose();
                      navigate('/collections/all');
                    }}
                    className="flex-1 py-3.5 border border-[#141413] text-[#141413] text-xs font-mono uppercase tracking-widest hover:bg-[#141413] hover:text-[#F3F1EC] transition-all"
                  >
                    Continue Exploring
                  </button>
                </div>
              </div>
            ) : (
              // ── CHECKOUT FORM ──
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Left: Shipping & Payment Details */}
                <div className="lg:col-span-7 space-y-6">
                  {errorMessage && (
                    <div className="p-4 bg-red-50 border border-red-200 text-red-800 text-xs flex items-start gap-2.5 font-sans">
                      <AlertCircle size={16} className="text-red-600 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">{errorMessage}</div>
                    </div>
                  )}

                  {/* Section: Shipping Address */}
                  <div>
                    <h3 className="text-xs font-mono tracking-[0.2em] uppercase text-stone-500 mb-4 pb-1 border-b border-[#E5E1D8]">
                      01 &bull; Insured Delivery Address
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="section-label block mb-1">Full Name *</label>
                        <input
                          type="text"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="input-underline"
                          placeholder="Lord / Lady / Name"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Email (Order Confirmation) *</label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="input-underline"
                          placeholder="client@heliora.co"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Contact Phone (Courier) *</label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="input-underline"
                          placeholder="+61 400 000 000"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="section-label block mb-1">Street Address *</label>
                        <input
                          type="text"
                          value={street}
                          onChange={(e) => setStreet(e.target.value)}
                          className="input-underline"
                          placeholder="Residence, Suite, Apartment"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">City / Suburb *</label>
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="input-underline"
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">State / Province *</label>
                        <input
                          type="text"
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                          className="input-underline"
                          required
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Postal Code *</label>
                        <input
                          type="text"
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          className="input-underline"
                          required
                        />
                      </div>
                      <div>
                        <label className="section-label block mb-1">Country *</label>
                        <input
                          type="text"
                          value={country}
                          onChange={(e) => setCountry(e.target.value)}
                          className="input-underline"
                          required
                        />
                      </div>
                    </div>

                    <div className="mt-5">
                      <GoogleMapLocationPicker
                        value={mapLocation}
                        onChange={handleMapLocationChange}
                      />
                    </div>
                  </div>

                  {/* Section: Order Notes */}
                  <div>
                    <h3 className="text-xs font-mono tracking-[0.2em] uppercase text-stone-500 mb-2 pb-1 border-b border-[#E5E1D8]">
                      02 &bull; Delivery &amp; Gift Notes
                    </h3>
                    <textarea
                      rows={2}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Special delivery instructions, gift message, or custom packaging note..."
                      className="input-underline resize-none"
                    />
                  </div>

                  {/* Section: Payment Method */}
                  <div>
                    <h3 className="text-xs font-mono tracking-[0.2em] uppercase text-stone-500 mb-3 pb-1 border-b border-[#E5E1D8]">
                      03 &bull; Payment Selection
                    </h3>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('RAZORPAY')}
                        className={`p-3.5 border text-left flex flex-col justify-between transition-all ${
                          paymentMethod === 'RAZORPAY'
                            ? 'border-[#141413] bg-white shadow-sm'
                            : 'border-[#E5E1D8] bg-[#FAF9F5] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2">
                          <CreditCard size={18} className="text-[#C5A880]" />
                          {paymentMethod === 'RAZORPAY' && <Check size={14} className="text-[#141413]" />}
                        </div>
                        <div>
                          <p className="text-xs font-mono uppercase tracking-widest text-[#141413]">
                            Razorpay Gateway
                          </p>
                          <p className="text-[0.65rem] text-stone-500 mt-0.5">
                            Credit/Debit, NetBanking, UPI
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setPaymentMethod('BNPL_INSTALLMENTS')}
                        className={`p-3.5 border text-left flex flex-col justify-between transition-all ${
                          paymentMethod === 'BNPL_INSTALLMENTS'
                            ? 'border-[#141413] bg-white shadow-sm'
                            : 'border-[#E5E1D8] bg-[#FAF9F5] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full mb-2">
                          <Layers size={18} className="text-[#C5A880]" />
                          {paymentMethod === 'BNPL_INSTALLMENTS' && <Check size={14} className="text-[#141413]" />}
                        </div>
                        <div>
                          <p className="text-xs font-mono uppercase tracking-widest text-[#141413]">
                            4x BNPL Payments
                          </p>
                          <p className="text-[0.65rem] text-stone-500 mt-0.5">
                            4&times; {formatBNPL(finalTotalUSD, currency)} interest-free
                          </p>
                        </div>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Right: Order Summary & Voucher Box */}
                <div className="lg:col-span-5 bg-white border border-[#E5E1D8] p-6 flex flex-col justify-between">
                  <div className="space-y-5">
                    <h3 className="text-xs font-mono tracking-[0.2em] uppercase text-stone-500 pb-2 border-b border-[#E5E1D8]">
                      Commission Summary ({cart.length} {cart.length === 1 ? 'piece' : 'pieces'})
                    </h3>

                    {/* Cart Items List */}
                    <div className="space-y-3 max-h-48 overflow-y-auto pr-1">
                      {cart.map((item) => {
                        const selectedEntries = item.selectedOptions
                          ? Object.entries(item.selectedOptions).filter(([, v]) => String(v ?? '').trim() !== '')
                          : [];
                        return (
                          <div key={item.id} className="flex justify-between items-start text-xs pb-2 border-b border-[#F0ECE1]">
                            <div className="min-w-0 pr-2">
                              <p className="font-serif font-light text-sm text-[#141413] truncate">
                                {item.productName || item.sku}
                              </p>
                              <p className="text-[0.7rem] text-stone-500 font-mono">
                                Qty: {item.quantity} &bull; {item.isConfigurable !== false && item.config?.caratWeight ? `${item.config.caratWeight}ct` : item.sku}
                              </p>
                              {selectedEntries.length > 0 && (
                                <p className="text-[0.68rem] text-stone-600 mt-0.5">
                                  {selectedEntries.map(([k, v]) => `${k}: ${v}`).join(' · ')}
                                </p>
                              )}
                              {item.engraving && (
                                <p className="text-[0.68rem] text-stone-500 italic mt-0.5">
                                  {item.isConfigurable === false ? 'Note' : 'Engraving'}: "{item.engraving}"
                                </p>
                              )}
                            </div>
                            <span className="font-mono text-stone-800 flex-shrink-0">
                              {formatPrice(item.priceUSD * item.quantity, currency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Price Breakdown */}
                    <div className="pt-3 border-t border-[#E5E1D8] space-y-1.5 text-xs font-sans">
                      <div className="flex justify-between text-stone-600">
                        <span>Subtotal</span>
                        <span className="font-mono">{formatPrice(subtotalUSD, currency)}</span>
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>Insured Courier Shipping</span>
                        <span className="text-[0.65rem] font-mono text-[#C5A880] tracking-wider uppercase font-medium">
                          FREE
                        </span>
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>Quality Check &amp; Safe Packaging</span>
                        <span className="text-[0.65rem] font-mono text-[#C5A880] tracking-wider uppercase font-medium">
                          INCLUDED
                        </span>
                      </div>
                      <div className="flex justify-between text-base font-serif font-light text-[#141413] pt-3 border-t border-[#E5E1D8]">
                        <span>Total Due</span>
                        <span className="text-xl font-light">
                          {formatPrice(finalTotalUSD, currency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Checkout Button */}
                  <div className="pt-6 space-y-3">
                    <button
                      type="button"
                      disabled={loading || cart.length === 0}
                      onClick={handlePay}
                      className="w-full py-4 bg-[#141413] hover:bg-[#2A2A28] disabled:opacity-50 text-[#F3F1EC] text-xs font-mono tracking-[0.18em] uppercase transition-all flex items-center justify-center gap-2 shadow-lg hover:shadow-xl active:scale-[0.99]"
                    >
                      <Lock size={14} className="text-[#C5A880]" />
                      <span>
                        {loading ? 'Initiating Gateway...' : `Authorize & Pay ${formatPrice(finalTotalUSD, currency)}`}
                      </span>
                    </button>

                    <div className="flex items-center justify-center gap-4 text-[0.62rem] text-stone-500 font-mono">
                      <span className="flex items-center gap-1">
                        <ShieldCheck size={12} className="text-[#C5A880]" />
                        256-BIT SSL
                      </span>
                      <span>&bull;</span>
                      <span className="flex items-center gap-1">
                        <Truck size={12} className="text-[#C5A880]" />
                        FULLY INSURED
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
