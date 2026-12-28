import express from 'express';
import bcrypt from 'bcryptjs';
import { getDb, saveDb } from '../db.js';
import { makeId, makeToken, nowIso } from '../utils/ids.js';
import { requireAuth, sanitizeUser, signToken } from '../utils/auth.js';

const router = express.Router();

// Register new customer
router.post('/register', (req, res) => {
  const { name, email, password, phone } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ error: 'Please enter your full name.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!password || String(password).length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
  }

  const db = getDb();
  if (db.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const verificationToken = makeToken(12);
  const user = {
    id: makeId('usr'),
    name: cleanName,
    email: cleanEmail,
    passwordHash: bcrypt.hashSync(String(password), 10),
    role: 'customer',
    status: 'active',
    emailVerified: false,
    verificationToken,
    phone: String(phone || '').trim(),
    addresses: [],
    preferences: {
      budgetRange: '30000-65000',
      preferredBrands: [],
      interestedCategories: [],
      personalizationEnabled: true,
    },
    activity: {
      viewedProductIds: [],
      comparedProductIds: [],
      recentSearches: [],
    },
    createdAt: nowIso(),
  };

  db.users.push(user);
  saveDb();

  const token = signToken(user);
  res.status(201).json({
    token,
    user: sanitizeUser(user),
    // Returned in dev/demo mode so email verification works locally without SMTP
    devVerificationToken: verificationToken,
    message: 'Account created! Please verify your email address from your Account page.',
  });
});

// Login
router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);

  if (!user || !bcrypt.compareSync(String(password || ''), user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'This account is suspended. Please contact support.' });
  }

  const token = signToken(user);
  res.json({ token, user: sanitizeUser(user) });
});

// Current profile
router.get('/me', requireAuth, (req, res) => {
  res.json({
    user: sanitizeUser(req.user),
    devVerificationToken: !req.user.emailVerified ? req.user.verificationToken || null : null,
  });
});

// Update profile
router.put('/profile', requireAuth, (req, res) => {
  const { name, phone, preferences } = req.body || {};
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });

  if (typeof name === 'string' && name.trim().length >= 2) user.name = name.trim();
  if (typeof phone === 'string') user.phone = phone.trim();
  if (preferences && typeof preferences === 'object') {
    user.preferences = {
      ...user.preferences,
      ...(typeof preferences.budgetRange === 'string' ? { budgetRange: preferences.budgetRange } : {}),
      ...(Array.isArray(preferences.preferredBrands)
        ? { preferredBrands: preferences.preferredBrands.slice(0, 10) }
        : {}),
      ...(Array.isArray(preferences.interestedCategories)
        ? { interestedCategories: preferences.interestedCategories.slice(0, 10) }
        : {}),
      ...(typeof preferences.personalizationEnabled === 'boolean'
        ? { personalizationEnabled: preferences.personalizationEnabled }
        : {}),
    };
  }
  saveDb();
  res.json({ user: sanitizeUser(user), message: 'Profile updated successfully.' });
});

// Clear personalization browsing history
router.post('/privacy/clear-activity', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  user.activity = { viewedProductIds: [], comparedProductIds: [], recentSearches: [] };
  saveDb();
  res.json({ user: sanitizeUser(user), message: 'Browsing & comparison history cleared.' });
});

// Request email verification token
router.post('/verify-email/request', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  if (user.emailVerified) {
    return res.json({ message: 'Your email is already verified.', emailVerified: true });
  }
  user.verificationToken = makeToken(12);
  saveDb();
  res.json({
    message: 'Verification code generated.',
    devVerificationToken: user.verificationToken,
  });
});

// Confirm email verification
router.post('/verify-email/confirm', (req, res) => {
  const { token, email } = req.body || {};
  const db = getDb();
  const user = db.users.find(
    (u) =>
      u.verificationToken &&
      u.verificationToken === String(token || '').trim() &&
      (!email || u.email.toLowerCase() === String(email).toLowerCase())
  );
  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired verification token.' });
  }
  user.emailVerified = true;
  user.verificationToken = null;
  saveDb();
  res.json({ message: 'Email verified successfully!', user: sanitizeUser(user) });
});

