import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Package, RotateCcw, XCircle } from 'lucide-react';
import { api } from '../lib/api.js';
import { formatDateTime, formatINR, ORDER_STATUS_META } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { EmptyState, LoadingState } from '../components/EmptyState.jsx';

export default function OrdersPage() {
  const { isAuthenticated } = useAuth();
  const { addToast } = useStore();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await api.get('/api/orders');
      setOrders(data.orders || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [isAuthenticated]);

  const requestCancel = async (orderId) => {
    try {
      const res = await api.post(`/api/orders/${orderId}/cancel`, { reason: 'Requested from Orders page' });
      addToast(res.message, 'info');
      loadOrders();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const requestReturn = async (orderId) => {
    try {
      const res = await api.post(`/api/orders/${orderId}/return`, { reason: 'Requested return from Orders page' });
      addToast(res.message, 'info');
      loadOrders();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={Package}
          title="Sign in to track your orders"
          description="View order history, live tracking timelines, cancellations, and return requests."
          action={<Link to="/auth?next=/orders" className="btn-primary">Sign In</Link>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold text-ink-900">My Orders &amp; Tracking</h1>
      <p className="mt-1 text-sm text-ink-500">Live status timelines and post-purchase actions.</p>

      {loading ? (
        <LoadingState message="Loading your orders…" />
      ) : orders.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={Package}
            title="No orders yet"
            description="Complete a checkout from the catalogue or AI Mission Mode to see live tracking here."
            action={<Link to="/mission" className="btn-primary">Launch Mission Mode</Link>}
          />
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => {
            const st = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.confirmed;
            return (
              <div key={order.id} className="card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-display text-base font-extrabold text-ink-900">
                        {order.orderNumber}
                      </span>
                      <span className={`badge border ${st.color}`}>{st.label}</span>
                    </div>
                    <div className="mt-1 text-xs text-ink-500">
                      Placed {formatDateTime(order.createdAt)} · {order.payment?.provider} ({order.payment?.referenceId})
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-display text-xl font-extrabold text-ink-950 tabular-nums">
                      {formatINR(order.totals?.total)}
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold">Paid &amp; Verified</div>
                  </div>
                </div>

                {/* Items */}
                <div className="mt-4 divide-y divide-ink-100">
                  {(order.items || []).map((it) => (
                    <div key={it.productId} className="flex items-center gap-3 py-2.5 text-xs">
                      <img src={it.image} alt={it.name} className="h-12 w-16 rounded-lg object-cover" />
                      <div className="min-w-0 flex-1">
                        <Link to={`/products/${it.productId}`} className="font-semibold text-ink-900 hover:text-brand-600">
                          {it.name}
                        </Link>
                        <div className="text-ink-500">Qty: {it.quantity} × {formatINR(it.price)}</div>
                      </div>
                      <span className="font-bold tabular-nums">{formatINR(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>

                {/* Tracking timeline */}
                <div className="mt-4 rounded-2xl bg-ink-50 p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-ink-500">
                    Tracking Timeline
                  </div>
                  <div className="mt-2.5 space-y-2">
                    {(order.timeline || []).map((t, i) => (
                      <div key={i} className="flex items-center gap-2.5 text-xs">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span className="font-semibold text-ink-900">{t.label}</span>
                        <span className="ml-auto text-[11px] text-ink-400">{formatDateTime(t.at)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-4 flex flex-wrap items-center gap-3 text-xs">
                  {order.cancellationRequest && (
                    <span className="badge bg-amber-100 text-amber-800">
                      Cancellation: {order.cancellationRequest.status}
                    </span>
                  )}
                  {order.returnRequest && (
                    <span className="badge bg-purple-100 text-purple-800">
                      Return: {order.returnRequest.status}
                    </span>
                  )}
                  {!['delivered', 'cancelled'].includes(order.status) && !order.cancellationRequest && (
                    <button type="button" onClick={() => requestCancel(order.id)} className="btn-secondary px-3 py-1.5 text-xs text-rose-600">
                      <XCircle className="h-3.5 w-3.5" /> Request Cancellation
                    </button>
                  )}
                  {order.status === 'delivered' && !order.returnRequest && (
                    <button type="button" onClick={() => requestReturn(order.id)} className="btn-secondary px-3 py-1.5 text-xs">
                      <RotateCcw className="h-3.5 w-3.5" /> Request Return
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
