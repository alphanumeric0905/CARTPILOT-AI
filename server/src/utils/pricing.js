import { safeNumber } from './ids.js';

export const COUPONS = {
  PILOT10: {
    code: 'PILOT10',
    type: 'percent',
    value: 10,
    maxDiscount: 3500,
    minOrder: 2000,
    description: '10% off orders above ₹2,000 (up to ₹3,500)',
  },
  SETUP500: {
    code: 'SETUP500',
    type: 'flat',
    value: 500,
    minOrder: 5000,
    description: 'Flat ₹500 off orders above ₹5,000',
  },
  MISSION15: {
    code: 'MISSION15',
    type: 'percent',
    value: 15,
    maxDiscount: 5000,
    minOrder: 15000,
    description: '15% off Mission setups above ₹15,000 (up to ₹5,000)',
  },
};

export function calculateOrderTotals(items, productsById, couponCode = null) {
  const lineItems = [];
  let mrpSubtotal = 0;
  let subtotal = 0;
  const issues = [];

  for (const item of items) {
    const product = productsById.get(item.productId);
    const qty = Math.max(1, Math.floor(safeNumber(item.quantity, 1)));
    if (!product || !product.active) {
      issues.push({
        type: 'unavailable',
        productId: item.productId,
        message: `Product ${item.productId} is no longer available.`,
      });
      continue;
    }
    if (product.stock < qty) {
      issues.push({
        type: 'stock',
        productId: product.id,
        productName: product.name,
        requested: qty,
        available: product.stock,
        message:
          product.stock === 0
            ? `${product.name} is currently out of stock.`
            : `Only ${product.stock} unit(s) of ${product.name} available.`,
      });
    }
    const unitPrice = safeNumber(product.price, 0);
    const unitMrp = Math.max(unitPrice, safeNumber(product.mrp, unitPrice));
    const lineTotal = unitPrice * qty;
    const lineMrp = unitMrp * qty;
    mrpSubtotal += lineMrp;
    subtotal += lineTotal;
    lineItems.push({
      productId: product.id,
      name: product.name,
      brand: product.brand,
      category: product.category,
      image: product.images?.[0] || '',
      price: unitPrice,
      mrp: unitMrp,
      quantity: qty,
      stock: product.stock,
      lineTotal,
      lineMrp,
    });
  }

  const productSavings = Math.max(0, mrpSubtotal - subtotal);
  let couponDiscount = 0;
  let appliedCoupon = null;
  let couponError = null;

  if (couponCode && String(couponCode).trim()) {
    const key = String(couponCode).trim().toUpperCase();
    const coupon = COUPONS[key];
    if (!coupon) {
      couponError = `Coupon "${key}" is invalid.`;
    } else if (subtotal < coupon.minOrder) {
      couponError = `Add ₹${(coupon.minOrder - subtotal).toLocaleString('en-IN')} more to use ${key}.`;
    } else {
      if (coupon.type === 'percent') {
        couponDiscount = Math.min(
          coupon.maxDiscount || Infinity,
          Math.round((subtotal * coupon.value) / 100)
        );
      } else {
        couponDiscount = Math.min(subtotal, coupon.value);
      }
      appliedCoupon = { ...coupon, discount: couponDiscount };
    }
  }

  const taxableBase = Math.max(0, subtotal - couponDiscount);
  // Display prices are GST-inclusive (standard Indian retail pricing), compute informational GST portion
  const includedGst = Math.round(taxableBase - taxableBase / 1.18);
  const shippingFee = taxableBase === 0 || taxableBase >= 999 ? 0 : 99;
  const total = taxableBase + shippingFee;

  return {
    lineItems,
    mrpSubtotal,
    subtotal,
    productSavings,
    couponDiscount,
    appliedCoupon,
    couponError,
    includedGst,
    shippingFee,
    total,
    totalSavings: productSavings + couponDiscount,
    issues,
  };
}
