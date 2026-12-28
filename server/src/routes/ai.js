import fs from 'fs';
import path from 'path';
import express from 'express';
import multer from 'multer';
import { config, getCapabilities, UPLOADS_DIR } from '../config.js';
import { enrichProduct, getDb } from '../db.js';
import { makeId } from '../utils/ids.js';
import { runShoppingAssistant } from '../ai/assistantEngine.js';
import { runVisualSearch } from '../ai/visualSearchEngine.js';
import {
  FINGERPRINT_VERSION,
  PREPROCESSING_VERSION,
  getIndexedAssetsForProduct,
  loadImageIndex,
  saveImageIndex,
} from '../ai/imageSimilarity.js';

const router = express.Router();

// Ensure safe uploads directory exists
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.png';
    cb(null, `${makeId('img')}${safeExt}`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    if (!allowedImageTypes.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WEBP, or GIF images are allowed.'));
    }
    cb(null, true);
  },
});

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
});

// Expose runtime AI / Payment capabilities (no secrets ever returned)
router.get('/capabilities', (_req, res) => {
  res.json(getCapabilities());
});

// Context-aware AI Shopping Assistant
router.post('/assistant', async (req, res) => {
  const { message, history = [], context = {} } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'Please type or speak a question.' });
  }
  const db = getDb();
  const products = db.products.map(enrichProduct);
  const result = await runShoppingAssistant({ message, history, context, products });
  res.json(result);
});

// Safe HTTPS image proxy so pasted external URLs work reliably with Canvas & object recognition (blocks local/private IPs)
router.get('/image-proxy', async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) return res.status(400).json({ error: 'Missing image url.' });
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL.' });
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    return res.status(400).json({ error: 'Only HTTP/HTTPS URLs are allowed.' });
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    host.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    return res.status(403).json({ error: 'Private network URLs are not allowed.' });
  }
  try {
    const resp = await fetch(parsed.toString(), { signal: AbortSignal.timeout(10000) });
    if (!resp.ok) return res.status(502).json({ error: 'Could not download image from URL.' });
    const ct = resp.headers.get('content-type') || '';
    if (!ct.startsWith('image/')) return res.status(400).json({ error: 'URL did not return an image.' });
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.length > 5 * 1024 * 1024) return res.status(400).json({ error: 'Image exceeds 5 MB limit.' });
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.send(buf);
  } catch (err) {
    res.status(502).json({ error: err.message || 'Image fetch failed.' });
  }
});

// Persistent Multi-Image Visual Fingerprint & Embedding Index endpoints (v3)
// Indexes up to 4 gallery images per active product safely and idempotently.
router.get('/image-index/missing', (req, res) => {
  const db = getDb();
  const idx = loadImageIndex();
  const active = db.products.filter((p) => p.active && Array.isArray(p.images) && p.images.length > 0);
  const expectedModel = String(req.query.embeddingModel || '').trim();
  const forceAll = req.query.force === '1';

  const missing = [];
  let totalAssets = 0;
  let indexedAssets = 0;

  for (const p of active) {
    const urls = [...new Set(p.images.filter(Boolean))].slice(0, 4);
    const existingAssets = getIndexedAssetsForProduct(idx[p.id]);
    const byUrl = new Map(existingAssets.map((a) => [a.imageUrl, a]));

    for (const imageUrl of urls) {
      totalAssets += 1;
      const cur = byUrl.get(imageUrl);
      const versionOk = cur && (cur.v || 1) >= FINGERPRINT_VERSION && Array.isArray(cur.thumbGray) && Boolean(cur.aHash);
      const modelOk = !expectedModel || !cur ? true : cur.embeddingModel === expectedModel && Boolean(cur.embedding);

      if (!forceAll && versionOk && modelOk) {
        indexedAssets += 1;
      } else {
        missing.push({
          productId: p.id,
          imageUrl,
          category: p.category,
          needsFingerprint: forceAll || !versionOk,
          needsEmbedding: Boolean(expectedModel) && (forceAll || !modelOk),
        });
      }
    }
  }

  res.json({
    version: FINGERPRINT_VERSION,
    totalProducts: active.length,
    total: totalAssets,
    indexed: indexedAssets,
    missing,
  });
});

