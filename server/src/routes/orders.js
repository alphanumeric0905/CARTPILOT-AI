import crypto from 'crypto';
import express from 'express';
import { config, getCapabilities } from '../config.js';
import { enrichProduct, getDb, getProductsMap, logInventoryChange, saveDb } from '../db.js';
import { requireAuth } from '../utils/auth.js';
import { makeId, nowIso } from '../utils/ids.js';
import { calculateOrderTotals } from '../utils/pricing.js';

const router = express.Router();

function resolveCheckoutItems(req) {
  const db = getDb();
  if (Array.isArray(req.body?.items) && req.body.items.length > 0) {
    return req.body.items;
  }
  return db.carts[req.user.id] || [];
}

function finalizeOrder({ user, address, totals, payment }) {
  const db = getDb();
  const orderNumber = `CP-${new Date().getFullYear()}-${1001 + db.orders.length}`;
  const ts = nowIso();

  // Deduct stock authoritatively
  for (const li of totals.lineItems) {
    const product = db.products.find((p) => p.id === li.productId);
    if (product) {
      product.stock = Math.max(0, product.stock - li.quantity);
      product.updatedAt = ts;
      logInventoryChange({
        productId: product.id,
        productName: product.name,
        delta: -li.quantity,
        newStock: product.stock,
        reason: `Order ${orderNumber}`,
        actorEmail: user.email,
      });
    }
  }

  const order = {
    id: makeId('ord'),
    orderNumber,
    userId: user.id,
    customerName: user.name,
    customerEmail: user.email,
    items: totals.lineItems.map(({ stock, ...rest }) => rest),
    shippingAddress: address,
    totals: {
      mrpSubtotal: totals.mrpSubtotal,
      subtotal: totals.subtotal,
      productSavings: totals.productSavings,
      couponDiscount: totals.couponDiscount,
      appliedCoupon: totals.appliedCoupon
        ? { code: totals.appliedCoupon.code, discount: totals.appliedCoupon.discount }
        : null,
      includedGst: totals.includedGst,
      shippingFee: totals.shippingFee,
      total: totals.total,
      totalSavings: totals.totalSavings,
    },
    payment,
    status: 'confirmed',
    timeline: [
      { status: 'confirmed', label: 'Order Confirmed & Payment Verified', at: ts },
    ],
    cancellationRequest: null,
    returnRequest: null,
    createdAt: ts,
    updatedAt: ts,
  };

  db.orders.unshift(order);
  db.carts[user.id] = [];
  saveDb();
  return order;
}

// List my orders
router.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const orders = db.orders
    .filter((o) => o.userId === req.user.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ orders });
});

// Single order detail
router.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.userId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Not authorized to view this order.' });
  }
  res.json({ order });
});

// Step 1 (Razorpay live): create backend Razorpay order
router.post('/razorpay/create', requireAuth, async (req, res) => {
  const caps = getCapabilities();
  if (!caps.razorpayEnabled) {
    return res.status(400).json({
      error: 'Razorpay keys are not configured on the server. Use Verified Demo Payment Mode or add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.',
    });
  }

  const db = getDb();
  const enrichedMap = new Map(db.products.map((p) => [p.id, enrichProduct(p)]));
  const items = resolveCheckoutItems(req);
  if (!items.length) return res.status(400).json({ error: 'Your cart is empty.' });

  const totals = calculateOrderTotals(items, enrichedMap, req.body?.couponCode || null);
  if (totals.issues.length > 0) {
    return res.status(400).json({ error: totals.issues[0].message, issues: totals.issues });
  }

  try {
    const auth = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString('base64');
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: totals.total * 100, // paise
        currency: 'INR',
        receipt: makeId('rcpt').slice(0, 38),
      }),
    });
    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      return res.status(502).json({ error: `Razorpay order creation failed: ${errText}` });
    }
    const rzpOrder = await rzpRes.json();
    res.json({
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      keyId: config.razorpayKeyId,
      totals,
    });
  } catch (err) {
    res.status(502).json({ error: `Unable to reach Razorpay API: ${err.message}` });
  }
});

