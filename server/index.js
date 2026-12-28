import fs from 'fs';
import path from 'path';
import express from 'express';
import cors from 'cors';
import { config, getCapabilities, ROOT_DIR, UPLOADS_DIR } from './src/config.js';
import { getDb, loadDb, saveDb } from './src/db.js';
import { syncExternalCatalog } from './src/catalogSync.js';
import { generateProductSvg } from './src/utils/productArt.js';

import authRoutes from './src/routes/auth.js';
import productsRoutes from './src/routes/products.js';
import reviewsRoutes from './src/routes/reviews.js';
import cartRoutes from './src/routes/cart.js';
import ordersRoutes from './src/routes/orders.js';
import missionsRoutes from './src/routes/missions.js';
import aiRoutes from './src/routes/ai.js';
import adminRoutes from './src/routes/admin.js';

// Initialize persistent database (auto-seeds on first boot)
loadDb();

const app = express();

const allowedOrigins = [
  ...String(config.clientUrl || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];
app.use(
  cors({
    origin(origin, cb) {
      // Allow same-origin / server-to-server requests (no Origin header) and configured origins
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      return cb(null, false);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Static safe uploads (if ever linked)
app.use('/uploads', express.static(UPLOADS_DIR));

// Studio SVG product image endpoint (100% offline-ready, crisp vector art)
app.get('/api/assets/product/:filename', (req, res) => {
  const id = req.params.filename.replace(/\.svg$/i, '');
  const variant = req.query.v === '1' ? 1 : 0;
  const db = getDb();
  const product = db.products.find((p) => p.id === id) || {
    id,
    name: 'CartPilot Product',
    brand: 'CartPilot',
    category: 'accessories',
    shortTag: 'TECH',
  };
  const svg = generateProductSvg(product, variant);
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

// Health & capabilities
app.get('/api/health', (_req, res) => {
  const db = getDb();
  res.json({
    ok: true,
    name: 'CartPilot AI API',
    products: db.products.length,
    capabilities: getCapabilities(),
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/reviews', reviewsRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/missions', missionsRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/admin', adminRoutes);

// Serve built frontend in production
const distDir = path.join(ROOT_DIR, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// 404 handler for unknown API routes
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use((err, _req, res, _next) => {
  console.error('Server error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

app.listen(config.port, '0.0.0.0', () => {
  const caps = getCapabilities();
  const db = getDb();
  console.log(`\n🚀 CartPilot AI API running on http://localhost:${config.port}`);
  console.log(`   Catalog: ${db.products.length} products loaded | AI Mode: ${caps.llmProvider} | Razorpay: ${caps.razorpayEnabled ? 'LIVE/TEST KEY' : 'Demo Mode'}\n`);

  // Non-blocking background sync of 200+ real market products with genuine photos
  if (!db.meta?.externalSynced) {
    console.log('   Syncing real multi-category market products (DummyJSON + FakeStoreAPI)...');
    syncExternalCatalog(db)
      .then((res) => {
        saveDb(db);
        console.log(`   ✅ Catalog sync complete: +${res.addedProducts} real products, +${res.addedReviews} reviews (Total: ${res.totalProducts})`);
      })
      .catch((err) => {
        console.warn('   Catalog sync skipped:', err.message);
      });
  }
});