router.post('/image-index/batch', (req, res) => {
  const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
  if (!entries.length) return res.json({ saved: 0 });
  const db = getDb();
  const activeIds = new Set(db.products.filter((p) => p.active).map((p) => p.id));
  const idx = loadImageIndex();
  let saved = 0;

  for (const e of entries) {
    if (!e?.productId || !activeIds.has(e.productId) || !e?.imageUrl || !e?.fingerprint?.dHash) continue;
    const prevAssets = getIndexedAssetsForProduct(idx[e.productId]);
    const prevMatch = prevAssets.find((a) => a.imageUrl === e.imageUrl) || {};

    const nextAsset = {
      v: FINGERPRINT_VERSION,
      preprocessingVersion: PREPROCESSING_VERSION,
      imageUrl: e.imageUrl,
      sha256: e.fingerprint.sha256 || prevMatch.sha256 || '',
      dHash: e.fingerprint.dHash,
      aHash: e.fingerprint.aHash || prevMatch.aHash || '',
      cropDHash: e.fingerprint.cropDHash || prevMatch.cropDHash || '',
      thumbGray: Array.isArray(e.fingerprint.thumbGray) ? e.fingerprint.thumbGray : prevMatch.thumbGray || null,
      fgThumbGray: Array.isArray(e.fingerprint.fgThumbGray) ? e.fingerprint.fgThumbGray : prevMatch.fgThumbGray || null,
      colorGrid: Array.isArray(e.fingerprint.colorGrid) ? e.fingerprint.colorGrid : prevMatch.colorGrid || [],
      colorHist: Array.isArray(e.fingerprint.colorHist) ? e.fingerprint.colorHist : prevMatch.colorHist || [],
      dominantRgb: e.fingerprint.dominantRgb || prevMatch.dominantRgb || [128, 128, 128],
      colorName: e.fingerprint.colorName || prevMatch.colorName || '',
      brightness: e.fingerprint.brightness ?? prevMatch.brightness ?? 0.5,
      saturation: e.fingerprint.saturation ?? prevMatch.saturation ?? 0.2,
      edgeDensity: e.fingerprint.edgeDensity ?? prevMatch.edgeDensity ?? 0.4,
      aspectRatio: e.fingerprint.aspectRatio ?? prevMatch.aspectRatio ?? 1.0,
      fgAspectRatio: e.fingerprint.fgAspectRatio ?? prevMatch.fgAspectRatio ?? 1.0,
      // Keep compatible embedding only; never store mismatched models
      embedding: e.embedding || (e.embeddingModel && e.embeddingModel === prevMatch.embeddingModel ? prevMatch.embedding : null),
      embeddingDim: e.embeddingDim || (e.embedding ? 0 : prevMatch.embeddingDim || 0),
      embeddingModel: e.embedding ? e.embeddingModel || '' : prevMatch.embeddingModel || '',
      indexedAt: new Date().toISOString(),
    };

    const updatedAssets = [
      ...prevAssets.filter((a) => a.imageUrl && a.imageUrl !== e.imageUrl),
      nextAsset,
    ].slice(0, 6);

    idx[e.productId] = {
      v: FINGERPRINT_VERSION,
      updatedAt: new Date().toISOString(),
      assets: updatedAssets,
    };
    saved += 1;
  }

  if (saved > 0) saveImageIndex(idx);
  res.json({ saved, totalIndexedProducts: Object.keys(idx).length });
});

// Multi-stage image-based visual similarity search
router.post('/visual-search', uploadImage.single('image'), async (req, res) => {
  try {
    let clientFeatures = null;
    if (req.body?.features) {
      try { clientFeatures = JSON.parse(req.body.features); } catch { clientFeatures = null; }
    }
    let queryFingerprint = null;
    if (req.body?.fingerprint) {
      try { queryFingerprint = JSON.parse(req.body.fingerprint); } catch { queryFingerprint = null; }
    }
    let queryEmbedding = null;
    if (req.body?.imageEmbedding) {
      try { queryEmbedding = JSON.parse(req.body.imageEmbedding); } catch { queryEmbedding = null; }
    }
    let predictedLabels = [];
    if (req.body?.predictedLabels) {
      try {
        const parsed = JSON.parse(req.body.predictedLabels);
        if (Array.isArray(parsed)) predictedLabels = parsed;
      } catch {
        predictedLabels = [];
      }
    }

    const db = getDb();
    const products = db.products.map(enrichProduct);
    const imageIndex = loadImageIndex();

    const result = await runVisualSearch({
      filePath: req.file?.path || null,
      originalName: req.file?.originalname || req.body?.sourceName || '',
      mimeType: req.file?.mimetype || 'image/jpeg',
      clientFeatures,
      queryFingerprint,
      queryEmbedding,
      imageIndex,
      predictedLabels,
      refinement: req.body?.refinement || '',
      categoryFilter: req.body?.category || '',
      brandFilter: req.body?.brand || '',
      maxPriceFilter: req.body?.maxPrice ? Number(req.body.maxPrice) : null,
      products,
    });

    res.json({
      ...result,
      uploadedFilename: req.file ? req.file.originalname : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Visual search failed.' });
  } finally {
    // Delete uploaded customer images immediately after processing for strict privacy
    if (req.file?.path && fs.existsSync(req.file.path)) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
    }
  }
});

// Optional Whisper Speech-to-Text endpoint (used when OPENAI_API_KEY is set)
router.post('/transcribe', uploadAudio.single('audio'), async (req, res) => {
  if (!config.openaiApiKey) {
    return res.status(501).json({
      error: 'Whisper server transcription requires OPENAI_API_KEY in .env. Use built-in browser voice recognition instead.',
    });
  }
  if (!req.file) {
    return res.status(400).json({ error: 'No audio recording uploaded.' });
  }
  try {
    const form = new FormData();
    const blob = new Blob([req.file.buffer], { type: req.file.mimetype || 'audio/webm' });
    form.append('file', blob, req.file.originalname || 'speech.webm');
    form.append('model', config.openaiWhisperModel);

    const response = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.openaiApiKey}` },
      body: form,
    });
    if (!response.ok) {
      const txt = await response.text();
      return res.status(502).json({ error: `Whisper API error: ${txt}` });
    }
    const data = await response.json();
    res.json({ transcript: data.text || '', engine: 'whisper' });
  } catch (err) {
    res.status(502).json({ error: err.message || 'Transcription failed.' });
  }
});

// Handle multer upload errors cleanly
router.use((err, _req, res, _next) => {
  if (err) {
    return res.status(400).json({ error: err.message || 'Invalid file upload.' });
  }
});

export default router;