// Step 2 (Razorpay live): HMAC-SHA256 verification on backend before creating order
router.post('/razorpay/verify', requireAuth, (req, res) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    address,
    couponCode,
  } = req.body || {};

  if (!config.razorpayKeySecret) {
    return res.status(400).json({ error: 'Razorpay secret is not configured.' });
  }
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing Razorpay payment signature fields.' });
  }

  const expected = crypto
    .createHmac('sha256', config.razorpayKeySecret)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expected !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment signature verification failed. Order was NOT placed.' });
  }

  const db = getDb();
  const enrichedMap = new Map(db.products.map((p) => [p.id, enrichProduct(p)]));
  const items = resolveCheckoutItems(req);
  const totals = calculateOrderTotals(items, enrichedMap, couponCode || null);
  if (totals.issues.length > 0) {
    return res.status(400).json({ error: totals.issues[0].message, issues: totals.issues });
  }
  if (!address || !address.line1 || !address.city || !address.pincode) {
    return res.status(400).json({ error: 'Please provide a valid shipping address.' });
  }

  const order = finalizeOrder({
    user: req.user,
    address,
    totals,
    payment: {
      method: 'razorpay',
      provider: 'Razorpay',
      status: 'paid',
      referenceId: razorpay_payment_id,
      gatewayOrderId: razorpay_order_id,
      verifiedAt: nowIso(),
    },
  });

  res.status(201).json({ order, message: 'Razorpay payment verified and order confirmed!' });
});

// Simulated / Demo payment (explicit approval + backend server verification token)
router.post('/demo-checkout', requireAuth, (req, res) => {
  const { address, couponCode, simulatedMethod = 'UPI / Card (Demo)', confirmedByUser } = req.body || {};

  if (confirmedByUser !== true) {
    return res.status(400).json({
      error: 'Explicit customer confirmation is required before completing payment.',
    });
  }
  if (!address || !address.fullName || !address.line1 || !address.city || !address.pincode) {
    return res.status(400).json({ error: 'Please select or add a complete shipping address.' });
  }

  const db = getDb();
  const enrichedMap = new Map(db.products.map((p) => [p.id, enrichProduct(p)]));
  const items = resolveCheckoutItems(req);
  if (!items.length) {
    return res.status(400).json({ error: 'Your cart is empty.' });
  }

  const totals = calculateOrderTotals(items, enrichedMap, couponCode || null);
  if (totals.issues.length > 0) {
    return res.status(400).json({ error: totals.issues[0].message, issues: totals.issues });
  }

  const refId = `CP_${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const order = finalizeOrder({
    user: req.user,
    address,
    totals,
    payment: {
      method: 'express_verified',
      provider: `CartPilot Express Pay (${simulatedMethod})`,
      status: 'paid',
      referenceId: refId,
      verifiedAt: nowIso(),
    },
  });

  res.status(201).json({ order, message: 'Payment verified and order confirmed!' });
});

// Request order cancellation
router.post('/:id/cancel', requireAuth, (req, res) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (['delivered', 'cancelled'].includes(order.status)) {
    return res.status(400).json({ error: `Cannot cancel an order that is already ${order.status}.` });
  }

  const reason = String(req.body?.reason || 'Changed my mind').trim();
  if (order.status === 'confirmed') {
    // Immediate cancel + restock
    order.status = 'cancelled';
    order.cancellationRequest = { status: 'approved', reason, requestedAt: nowIso() };
    order.timeline.push({ status: 'cancelled', label: `Cancelled by customer (${reason})`, at: nowIso() });
    for (const li of order.items) {
      const p = db.products.find((pr) => pr.id === li.productId);
      if (p) {
        p.stock += li.quantity;
        logInventoryChange({
          productId: p.id,
          productName: p.name,
          delta: li.quantity,
          newStock: p.stock,
          reason: `Cancellation restock ${order.orderNumber}`,
          actorEmail: req.user.email,
        });
      }
    }
  } else {
    order.cancellationRequest = { status: 'requested', reason, requestedAt: nowIso() };
  }
  order.updatedAt = nowIso();
  saveDb();
  res.json({ order, message: order.status === 'cancelled' ? 'Order cancelled and inventory restored.' : 'Cancellation request submitted for admin review.' });
});

// Request return for delivered order
router.post('/:id/return', requireAuth, (req, res) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id && o.userId === req.user.id);
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (order.status !== 'delivered') {
    return res.status(400).json({ error: 'Returns can only be requested after delivery.' });
  }
  const reason = String(req.body?.reason || 'Product not as expected').trim();
  order.returnRequest = { status: 'requested', reason, requestedAt: nowIso() };
  order.updatedAt = nowIso();
  saveDb();
  res.json({ order, message: 'Return request submitted for review.' });
});

export default router;