// Forgot password (returns dev token for local demo without SMTP)
router.post('/forgot-password', (req, res) => {
  const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user) {
    // Generic response to avoid account enumeration
    return res.json({
      message: 'If an account matches that email, a password recovery token has been issued.',
    });
  }
  const resetToken = makeToken(10);
  user.resetToken = resetToken;
  user.resetTokenExpiresAt = new Date(Date.now() + 30 * 60000).toISOString();
  saveDb();
  res.json({
    message: 'Password reset token generated (valid for 30 minutes).',
    devResetToken: resetToken,
  });
});

// Reset password using token
router.post('/reset-password', (req, res) => {
  const { email, token, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const db = getDb();
  const user = db.users.find(
    (u) =>
      u.email.toLowerCase() === String(email || '').trim().toLowerCase() &&
      u.resetToken &&
      u.resetToken === String(token || '').trim()
  );
  if (!user) {
    return res.status(400).json({ error: 'Invalid email or recovery token.' });
  }
  if (user.resetTokenExpiresAt && new Date(user.resetTokenExpiresAt).getTime() < Date.now()) {
    return res.status(400).json({ error: 'Recovery token has expired. Please request a new one.' });
  }
  user.passwordHash = bcrypt.hashSync(String(newPassword), 10);
  user.resetToken = null;
  user.resetTokenExpiresAt = null;
  saveDb();
  res.json({ message: 'Password reset successfully. You can now sign in.' });
});

// Change password while signed in
router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user || !bcrypt.compareSync(String(currentPassword || ''), user.passwordHash)) {
    return res.status(400).json({ error: 'Current password is incorrect.' });
  }
  user.passwordHash = bcrypt.hashSync(String(newPassword), 10);
  saveDb();
  res.json({ message: 'Password updated successfully.' });
});

// Shipping addresses CRUD
router.post('/addresses', requireAuth, (req, res) => {
  const { label, fullName, phone, line1, line2, city, state, pincode, isDefault } = req.body || {};
  if (!fullName || !phone || !line1 || !city || !state || !pincode) {
    return res.status(400).json({ error: 'Please complete all required address fields.' });
  }
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  user.addresses = user.addresses || [];

  const addr = {
    id: makeId('addr'),
    label: String(label || 'Home').trim(),
    fullName: String(fullName).trim(),
    phone: String(phone).trim(),
    line1: String(line1).trim(),
    line2: String(line2 || '').trim(),
    city: String(city).trim(),
    state: String(state).trim(),
    pincode: String(pincode).trim(),
    isDefault: Boolean(isDefault || user.addresses.length === 0),
  };
  if (addr.isDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = false;
    });
  }
  user.addresses.push(addr);
  saveDb();
  res.status(201).json({ address: addr, addresses: user.addresses });
});

router.put('/addresses/:id', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  const addr = user?.addresses?.find((a) => a.id === req.params.id);
  if (!addr) return res.status(404).json({ error: 'Address not found.' });

  const fields = ['label', 'fullName', 'phone', 'line1', 'line2', 'city', 'state', 'pincode'];
  for (const f of fields) {
    if (typeof req.body?.[f] === 'string') addr[f] = req.body[f].trim();
  }
  if (req.body?.isDefault) {
    user.addresses.forEach((a) => {
      a.isDefault = a.id === addr.id;
    });
  }
  saveDb();
  res.json({ address: addr, addresses: user.addresses });
});

router.delete('/addresses/:id', requireAuth, (req, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  user.addresses = (user.addresses || []).filter((a) => a.id !== req.params.id);
  if (user.addresses.length > 0 && !user.addresses.some((a) => a.isDefault)) {
    user.addresses[0].isDefault = true;
  }
  saveDb();
  res.json({ addresses: user.addresses });
});

export default router;
