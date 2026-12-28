import crypto from 'crypto';

export function makeId(prefix = 'id') {
  const rand = crypto.randomBytes(6).toString('hex');
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function makeToken(bytes = 18) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function safeNumber(val, fallback = 0) {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function formatINR(amount) {
  const n = Math.round(safeNumber(amount, 0));
  return `₹${n.toLocaleString('en-IN')}`;
}

export function nowIso() {
  return new Date().toISOString();
}

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
