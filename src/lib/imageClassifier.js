// Client-side object recognition & semantic visual embedding extractor
// powered by TensorFlow.js + MobileNet v2 (alpha 1.0 primary, 0.75 fallback).
// Uses the SAME preprocessing pipeline (EXIF-normalized, aspect-preserving canvas)
// for both catalogue indexing and customer uploads so embeddings stay strictly aligned.

let modelPromise = null;
let loadedModel = null;
let loadedModelId = '';
let loadError = null;

export const PREFERRED_EMBEDDING_MODEL = 'mobilenet_v2_a1.0_1024';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === 'true') return resolve();
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      s.dataset.loaded = 'true';
      resolve();
    };
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

async function loadWithFallback(urls) {
  let lastErr = null;
  for (const url of urls) {
    try {
      await loadScript(url);
      return;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('Script load failed');
}

export function isVisionModelReady() {
  return Boolean(loadedModel);
}

export function getLoadedEmbeddingModel() {
  return loadedModelId || '';
}

export async function preloadVisionModel() {
  if (loadedModel) return loadedModel;
  if (modelPromise) return modelPromise;
  loadError = null;

  modelPromise = (async () => {
    await loadWithFallback([
      'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js',
      'https://unpkg.com/@tensorflow/tfjs@4.20.0/dist/tf.min.js',
    ]);
    if (window.tf?.ready) {
      try {
        await window.tf.ready();
      } catch {
        if (window.tf.setBackend) {
          await window.tf.setBackend('cpu');
          await window.tf.ready();
        }
      }
    }
    await loadWithFallback([
      'https://cdn.jsdelivr.net/npm/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js',
      'https://unpkg.com/@tensorflow-models/mobilenet@2.1.1/dist/mobilenet.min.js',
    ]);
    if (!window.mobilenet) throw new Error('Vision model script did not initialize');

    // Use full-width MobileNet v2 (alpha 1.0) for sharper everyday object recognition & 1280-dim features
    try {
      const model = await window.mobilenet.load({ version: 2, alpha: 1.0 });
      loadedModel = model;
      loadedModelId = 'mobilenet_v2_a1.0_1024';
      return model;
    } catch {
      const model = await window.mobilenet.load({ version: 2, alpha: 0.75 });
      loadedModel = model;
      loadedModelId = 'mobilenet_v2_a0.75_1024';
      return model;
    }
  })().catch((err) => {
    loadError = err;
    modelPromise = null;
    throw err;
  });

  return modelPromise;
}

// Decode blob/URL respecting EXIF orientation so sideways smartphone uploads analyze correctly
async function decodeOrientationAware(source) {
  const isBlob = source instanceof Blob || source instanceof File;
  if (isBlob && typeof window.createImageBitmap === 'function') {
    try {
      const bmp = await window.createImageBitmap(source, { imageOrientation: 'from-image' });
      return {
        drawable: bmp,
        width: bmp.width,
        height: bmp.height,
        cleanup: () => bmp.close?.(),
      };
    } catch {
      // fall through to HTMLImageElement
    }
  }

  const objectUrl = isBlob ? URL.createObjectURL(source) : null;
  const srcUrl = objectUrl || String(source);
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    if (!isBlob && !srcUrl.startsWith('data:') && !srcUrl.startsWith('/')) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image could not be decoded for analysis'));
    el.src = srcUrl;
  });
  if (img.decode) {
    try { await img.decode(); } catch { /* ignore */ }
  }
  return {
    drawable: img,
    width: img.naturalWidth || img.width || 224,
    height: img.naturalHeight || img.height || 224,
    cleanup: () => { if (objectUrl) URL.revokeObjectURL(objectUrl); },
  };
}

