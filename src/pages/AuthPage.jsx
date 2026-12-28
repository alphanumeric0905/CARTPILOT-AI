import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Compass, KeyRound, ShieldCheck, UserPlus } from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useStore } from '../context/StoreContext.jsx';

export default function AuthPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const nextUrl = searchParams.get('next') || '/';
  const { login, register } = useAuth();
  const { addToast } = useStore();

  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    resetToken: '',
    newPassword: '',
  });
  const [devResetToken, setDevResetToken] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(form.email, form.password);
        addToast('Welcome back to CartPilot AI!', 'success');
        navigate(nextUrl);
      } else if (mode === 'register') {
        const res = await register({
          name: form.name,
          email: form.email,
          phone: form.phone,
          password: form.password,
        });
        addToast(res.message || 'Account created!', 'success');
        navigate('/account');
      } else if (mode === 'forgot') {
        if (!devResetToken && !form.resetToken) {
          const res = await api.post('/api/auth/forgot-password', { email: form.email });
          setDevResetToken(res.devResetToken || '');
          addToast(res.message, 'info');
        } else {
          const res = await api.post('/api/auth/reset-password', {
            email: form.email,
            token: form.resetToken || devResetToken,
            newPassword: form.newPassword,
          });
          addToast(res.message, 'success');
          setDevResetToken('');
          setMode('login');
        }
      }
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const quickLogin = async (email, password, target = nextUrl) => {
    setBusy(true);
    try {
      await login(email, password);
      addToast(`Signed in as ${email}`, 'success');
      navigate(target);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-5xl items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
      <div className="grid w-full overflow-hidden rounded-3xl border border-ink-200 bg-white shadow-soft md:grid-cols-2">
        {/* Left brand panel */}
        <div className="flex flex-col justify-between bg-ink-950 p-8 text-white sm:p-10">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-cyan-400">
                <Compass className="h-5 w-5" />
              </div>
              <span className="font-display text-xl font-extrabold">
                CartPilot <span className="text-cyan-400">AI</span>
              </span>
            </div>
            <h2 className="mt-8 font-display text-2xl font-extrabold leading-tight">
              Your Goal. Your Budget. Your Perfect Basket.
            </h2>
            <p className="mt-3 text-sm text-ink-400">
              Sign in to save shopping missions, track orders, manage shipping addresses, submit verified reviews, and unlock personalized recommendations.
            </p>
          </div>

          <div className="mt-8 space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-400">
              Quick Access Accounts
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('demo@cartpilot.ai', 'Demo@123')}
              className="flex w-full items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-left text-xs transition hover:bg-white/20"
            >
              <span>
                <strong className="block text-white">Customer Account</strong>
                <span className="text-ink-300">demo@cartpilot.ai / Demo@123</span>
              </span>
              <span className="badge bg-emerald-500/20 text-emerald-300">Use</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => quickLogin('admin@cartpilot.ai', 'Admin@123', '/admin')}
              className="flex w-full items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-left text-xs transition hover:bg-white/20"
            >
              <span>
                <strong className="flex items-center gap-1 text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-cyan-400" /> Admin Console
                </strong>
                <span className="text-ink-300">admin@cartpilot.ai / Admin@123</span>
              </span>
              <span className="badge bg-brand-500/30 text-brand-200">Use</span>
            </button>
          </div>
        </div>

        {/* Right form panel */}
        <div className="p-8 sm:p-10">
          <div className="flex gap-2 rounded-xl bg-ink-100 p-1 text-xs font-semibold">
            {[
              { id: 'login', label: 'Sign In' },
              { id: 'register', label: 'Create Account' },
              { id: 'forgot', label: 'Recover' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={`flex-1 rounded-lg py-2 transition ${
                  mode === tab.id ? 'bg-white text-ink-900 shadow-sm' : 'text-ink-500 hover:text-ink-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <h1 className="font-display text-2xl font-extrabold text-ink-900">
              {mode === 'login'
                ? 'Welcome back'
                : mode === 'register'
                ? 'Create your account'
                : 'Reset password'}
            </h1>

            {mode === 'register' && (
              <>
                <div>
                  <label className="text-xs font-semibold text-ink-600">Full Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Rohan Sharma"
                    className="input-field mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-ink-600">Phone (optional)</label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="input-field mt-1"
                  />
                </div>
              </>
            )}

            <div>
              <label className="text-xs font-semibold text-ink-600">Email Address</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="input-field mt-1"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <label className="text-xs font-semibold text-ink-600">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 6 characters"
                  className="input-field mt-1"
                />
              </div>
            )}

            {mode === 'forgot' && devResetToken && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs">
                <div className="font-semibold text-amber-900">
                  Recovery Code: <code className="rounded bg-white px-1.5 py-0.5">{devResetToken}</code>
                </div>
                <input
                  value={form.resetToken || devResetToken}
                  onChange={(e) => setForm({ ...form, resetToken: e.target.value })}
                  placeholder="Recovery token"
                  className="input-field bg-white text-xs"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  placeholder="New password (min 6 chars)"
                  className="input-field bg-white text-xs"
                />
              </div>
            )}

            <button type="submit" disabled={busy} className="btn-primary w-full py-3">
              {mode === 'register' && <UserPlus className="h-4 w-4" />}
              {mode === 'forgot' && <KeyRound className="h-4 w-4" />}
              {busy
                ? 'Please wait…'
                : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                ? 'Create Account'
                : devResetToken
                ? 'Reset Password'
                : 'Generate Recovery Token'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
