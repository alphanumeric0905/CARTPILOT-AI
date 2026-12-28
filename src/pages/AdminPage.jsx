import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BarChart3,
  Box,
  Check,
  MessageSquare,
  Package,
  Plus,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { categoryLabel, formatDate, formatINR, ORDER_STATUS_META } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import { EmptyState, LoadingState } from '../components/EmptyState.jsx';

export default function AdminPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const { addToast } = useStore();

  const [tab, setTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [invLogs, setInvLogs] = useState([]);

  const [newProdOpen, setNewProdOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [prodForm, setProdForm] = useState({
    name: '',
    brand: 'AstraTech',
    category: 'accessories',
    price: '',
    mrp: '',
    stock: '10',
    shortTag: 'NEW',
    description: '',
    highlights: '',
  });

  const loadAll = async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [ov, pr, or, us, rv, lg] = await Promise.all([
        api.get('/api/admin/overview'),
        api.get('/api/admin/products'),
        api.get('/api/admin/orders'),
        api.get('/api/admin/users'),
        api.get('/api/admin/reviews'),
        api.get('/api/admin/inventory/logs'),
      ]);
      setOverview(ov);
      setProducts(pr.products || []);
      setOrders(or.orders || []);
      setUsers(us.users || []);
      setReviews(rv.reviews || []);
      setInvLogs(lg.logs || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  if (!isAuthenticated || !isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={ShieldCheck}
          title="Administrator access required"
          description="Please sign in with an authorized administrator account to access operations management."
          action={<Link to="/auth?next=/admin" className="btn-primary">Sign In as Admin</Link>}
        />
      </div>
    );
  }

  const createProduct = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/admin/products', {
        ...prodForm,
        price: Number(prodForm.price),
        mrp: Number(prodForm.mrp || prodForm.price),
        stock: Number(prodForm.stock),
      });
      setNewProdOpen(false);
      setProdForm({ name: '', brand: 'AstraTech', category: 'accessories', price: '', mrp: '', stock: '10', shortTag: 'NEW', description: '', highlights: '' });
      addToast('Product created!', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const adjustStock = async (p, delta) => {
    try {
      await api.put(`/api/admin/products/${p.id}`, {
        stock: Math.max(0, p.stock + delta),
        stockReason: delta > 0 ? 'Admin restock' : 'Admin adjustment',
      });
      addToast(`Updated stock for ${p.brand}`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleProductActive = async (p) => {
    try {
      await api.put(`/api/admin/products/${p.id}`, { active: !p.active });
      addToast(p.active ? 'Product deactivated' : 'Product reactivated', 'info');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const updateOrderStatus = async (orderId, payload) => {
    try {
      await api.put(`/api/admin/orders/${orderId}/status`, payload);
      addToast('Order updated', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const toggleUserStatus = async (u) => {
    try {
      await api.put(`/api/admin/users/${u.id}/status`, {
        status: u.status === 'active' ? 'suspended' : 'active',
      });
      addToast('Customer status updated', 'info');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const moderateReview = async (id, status) => {
    try {
      await api.put(`/api/admin/reviews/${id}`, { status });
      addToast(`Review ${status}`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteReview = async (id) => {
    try {
      await api.del(`/api/admin/reviews/${id}`);
      addToast('Review deleted', 'info');
      loadAll();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const maxCatRev = Math.max(1, ...(overview?.categoryRevenue || []).map((c) => c.revenue));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="badge bg-ink-900 text-cyan-300">
            <ShieldCheck className="h-3 w-3" /> Protected Admin Console
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-ink-950">
            CartPilot Operations Dashboard
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={async () => {
              setSyncing(true);
              try {
                const res = await api.post('/api/admin/sync-catalog', {});
                addToast(res.message, 'success');
                await loadAll();
              } catch (err) {
                addToast(err.message, 'error');
              } finally {
                setSyncing(false);
              }
            }}
            className="btn-secondary text-xs"
          >
            {syncing ? 'Syncing Real Products…' : 'Sync Real Market Catalogue'}
          </button>
          <button type="button" onClick={() => setNewProdOpen(true)} className="btn-primary text-xs">
            <Plus className="h-4 w-4" /> Add Product
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex flex-wrap gap-2 border-b border-ink-200 pb-3">
        {[
          { id: 'overview', label: 'Overview', icon: BarChart3 },
          { id: 'products', label: `Products (${products.length})`, icon: Box },
          { id: 'inventory', label: 'Inventory & Logs', icon: AlertTriangle },
          { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
          { id: 'customers', label: `Customers (${users.length})`, icon: Users },
          { id: 'reviews', label: `Reviews (${reviews.filter((r) => r.status === 'pending').length} pending)`, icon: MessageSquare },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'bg-ink-900 text-white' : 'bg-white text-ink-600 hover:bg-ink-100'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState message="Loading live analytics…" />
      ) : (
        <>
          {tab === 'overview' && overview && (
            <div className="space-y-6">
              {/* KPI cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  { label: 'Total Revenue', val: formatINR(overview.stats.totalRevenue), sub: `${overview.stats.totalOrders} total orders` },
                  { label: 'Active Products', val: overview.stats.totalProducts, sub: `${overview.stats.lowStockCount} low-stock alerts` },
                  { label: 'Registered Users', val: overview.stats.totalUsers, sub: `${overview.stats.savedMissions} saved missions` },
                  { label: 'Action Queue', val: overview.stats.pendingReviews + overview.stats.openRequests, sub: `${overview.stats.pendingReviews} reviews · ${overview.stats.openRequests} order reqs` },
                ].map((k) => (
                  <div key={k.label} className="card p-5">
                    <div className="text-xs font-semibold text-ink-500">{k.label}</div>
                    <div className="mt-1 font-display text-2xl font-extrabold text-ink-950 tabular-nums">
                      {k.val}
                    </div>
                    <div className="mt-1 text-[11px] text-ink-400">{k.sub}</div>
                  </div>
                ))}
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                {/* Category Revenue Bar Chart */}
                <div className="card p-6">
                  <h3 className="font-display text-base font-bold text-ink-900">Revenue by Category</h3>
                  <div className="mt-4 space-y-3">
                    {(overview.categoryRevenue || []).length === 0 ? (
                      <p className="text-xs text-ink-500">No sales recorded yet.</p>
                    ) : (
                      overview.categoryRevenue.map((c) => (
                        <div key={c.category}>
                          <div className="mb-1 flex justify-between text-xs">
                            <span className="font-semibold text-ink-700">{categoryLabel(c.category)}</span>
                            <span className="font-bold tabular-nums">{formatINR(c.revenue)}</span>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-ink-100">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-brand-600 to-cyan-500"
                              style={{ width: `${Math.max(6, (c.revenue / maxCatRev) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Low stock alert list */}
                <div className="card p-6">
                  <h3 className="flex items-center gap-1.5 font-display text-base font-bold text-ink-900">
                    <AlertTriangle className="h-4 w-4 text-amber-500" /> Low-Stock Products (≤8)
                  </h3>
                  <div className="mt-4 divide-y divide-ink-100 text-xs">
                    {overview.lowStockProducts.slice(0, 6).map((p) => (
                      <div key={p.id} className="flex items-center justify-between gap-2 py-2.5">
                        <span className="truncate font-semibold text-ink-800">{p.name}</span>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className={`badge ${p.stock <= 3 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>
                            {p.stock} left
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustStock(p, 5)}
                            className="rounded-md bg-ink-900 px-2 py-1 text-[10px] font-bold text-white hover:bg-brand-600"
                          >
                            +5
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'products' && (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-ink-200 bg-ink-50 text-ink-500">
                  <tr>
                    <th className="p-3.5">Product</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Price</th>
                    <th className="p-3.5">Stock</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {products.map((p) => (
                    <tr key={p.id} className={!p.active ? 'opacity-50' : ''}>
                      <td className="p-3.5">
                        <div className="flex items-center gap-3">
                          <img src={p.images?.[0]} alt="" className="h-10 w-14 rounded-lg object-cover" />
                          <div>
                            <div className="font-bold text-ink-900">{p.name}</div>
                            <div className="text-[11px] text-ink-400">{p.brand} · {p.id}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5">{categoryLabel(p.category)}</td>
                      <td className="p-3.5 font-bold tabular-nums">{formatINR(p.price)}</td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => adjustStock(p, -1)} className="rounded bg-ink-100 px-1.5 py-0.5 font-bold">−</button>
                          <span className="min-w-[24px] text-center font-bold">{p.stock}</span>
                          <button type="button" onClick={() => adjustStock(p, 5)} className="rounded bg-ink-100 px-1.5 py-0.5 font-bold">+5</button>
                        </div>
                      </td>
                      <td className="p-3.5">
                        <span className={`badge ${p.active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                          {p.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        <button type="button" onClick={() => toggleProductActive(p)} className="btn-secondary px-2.5 py-1 text-[11px]">
                          {p.active ? 'Deactivate' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'inventory' && (
            <div className="card p-6">
              <h3 className="font-display text-base font-bold text-ink-900">Recent Inventory Change Log</h3>
              <div className="mt-4 divide-y divide-ink-100 text-xs">
                {invLogs.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-bold text-ink-900">{l.productName}</span>
                      <span className="ml-2 text-ink-500">({l.reason})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`font-bold tabular-nums ${l.delta >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {l.delta >= 0 ? `+${l.delta}` : l.delta} → {l.newStock} in stock
                      </span>
                      <span className="text-[11px] text-ink-400">{formatDate(l.at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="space-y-4">
              {orders.map((o) => {
                const st = ORDER_STATUS_META[o.status] || ORDER_STATUS_META.confirmed;
                return (
                  <div key={o.id} className="card p-5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <span className="font-display text-sm font-extrabold text-ink-900">{o.orderNumber}</span>
                        <span className={`ml-2 badge border ${st.color}`}>{st.label}</span>
                        <div className="mt-1 text-ink-500">
                          {o.customerName} ({o.customerEmail}) · {o.items?.length || 0} item(s) ·{' '}
                          <strong className="text-ink-900">{formatINR(o.totals?.total)}</strong>
                        </div>
                      </div>
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o.id, { status: e.target.value })}
                        className="input-field w-auto py-1.5 text-xs font-semibold"
                      >
                        {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>{v.label}</option>
                        ))}
                      </select>
                    </div>
                    {o.cancellationRequest?.status === 'requested' && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 p-2.5 text-amber-900">
                        <span>Cancellation requested: “{o.cancellationRequest.reason}”</span>
                        <button onClick={() => updateOrderStatus(o.id, { handleRequest: { type: 'cancel', decision: 'approved' } })} className="btn-primary ml-auto px-2.5 py-1 text-[11px]">Approve</button>
                        <button onClick={() => updateOrderStatus(o.id, { handleRequest: { type: 'cancel', decision: 'rejected' } })} className="btn-secondary px-2.5 py-1 text-[11px]">Reject</button>
                      </div>
                    )}
                    {o.returnRequest?.status === 'requested' && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl bg-purple-50 p-2.5 text-purple-900">
                        <span>Return requested: “{o.returnRequest.reason}”</span>
                        <button onClick={() => updateOrderStatus(o.id, { handleRequest: { type: 'return', decision: 'approved' } })} className="btn-primary ml-auto px-2.5 py-1 text-[11px]">Approve</button>
                        <button onClick={() => updateOrderStatus(o.id, { handleRequest: { type: 'return', decision: 'rejected' } })} className="btn-secondary px-2.5 py-1 text-[11px]">Reject</button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'customers' && (
            <div className="card overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-ink-200 bg-ink-50 text-ink-500">
                  <tr>
                    <th className="p-3.5">User</th>
                    <th className="p-3.5">Role</th>
                    <th className="p-3.5">Orders</th>
                    <th className="p-3.5">Total Spend</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="p-3.5">
                        <div className="font-bold text-ink-900">{u.name}</div>
                        <div className="text-ink-500">{u.email}</div>
                      </td>
                      <td className="p-3.5 capitalize">{u.role}</td>
                      <td className="p-3.5 tabular-nums">{u.orderCount}</td>
                      <td className="p-3.5 font-bold tabular-nums">{formatINR(u.totalSpend)}</td>
                      <td className="p-3.5">
                        <span className={`badge ${u.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                          {u.status}
                        </span>
                      </td>
                      <td className="p-3.5 text-right">
                        {u.role !== 'admin' && (
                          <button type="button" onClick={() => toggleUserStatus(u)} className="btn-secondary px-2.5 py-1 text-[11px]">
                            {u.status === 'active' ? 'Suspend' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'reviews' && (
            <div className="space-y-3">
              {reviews.map((r) => (
                <div key={r.id} className="card flex flex-col justify-between gap-3 p-4 text-xs sm:flex-row sm:items-center">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`badge ${r.status === 'approved' ? 'bg-emerald-50 text-emerald-700' : r.status === 'pending' ? 'bg-amber-100 text-amber-800' : 'bg-rose-50 text-rose-700'}`}>
                        {r.status}
                      </span>
                      <span className="font-bold text-ink-900">{r.productName}</span>
                      <span className="font-semibold text-amber-700">{r.rating}★</span>
                    </div>
                    <div className="mt-1 font-semibold text-ink-800">{r.title}</div>
                    <p className="mt-0.5 text-ink-600">{r.comment}</p>
                    <div className="mt-1 text-[11px] text-ink-400">By {r.userName} · {formatDate(r.createdAt)}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {r.status !== 'approved' && (
                      <button onClick={() => moderateReview(r.id, 'approved')} className="btn-primary px-2.5 py-1.5 text-[11px]">
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                    )}
                    {r.status !== 'rejected' && (
                      <button onClick={() => moderateReview(r.id, 'rejected')} className="btn-secondary px-2.5 py-1.5 text-[11px]">
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    )}
                    <button onClick={() => deleteReview(r.id)} className="btn-secondary px-2 py-1.5 text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Create Product Modal */}
      {newProdOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/50 p-4 backdrop-blur-sm">
          <form onSubmit={createProduct} className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-3xl bg-white p-6 shadow-elevated">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-ink-900">Create Product</h3>
              <button type="button" onClick={() => setNewProdOpen(false)} className="rounded-lg p-1 hover:bg-ink-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <input required placeholder="Product Name *" value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className="input-field text-xs" />
            <div className="grid grid-cols-2 gap-2.5">
              <input required placeholder="Brand *" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} className="input-field text-xs" />
              <select value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value })} className="input-field text-xs">
                {['laptops', 'monitors', 'keyboards', 'mice', 'webcams', 'chairs', 'docks', 'audio', 'accessories'].map((c) => (
                  <option key={c} value={c}>{categoryLabel(c)}</option>
                ))}
              </select>
              <input required type="number" placeholder="Selling Price (₹) *" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} className="input-field text-xs" />
              <input type="number" placeholder="MRP (₹)" value={prodForm.mrp} onChange={(e) => setProdForm({ ...prodForm, mrp: e.target.value })} className="input-field text-xs" />
              <input required type="number" placeholder="Stock *" value={prodForm.stock} onChange={(e) => setProdForm({ ...prodForm, stock: e.target.value })} className="input-field text-xs" />
              <input placeholder="Short Badge Tag" value={prodForm.shortTag} onChange={(e) => setProdForm({ ...prodForm, shortTag: e.target.value })} className="input-field text-xs" />
            </div>
            <textarea rows={2} placeholder="Product description" value={prodForm.description} onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })} className="input-field text-xs" />
            <input placeholder="Highlights (comma-separated)" value={prodForm.highlights} onChange={(e) => setProdForm({ ...prodForm, highlights: e.target.value })} className="input-field text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setNewProdOpen(false)} className="btn-secondary text-xs">Cancel</button>
              <button type="submit" className="btn-primary text-xs">Create Product</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