// Aspect-preserving letterboxed 224x224 canvas (prevents distorting tall phone covers vs wide laptops)
function makeNormalizedCanvas(drawable, w, h, cropFraction = 1.0) {
  const size = 224;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const sx = w * (1 - cropFraction) * 0.5;
  const sy = h * (1 - cropFraction) * 0.5;
  const sw = Math.max(1, w * cropFraction);
  const sh = Math.max(1, h * cropFraction);

  const scale = Math.min(size / sw, size / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;
  ctx.drawImage(drawable, sx, sy, sw, sh, dx, dy, dw, dh);
  return c;
}

// Quantize L2-normalized Float32Array to compact Int8 Base64 (~1.7KB per product image!)
function floatVecToInt8Base64(arr) {
  let normSq = 0;
  for (let i = 0; i < arr.length; i++) normSq += arr[i] * arr[i];
  const norm = Math.sqrt(normSq) || 1;
  const bytes = new Uint8Array(arr.length);
  for (let i = 0; i < arr.length; i++) {
    const unit = Math.max(-1, Math.min(1, arr[i] / norm));
    // Map [-1, 1] -> Int8 [-127, 127] stored in Uint8 two's complement
    const q = Math.round(unit * 127);
    bytes[i] = q < 0 ? q + 256 : q;
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

// Extract semantic embedding vector using MobileNet v2 penultimate feature layer
function extractEmbeddingFromCanvas(model, canvas) {
  try {
    if (!model?.infer || !window.tf) return null;
    const tensor = model.infer(canvas, true);
    const data = tensor.dataSync();
    const copy = new Float32Array(data);
    tensor.dispose?.();
    if (!copy.length) return null;
    return {
      embedding: floatVecToInt8Base64(copy),
      embeddingDim: copy.length,
      embeddingModel: loadedModelId,
    };
  } catch {
    return null;
  }
}

// Single-pass extraction for BOTH classification labels & semantic embedding
// (also runs a center-cropped classification pass on query images to suppress cluttered backgrounds)
export async function analyzeImageClient(source, { includeCenterCrop = true, timeoutMs = 40000 } = {}) {
  if (!source) return { predictions: [], embedding: null, embeddingModel: null, error: 'No image provided' };
  let decoded = null;
  try {
    decoded = await decodeOrientationAware(source);
    const model = await Promise.race([
      preloadVisionModel(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Vision model timed out')), timeoutMs)),
    ]);

    const fullCanvas = makeNormalizedCanvas(decoded.drawable, decoded.width, decoded.height, 1.0);
    const fullRaw = await model.classify(fullCanvas, 8);
    const embInfo = extractEmbeddingFromCanvas(model, fullCanvas);

    // Optional center-crop pass helps ignore cluttered backgrounds & secondary objects
    const mergedMap = new Map();
    for (const p of fullRaw || []) {
      const k = String(p.className || '').toLowerCase();
      mergedMap.set(k, { className: p.className, probability: Number(p.probability) || 0 });
    }

    if (includeCenterCrop) {
      try {
        const cropCanvas = makeNormalizedCanvas(decoded.drawable, decoded.width, decoded.height, 0.72);
        const cropRaw = await model.classify(cropCanvas, 5);
        for (const p of cropRaw || []) {
          const k = String(p.className || '').toLowerCase();
          const prev = mergedMap.get(k);
          const cp = (Number(p.probability) || 0) * 0.92;
          if (!prev) {
            mergedMap.set(k, { className: p.className, probability: cp });
          } else {
            // Boost agreement between full frame & foreground center crop!
            mergedMap.set(k, { className: prev.className, probability: Math.min(0.99, prev.probability * 0.65 + cp * 0.55) });
          }
        }
      } catch {
        // ignore crop failure
      }
    }

    const predictions = Array.from(mergedMap.values())
      .sort((a, b) => b.probability - a.probability)
      .slice(0, 8)
      .map((p) => ({
        className: p.className,
        probability: Number(p.probability.toFixed(3)),
      }));

    return {
      predictions,
      embedding: embInfo?.embedding || null,
      embeddingDim: embInfo?.embeddingDim || 0,
      embeddingModel: embInfo?.embeddingModel || null,
      error: null,
    };
  } catch (err) {
    return {
      predictions: [],
      embedding: null,
      embeddingDim: 0,
      embeddingModel: null,
      error: err?.message || loadError?.message || 'Vision analysis unavailable',
    };
  } finally {
    decoded?.cleanup?.();
  }
}

export async function classifyImageBlobOrUrl(source) {
  return analyzeImageClient(source, { includeCenterCrop: true });
}

// Fast indexing helper for catalogue images (no center-crop classification overhead)
export async function extractCatalogueEmbedding(source) {
  if (!source) return null;
  let decoded = null;
  try {
    decoded = await decodeOrientationAware(source);
    const model = await preloadVisionModel();
    const canvas = makeNormalizedCanvas(decoded.drawable, decoded.width, decoded.height, 1.0);
    return extractEmbeddingFromCanvas(model, canvas);
  } catch {
    return null;
  } finally {
    decoded?.cleanup?.();
  }
}
