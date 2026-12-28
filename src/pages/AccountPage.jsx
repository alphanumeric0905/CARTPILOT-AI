import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Heart, Lock, MapPin, Shield, Trash2, User } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

export default function AccountPage() {
  const [searchParams] = useSearchParams();
  const { user, isAuthenticated, setUser, devVerificationToken, setDevVerificationToken, refreshUser } = useAuth();
  const { wishlistIds, addToast } = useStore();

  const [tab, setTab] = useState(searchParams.get('tab') || 'profile');
  const [profileForm, setProfileForm] = useState({ name: '', phone: '', personalizationEnabled: true, budgetRange: '30000-65000' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [verifyInput, setVerifyInput] = useState('');
  const [addrForm, setAddrForm] = useState({ label: 'Home', fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' });
  const [wishlistItems, setWishlistItems] = useState([]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        phone: user.phone || '',
        personalizationEnabled: user.preferences?.personalizationEnabled !== false,
        budgetRange: user.preferences?.budgetRange || '30000-65000',
      });
    }
  }, [user]);

  useEffect(() => {
    if (isAuthenticated && tab === 'wishlist') {
      api.get('/api/cart/wishlist').then((d) => setWishlistItems(d.items || [])).catch(() => {});
    }
  }, [isAuthenticated, tab, wishlistIds]);

  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={User}
          title="Sign in to access your account"
          description="Manage your profile, saved shipping addresses, wishlist, and privacy preferences."
          action={<Link to="/auth?next=/account" className="btn-primary">Sign In</Link>}
        />
      </div>
    );
  }

  const saveProfile = async (e) => {
    e.preventDefault();
    try {
      const res = await api.put('/api/auth/profile', {
        name: profileForm.name,
        phone: profileForm.phone,
        preferences: {
          personalizationEnabled: profileForm.personalizationEnabled,
          budgetRange: profileForm.budgetRange,
        },
      });
      setUser(res.user);
      addToast('Profile & preferences saved!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/api/auth/change-password', pwForm);
      setPwForm({ currentPassword: '', newPassword: '' });
      addToast(res.message, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const confirmEmail = async () => {
    try {
      const res = await api.post('/api/auth/verify-email/confirm', {
        token: verifyInput || devVerificationToken,
        email: user.email,
      });
      setUser(res.user);
      setDevVerificationToken(null);
      addToast(res.message, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const addAddress = async (e) => {
    e.preventDefault();
    try {
      await api.post('/api/auth/addresses', addrForm);
      setAddrForm({ label: 'Home', fullName: '', phone: '', line1: '', line2: '', city: '', state: '', pincode: '' });
      await refreshUser();
      addToast('Address saved!', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const deleteAddress = async (id) => {
    try {
      await api.del(`/api/auth/addresses/${id}`);
      await refreshUser();
      addToast('Address removed', 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const clearActivity = async () => {
    try {
      const res = await api.post('/api/auth/privacy/clear-activity', {});
      setUser(res.user);
      addToast(res.message, 'info');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-extrabold text-ink-900">Account &amp; Settings</h1>
      <p className="mt-1 text-sm text-ink-500">
        {user.email} · Role: <span className="font-semibold capitalize">{user.role}</span>
      </p>

      {/* Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-ink-200 pb-3">
        {[
          { id: 'profile', label: 'Profile & Privacy', icon: User },
          { id: 'addresses', label: 'Saved Addresses', icon: MapPin },
          { id: 'wishlist', label: `Wishlist (${wishlistIds.length})`, icon: Heart },
          { id: 'security', label: 'Password & Verification', icon: Lock },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === t.id ? 'bg-brand-600 text-white' : 'bg-white text-ink-600 hover:bg-ink-100'
            }`}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {tab === 'profile' && (
          <form onSubmit={saveProfile} className="card max-w-2xl space-y-4 p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="text-xs font-semibold text-ink-600">Full Name</label>
                <input
                  value={profileForm.name}
                  onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                  className="input-field mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-ink-600">Phone</label>
                <input
                  value={profileForm.phone}
                  onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                  className="input-field mt-1"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-ink-600">Preferred Budget Band</label>
              <select
                value={profileForm.budgetRange}
                onChange={(e) => setProfileForm({ ...profileForm, budgetRange: e.target.value })}
                className="input-field mt-1"
              >
                <option value="5000-25000">Under ₹25,000</option>
                <option value="30000-65000">₹30,000 – ₹65,000</option>
                <option value="65000-120000">₹65,000 – ₹1,20,000</option>
              </select>
            </div>
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 bg-ink-50 p-4 text-xs">
              <input
                type="checkbox"
                checked={profileForm.personalizationEnabled}
                onChange={(e) => setProfileForm({ ...profileForm, personalizationEnabled: e.target.checked })}
                className="mt-0.5 rounded border-ink-300 text-brand-600"
              />
              <div>
                <div className="font-bold text-ink-900">Personalized Recommendations</div>
                <p className="mt-0.5 text-ink-500">
                  Allow CartPilot AI to use your saved missions, orders, and views for explainable product recommendations.
                </p>
              </div>
            </label>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button type="submit" className="btn-primary text-xs">Save Changes</button>
              <button type="button" onClick={clearActivity} className="btn-secondary text-xs text-rose-600">
                <Shield className="h-3.5 w-3.5" /> Clear Browsing History
              </button>
            </div>
          </form>
        )}

        {tab === 'addresses' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              {(user.addresses || []).length === 0 ? (
                <div className="card p-6 text-sm text-ink-500">No saved addresses yet.</div>
              ) : (
                user.addresses.map((a) => (
                  <div key={a.id} className="card flex items-start justify-between p-4">
                    <div className="text-xs">
                      <span className="badge bg-brand-50 text-brand-700">{a.label}</span>
                      {a.isDefault && <span className="ml-1 badge bg-emerald-50 text-emerald-700">Default</span>}
                      <div className="mt-2 text-sm font-bold text-ink-900">{a.fullName}</div>
                      <div className="text-ink-600">
                        {a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} – {a.pincode}
                      </div>
                      <div className="mt-1 text-ink-500">{a.phone}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteAddress(a.id)}
                      className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={addAddress} className="card space-y-3 p-6">
              <h3 className="font-display text-base font-bold text-ink-900">Add New Address</h3>
              <div className="grid gap-2.5 sm:grid-cols-2">
                <input placeholder="Label (Home/Office)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="input-field text-xs" />
                <input required placeholder="Full Name *" value={addrForm.fullName} onChange={(e) => setAddrForm({ ...addrForm, fullName: e.target.value })} className="input-field text-xs" />
                <input required placeholder="Phone *" value={addrForm.phone} onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })} className="input-field text-xs sm:col-span-2" />
                <input required placeholder="Address Line 1 *" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="input-field text-xs sm:col-span-2" />
                <input required placeholder="City *" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="input-field text-xs" />
                <input required placeholder="State *" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="input-field text-xs" />
                <input required placeholder="Pincode *" value={addrForm.pincode} onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })} className="input-field text-xs" />
              </div>
              <button type="submit" className="btn-primary text-xs">Save Address</button>
            </form>
          </div>
        )}

        {tab === 'wishlist' && (
          wishlistItems.length === 0 ? (
            <EmptyState
              icon={Heart}
              title="Your wishlist is empty"
              description="Tap the heart icon on any product to save it here."
              action={<Link to="/products" className="btn-primary">Browse Catalogue</Link>}
            />
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {wishlistItems.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )
        )}

        {tab === 'security' && (
          <div className="grid gap-6 md:grid-cols-2">
            <div className="card p-6">
              <h3 className="font-display text-base font-bold text-ink-900">Email Verification</h3>
              {user.emailVerified ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" /> Your email address is verified!
                </div>
              ) : (
                <div className="mt-3 space-y-3 text-xs">
                  <p className="text-ink-600">
                    Enter your verification code below to confirm your email address.
                  </p>
                  {devVerificationToken && (
                    <div className="rounded-xl bg-amber-50 p-2.5 text-amber-900">
                      Verification code: <code className="font-bold">{devVerificationToken}</code>
                    </div>
                  )}
                  <input
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value)}
                    placeholder="Paste verification token"
                    className="input-field text-xs"
                  />
                  <button type="button" onClick={confirmEmail} className="btn-primary text-xs">
                    Verify Email
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={changePassword} className="card space-y-3 p-6">
              <h3 className="font-display text-base font-bold text-ink-900">Change Password</h3>
              <input
                type="password"
                required
                placeholder="Current password"
                value={pwForm.currentPassword}
                onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                className="input-field text-xs"
              />
              <input
                type="password"
                required
                minLength={6}
                placeholder="New password (min 6 characters)"
                value={pwForm.newPassword}
                onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                className="input-field text-xs"
              />
              <button type="submit" className="btn-dark text-xs">Update Password</button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
