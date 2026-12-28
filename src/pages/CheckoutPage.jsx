import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, CreditCard, Lock, MapPin, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatINR } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { user, isAuthenticated, refreshUser } = useAuth();
  const { cart, couponCode, capabilities, refreshCart, addToast } = useStore();

  const [selectedAddrId, setSelectedAddrId] = useState('');
  const [showNewAddr, setShowNewAddr] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: 'Home',
    fullName: '',
    phone: '',
    line1: '',
    line2: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [paymentMode, setPaymentMode] = useState('demo');
  const [consentChecked, setConsentChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [placedOrder, setPlacedOrder] = useState(null);

  useEffect(() => {
    if (user?.addresses?.length) {
      const def = user.addresses.find((a) => a.isDefault) || user.addresses[0];
      setSelectedAddrId(def.id);
    } else {
      setShowNewAddr(true);
    }
    if (capabilities.razorpayEnabled) {
      setPaymentMode('razorpay');
    }
  }, [user, capabilities.razorpayEnabled]);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card p-10">
          <Lock className="mx-auto h-10 w-10 text-brand-600" />
          <h2 className="mt-4 font-display text-2xl font-bold text-ink-900">Sign in to Checkout</h2>
          <p className="mt-2 text-sm text-ink-500">
            Orders, saved shipping addresses, and backend payment verification require an account.
          </p>
          <Link to="/auth?next=/checkout" className="btn-primary mt-6">
            Sign In or Create Account
          </Link>
        </div>
      </div>
    );
  }

  if (placedOrder) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="card p-8 text-center sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 font-display text-3xl font-extrabold text-ink-900">Order Confirmed!</h1>
          <p className="mt-2 text-sm text-ink-600">
            Order <span className="font-bold text-ink-900">{placedOrder.orderNumber}</span> has been
            securely verified on the backend.
          </p>
          <div className="mt-6 rounded-2xl border border-ink-200 bg-ink-50 p-4 text-left text-xs">
            <div className="flex justify-between py-1">
              <span className="text-ink-500">Payment Provider</span>
              <span className="font-semibold text-ink-900">{placedOrder.payment?.provider}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-ink-500">Reference ID</span>
              <span className="font-mono font-semibold text-ink-900">{placedOrder.payment?.referenceId}</span>
            </div>
            <div className="flex justify-between border-t border-ink-200 pt-2 mt-1">
              <span className="font-bold text-ink-900">Total Paid</span>
              <span className="font-display text-base font-extrabold text-ink-950 tabular-nums">
                {formatINR(placedOrder.totals?.total)}
              </span>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link to="/orders" className="btn-primary">Track Order</Link>
            <Link to="/products" className="btn-secondary">Continue Shopping</Link>
          </div>
        </div>
      </div>
    );
  }

  const items = cart.items || [];
  const totals = cart.totals || {};

  const resolveAddress = async () => {
    if (!showNewAddr && selectedAddrId) {
      const found = (user.addresses || []).find((a) => a.id === selectedAddrId);
      if (found) return found;
    }
    if (!newAddr.fullName || !newAddr.phone || !newAddr.line1 || !newAddr.city || !newAddr.state || !newAddr.pincode) {
      throw new Error('Please fill out all required shipping address fields.');
    }
    const saved = await api.post('/api/auth/addresses', { ...newAddr, isDefault: true });
    await refreshUser();
    return saved.address;
  };

  const loadRazorpayScript = () =>
    new Promise((resolve) => {
      if (window.Razorpay) return resolve(true);
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.body.appendChild(s);
    });

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!items.length) return addToast('Your cart is empty.', 'warning');
    if (!consentChecked) return addToast('Please confirm explicit purchase approval first.', 'warning');

    setSubmitting(true);
    try {
      const address = await resolveAddress();

      if (paymentMode === 'razorpay' && capabilities.razorpayEnabled) {
        const scriptOk = await loadRazorpayScript();
        if (!scriptOk) throw new Error('Unable to load Razorpay Checkout SDK.');
        const rzpOrder = await api.post('/api/orders/razorpay/create', { couponCode });
        await new Promise((resolve, reject) => {
          const rzp = new window.Razorpay({
            key: rzpOrder.keyId,
            amount: rzpOrder.amount,
            currency: rzpOrder.currency,
            name: 'CartPilot AI',
            description: 'Verified Smart E-Commerce Order',
            order_id: rzpOrder.razorpayOrderId,
            prefill: { name: user.name, email: user.email, contact: address.phone },
            theme: { color: '#4F46E5' },
            handler: async (response) => {
              try {
                const verified = await api.post('/api/orders/razorpay/verify', {
                  ...response,
                  address,
                  couponCode,
                });
                setPlacedOrder(verified.order);
                await refreshCart('');
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => reject(new Error('Payment window closed before completion.')),
            },
          });
          rzp.open();
        });
      } else {
        const res = await api.post('/api/orders/demo-checkout', {
          address,
          couponCode,
          simulatedMethod: 'UPI / Card',
          confirmedByUser: true,
        });
        setPlacedOrder(res.order);
        await refreshCart('');
        addToast('Order placed & verified!', 'success');
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold text-ink-900">Secure Checkout</h1>
      <p className="mt-1 text-sm text-ink-500">
        Encrypted checkout with live stock validation and instant order confirmation.
      </p>

      <form onSubmit={handleCheckout} className="mt-6 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          {/* Shipping Address */}
          <div className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink-900">
                <MapPin className="h-5 w-5 text-brand-600" /> Shipping Address
              </h2>
              {user?.addresses?.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowNewAddr((s) => !s)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline"
                >
                  <Plus className="h-3.5 w-3.5" /> {showNewAddr ? 'Use Saved' : 'Add New'}
                </button>
              )}
            </div>

            {!showNewAddr && user?.addresses?.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {user.addresses.map((a) => (
                  <label
                    key={a.id}
                    className={`cursor-pointer rounded-2xl border p-4 transition ${
                      selectedAddrId === a.id
                        ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-500/20'
                        : 'border-ink-200 hover:border-ink-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="addr"
                        checked={selectedAddrId === a.id}
                        onChange={() => setSelectedAddrId(a.id)}
                        className="text-brand-600"
                      />
                      <span className="text-xs font-bold uppercase text-brand-700">{a.label}</span>
                    </div>
                    <div className="mt-2 text-sm font-semibold text-ink-900">{a.fullName}</div>
                    <div className="text-xs text-ink-600">
                      {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} – {a.pincode}
                    </div>
                    <div className="mt-1 text-xs text-ink-500">{a.phone}</div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  placeholder="Full Name *"
                  value={newAddr.fullName}
                  onChange={(e) => setNewAddr({ ...newAddr, fullName: e.target.value })}
                  className="input-field text-xs"
                  required
                />
                <input
                  placeholder="Phone Number *"
                  value={newAddr.phone}
                  onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                  className="input-field text-xs"
                  required
                />
                <input
                  placeholder="Address Line 1 *"
                  value={newAddr.line1}
                  onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                  className="input-field text-xs sm:col-span-2"
                  required
                />
                <input
                  placeholder="Landmark / Apartment (optional)"
                  value={newAddr.line2}
                  onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })}
                  className="input-field text-xs sm:col-span-2"
                />
                <input
                  placeholder="City *"
                  value={newAddr.city}
                  onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                  className="input-field text-xs"
                  required
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    placeholder="State *"
                    value={newAddr.state}
                    onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                    className="input-field text-xs"
                    required
                  />
                  <input
                    placeholder="Pincode *"
                    value={newAddr.pincode}
                    onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                    className="input-field text-xs"
                    required
                  />
                </div>
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="card p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-ink-900">
              <CreditCard className="h-5 w-5 text-brand-600" /> Payment Method
            </h2>
            <div className="mt-4 space-y-3">
              {capabilities.razorpayEnabled && (
                <label
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${
                    paymentMode === 'razorpay' ? 'border-brand-500 bg-brand-50/40' : 'border-ink-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="pay"
                    checked={paymentMode === 'razorpay'}
                    onChange={() => setPaymentMode('razorpay')}
                    className="mt-1 text-brand-600"
                  />
                  <div>
                    <div className="text-sm font-bold text-ink-900">
                      Razorpay (UPI / Cards / NetBanking)
                    </div>
                    <p className="mt-0.5 text-xs text-ink-500">
                      Encrypted payment checkout with instant server verification.
                    </p>
                  </div>
                </label>
              )}

              <label
                className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 ${
                  paymentMode === 'demo' ? 'border-brand-500 bg-brand-50/40' : 'border-ink-200'
                }`}
              >
                <input
                  type="radio"
                  name="pay"
                  checked={paymentMode === 'demo'}
                  onChange={() => setPaymentMode('demo')}
                  className="mt-1 text-brand-600"
                />
                <div>
                  <div className="text-sm font-bold text-ink-900">
                    CartPilot Express Pay (UPI / Card / NetBanking)
                    <span className="ml-2 badge bg-emerald-100 text-emerald-800">Active</span>
                  </div>
                  <p className="mt-0.5 text-xs text-ink-500">
                    Instant verified checkout with live price and inventory confirmation.
                  </p>
                </div>
              </label>
            </div>

            <label className="mt-5 flex cursor-pointer items-start gap-2.5 rounded-xl border border-ink-200 bg-ink-50 p-3.5 text-xs text-ink-700">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 rounded border-ink-300 text-brand-600"
              />
              <span>
                I explicitly approve purchasing the {items.length} item(s) listed in the order summary for{' '}
                <strong className="text-ink-950">{formatINR(totals.total)}</strong>.
              </span>
            </label>
          </div>
        </div>

        {/* Summary */}
        <aside>
          <div className="card sticky top-28 p-6">
            <h2 className="font-display text-lg font-bold text-ink-900">Summary ({items.length})</h2>
            <div className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
              {items.map((it) => (
                <div key={it.productId} className="flex items-center gap-3 text-xs">
                  <img src={it.image} alt={it.name} className="h-12 w-14 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-1 font-semibold text-ink-900">{it.name}</div>
                    <div className="text-ink-500">Qty: {it.quantity}</div>
                  </div>
                  <div className="font-bold text-ink-900 tabular-nums">{formatINR(it.lineTotal)}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <div className="flex justify-between text-ink-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatINR(totals.subtotal)}</span>
              </div>
              {totals.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon Discount</span>
                  <span className="tabular-nums">−{formatINR(totals.couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between text-ink-600">
                <span>Shipping</span>
                <span className="font-semibold text-emerald-700">
                  {totals.shippingFee === 0 ? 'FREE' : formatINR(totals.shippingFee)}
                </span>
              </div>
              <div className="flex justify-between border-t border-ink-200 pt-3 font-display text-lg font-extrabold text-ink-950">
                <span>Payable</span>
                <span className="tabular-nums">{formatINR(totals.total)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !items.length || !consentChecked}
              className="btn-primary mt-5 w-full py-3"
            >
              <ShieldCheck className="h-4 w-4" />
              {submitting ? 'Verifying & Placing Order…' : `Confirm & Pay ${formatINR(totals.total)}`}
            </button>
          </div>
        </aside>
      </form>
    </div>
  );
}
