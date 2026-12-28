import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { CATEGORY_LABELS, categoryLabel } from '../lib/format.js';
import { computeImageFingerprint } from '../lib/imageFingerprint.js';
import {
  analyzeImageClient,
  extractCatalogueEmbedding,
  getLoadedEmbeddingModel,
  preloadVisionModel,
} from '../lib/imageClassifier.js';
import { useStore } from '../context/StoreContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { LoadingState } from '../components/EmptyState.jsx';

const CATEGORIES = Object.keys(CATEGORY_LABELS);
const QUICK_CAT_CHIPS = [
  'smartphones', 'accessories', 'laptops', 'footwear', 'mens-fashion', 'womens-fashion',
  'ethnic-wear', 'watches', 'bags-luggage', 'audio', 'keyboards', 'mice', 'beauty', 'fragrances', 'kitchen', 'groceries',
];

async function fetchImageAsBlob(url) {
  if (!url) return null;
  try {
    const target =
      url.startsWith('/') || url.startsWith('data:')
        ? url
        : `/api/ai/image-proxy?url=${encodeURIComponent(url)}`;
    const r = await fetch(target);
    if (!r.ok) return null;
    return await r.blob();
  } catch {
    return null;
  }
}

function tierBadgeText(m) {
  if (m.isExact || m.matchTier === 'exact_image') return m.similarityScore === 100 ? 'Exact Match · 100%' : `Exact Match · ${m.similarityScore}%`;
  if (m.isNearExact || m.matchTier === 'near_duplicate') return `Near-Duplicate · ${m.similarityScore}%`;
  if (m.matchTier === 'same_product_visual') return `Strong Visual · ${m.similarityScore}%`;
  if (m.matchTier === 'same_category_visual') return `Similar · ${m.similarityScore}%`;
  return `Resemblance · ${m.similarityScore}%`;
}

export default function VisualSearchPage() {
  const { addToast } = useStore();
  const indexingRef = useRef(false);

  const [visionStatus, setVisionStatus] = useState('loading'); // 'loading' | 'ready' | 'offline'
  const [indexState, setIndexState] = useState({ indexed: 0, total: 0, syncing: false });
  const [samples, setSamples] = useState([]);

  const [file, setFile] = useState(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [fingerprint, setFingerprint] = useState(null);
  const [imageEmbedding, setImageEmbedding] = useState(null);
  const [predictedLabels, setPredictedLabels] = useState([]);
  const [stageMessage, setStageMessage] = useState('');
  const [analyzingImage, setAnalyzingImage] = useState(false);

  const [refinement, setRefinement] = useState('');
  const [category, setCategory] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const runCatalogueIndexing = useCallback(async ({ force = false } = {}) => {
    if (indexingRef.current) return;
    indexingRef.current = true;
    try {
      const modelId = getLoadedEmbeddingModel();
      const qs = new URLSearchParams();
      if (modelId) qs.set('embeddingModel', modelId);
      if (force) qs.set('force', '1');

      const status = await api.get(`/api/ai/image-index/missing?${qs.toString()}`);
      const missing = status.missing || [];
      let indexedCount = status.indexed || 0;
      const total = status.total || 0;
      setIndexState({ indexed: indexedCount, total, syncing: missing.length > 0 });

      const BATCH = 6;
      for (let i = 0; i < missing.length; i += BATCH) {
        const chunk = missing.slice(i, i + BATCH);
        const entries = (
          await Promise.all(
            chunk.map(async (item) => {
              const blob = await fetchImageAsBlob(item.imageUrl);
              if (!blob) return null;
              const fp = await computeImageFingerprint(blob);
              if (!fp) return null;
              let embInfo = null;
              if (modelId && item.needsEmbedding !== false) {
                embInfo = await extractCatalogueEmbedding(blob);
              }
              return {
                productId: item.productId,
                imageUrl: item.imageUrl,
                fingerprint: fp,
                embedding: embInfo?.embedding || null,
                embeddingDim: embInfo?.embeddingDim || 0,
                embeddingModel: embInfo?.embeddingModel || '',
              };
            })
          )
        ).filter(Boolean);

        if (entries.length > 0) {
          await api.post('/api/ai/image-index/batch', { entries }).catch(() => {});
          indexedCount += entries.length;
          setIndexState({
            indexed: Math.min(total, indexedCount),
            total,
            syncing: i + BATCH < missing.length,
          });
        }
      }
      setIndexState((s) => ({ ...s, syncing: false }));
    } catch {
      setIndexState((s) => ({ ...s, syncing: false }));
    } finally {
      indexingRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      api.get('/api/products?category=smartphones&limit=1').catch(() => ({ items: [] })),
      api.get('/api/products?category=footwear&limit=1').catch(() => ({ items: [] })),
      api.get('/api/products?category=watches&limit=1').catch(() => ({ items: [] })),
      api.get('/api/products?category=bags-luggage&limit=1').catch(() => ({ items: [] })),
    ]).then((lists) => {
      if (!cancelled) setSamples(lists.map((l) => l.items?.[0]).filter(Boolean));
    });

    preloadVisionModel()
      .then(() => {
        if (!cancelled) {
          setVisionStatus('ready');
          runCatalogueIndexing();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setVisionStatus('offline');
          runCatalogueIndexing();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [runCatalogueIndexing]);

  const executeSearch = async ({
    e,
    overrideFile = file,
    overrideFp = fingerprint,
    overrideEmb = imageEmbedding,
    overrideLabels = predictedLabels,
    overrideSourceName = file?.name || imageUrlInput,
    overrideCategory = category,
    overrideRefinement = refinement,
    overrideMaxPrice = maxPrice,
  } = {}) => {
    if (e) e.preventDefault();
    if (!overrideFile && !previewUrl && !overrideRefinement.trim() && !overrideCategory) {
      return addToast('Upload a product photo, select a category, or add a description.', 'warning');
    }
    setLoading(true);
    setStageMessage('Checking exact duplicates, category & visual ranking…');
    try {
      const fd = new FormData();
      if (overrideFile) fd.append('image', overrideFile);
      if (overrideSourceName) fd.append('sourceName', overrideSourceName);
      if (overrideFp) {
        fd.append('fingerprint', JSON.stringify(overrideFp));
        fd.append('features', JSON.stringify(overrideFp));
      }
      if (overrideEmb) fd.append('imageEmbedding', JSON.stringify(overrideEmb));
      if (overrideLabels?.length) fd.append('predictedLabels', JSON.stringify(overrideLabels));
      if (overrideRefinement) fd.append('refinement', overrideRefinement);
      if (overrideCategory) fd.append('category', overrideCategory);
      if (overrideMaxPrice) fd.append('maxPrice', overrideMaxPrice);

      const data = await api.upload('/api/ai/visual-search', fd);
      setResult(data);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
      setStageMessage('');
    }
  };

  const processImageBlob = async (blob, sourceName, fallbackCategory = '', fallbackRef = '') => {
    setAnalyzingImage(true);
    setPredictedLabels([]);
    setImageEmbedding(null);
    setResult(null);
    try {
      setStageMessage('Normalizing orientation & extracting image hashes…');
      const fp = await computeImageFingerprint(blob);
      setFingerprint(fp);

      setStageMessage('Identifying primary object & visual features…');
      const analysis = await Promise.race([
        analyzeImageClient(blob, { includeCenterCrop: true, timeoutMs: 14000 }),
        new Promise((resolve) =>
          setTimeout(() => resolve({ predictions: [], embedding: null, embeddingModel: null }), 14500)
        ),
      ]);
      const preds = analysis?.predictions || [];
      const emb =
        analysis?.embedding && analysis?.embeddingModel
          ? { embedding: analysis.embedding, embeddingDim: analysis.embeddingDim, embeddingModel: analysis.embeddingModel }
          : null;

      if (preds.length > 0 || emb) setVisionStatus('ready');
      setPredictedLabels(preds);
      setImageEmbedding(emb);

      await executeSearch({
        overrideFile: blob instanceof File ? blob : null,
        overrideFp: fp,
        overrideEmb: emb,
        overrideLabels: preds,
        overrideSourceName: sourceName,
        overrideCategory: fallbackCategory,
        overrideRefinement: fallbackRef,
      });
    } finally {
      setAnalyzingImage(false);
      setStageMessage('');
    }
  };

  const handleFilePick = async (f) => {
    if (!f) return;
    if (!f.type.startsWith('image/')) {
      return addToast('Please upload a JPG, PNG, or WEBP image file.', 'warning');
    }
    if (f.size > 5 * 1024 * 1024) {
      return addToast('Image must be smaller than 5 MB.', 'warning');
    }
    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setFile(f);
    setImageUrlInput('');
    setPreviewUrl(URL.createObjectURL(f));
    setCategory('');
    await processImageBlob(f, f.name, '', refinement);
  };

  const handleLoadUrl = async () => {
    const clean = imageUrlInput.trim();
    if (!clean || !/^https?:\/\//i.test(clean)) {
      return addToast('Please paste a valid https:// image URL.', 'warning');
    }
    setFile(null);
    setPreviewUrl(clean);
    setCategory('');
    setAnalyzingImage(true);
    setResult(null);
    try {
      const blob = await fetchImageAsBlob(clean);
      if (blob) {
        const namedFile = new File([blob], 'url-image.jpg', { type: blob.type || 'image/jpeg' });
        setFile(namedFile);
        await processImageBlob(namedFile, clean, '', refinement);
      } else {
        await executeSearch({ overrideFile: null, overrideFp: null, overrideEmb: null, overrideLabels: [], overrideSourceName: clean });
      }
    } finally {
      setAnalyzingImage(false);
    }
  };

  const handleQuickSample = async (product) => {
    const imgUrl = product.images?.[0];
    if (!imgUrl) return;
    setFile(null);
    setImageUrlInput('');
    setPreviewUrl(imgUrl);
    setCategory('');
    setRefinement('');
    const blob = await fetchImageAsBlob(imgUrl);
    if (blob) {
      await processImageBlob(blob, product.name, '', '');
    } else {
      await executeSearch({ overrideFile: null, overrideFp: null, overrideEmb: null, overrideSourceName: product.name, overrideCategory: product.category });
    }
  };

  const clearImage = () => {
    if (previewUrl && previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl('');
    setImageUrlInput('');
    setFingerprint(null);
    setImageEmbedding(null);
    setPredictedLabels([]);
    setResult(null);
    setCategory('');
    setRefinement('');
    setMaxPrice('');
  };

  const applyManualCategory = (cat) => {
    setCategory(cat);
    executeSearch({ overrideCategory: cat });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="badge bg-cyan-50 text-cyan-700">
            <Camera className="h-3 w-3" /> Smart Visual Search
          </span>
          <h1 className="mt-2 font-display text-3xl font-extrabold text-ink-950">
            Image-Based Product Search
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Upload a product photo to detect exact catalogue matches, identify the object category, and find visually similar items.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          {indexState.total > 0 && (
            <button
              type="button"
              onClick={() => runCatalogueIndexing({ force: false })}
              title="Ensure all catalogue images are indexed"
              className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-ink-600 shadow-sm transition hover:border-brand-300 hover:text-brand-700"
            >
              {indexState.syncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-600" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
              {indexState.syncing
                ? `Indexing (${indexState.indexed}/${indexState.total})`
                : `${indexState.indexed}/${indexState.total} Photos Indexed`}
              {!indexState.syncing && <RefreshCw className="ml-0.5 h-3 w-3 text-ink-400" />}
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-ink-600 shadow-sm">
            {visionStatus === 'ready' ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Visual Recognition Ready
              </>
            ) : visionStatus === 'loading' ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-500" /> Loading Visual Recognition…
              </>
            ) : (
              <>
                <Info className="h-3.5 w-3.5 text-amber-500" /> Structural &amp; Color Matching
              </>
            )}
          </span>
        </div>
      </div>

      <form onSubmit={(e) => executeSearch({ e })} className="card grid gap-6 p-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-3">
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilePick(e.dataTransfer.files?.[0]);
            }}
            className="relative flex aspect-[4/3] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed border-ink-300 bg-ink-50 text-center transition hover:border-brand-400 hover:bg-brand-50/40"
          >
            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleFilePick(e.target.files?.[0])} />
            {previewUrl ? (
              <>
                <img src={previewUrl} alt="Upload preview" className="h-full w-full object-contain p-2" />
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    clearImage();
                  }}
                  className="absolute right-2 top-2 rounded-full bg-ink-900/80 p-1.5 text-white hover:bg-rose-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="px-6">
                <Upload className="mx-auto h-8 w-8 text-brand-500" />
                <div className="mt-2 text-sm font-semibold text-ink-800">Drop a photo or click to upload</div>
                <div className="mt-1 text-xs text-ink-400">JPG, PNG, WEBP up to 5 MB</div>
              </div>
            )}
          </label>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-400" />
              <input
                type="url"
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Or paste an image URL…"
                className="input-field py-2 pl-8 text-xs"
              />
            </div>
            <button type="button" onClick={handleLoadUrl} className="btn-secondary px-3 py-2 text-xs">
              Scan
            </button>
          </div>

          {fingerprint && (
            <div className="flex items-center gap-3 rounded-xl bg-ink-50 px-3 py-2 text-[11px] text-ink-600">
              <span
                className="h-5 w-5 shrink-0 rounded-full border border-ink-300"
                style={{ backgroundColor: `rgb(${fingerprint.dominantRgb.join(',')})` }}
              />
              <span>
                Color: <strong className="capitalize text-ink-900">{fingerprint.colorName}</strong> · Brightness{' '}
                {Math.round(fingerprint.brightness * 100)}%
              </span>
            </div>
          )}

          {predictedLabels.length > 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">Detected Visual Cues</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {predictedLabels.slice(0, 4).map((p, i) => (
                  <span key={i} className="badge bg-white text-emerald-800 shadow-sm">
                    {p.className.split(',')[0]} ({Math.round(p.probability * 100)}%)
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div>
              <label className="text-xs font-bold uppercase tracking-wide text-ink-500">
                Describe or Refine (Optional)
              </label>
              <input
                type="text"
                value={refinement}
                onChange={(e) => setRefinement(e.target.value)}
                placeholder='e.g. "similar phone cover, preferably transparent" or "black running shoes under ₹3,000"'
                className="input-field mt-1.5"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-ink-500">Category</label>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className="input-field mt-1.5 text-sm">
                  <option value="">Auto-detect from image</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{categoryLabel(c)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-bold uppercase tracking-wide text-ink-500">Max Price (₹)</label>
                <input
                  type="number"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Optional"
                  className="input-field mt-1.5 text-sm"
                />
              </div>
            </div>

            {samples.length > 0 && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
                  Quick Try with Catalogue Product Photos
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {samples.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleQuickSample(p)}
                      className="flex flex-col items-center rounded-xl border border-ink-200 bg-white p-2 text-center transition hover:border-brand-300 hover:bg-brand-50/40"
                    >
                      <img src={p.images?.[0]} alt={p.name} className="h-12 w-12 object-contain" />
                      <span className="mt-1 line-clamp-1 text-[10px] font-semibold text-ink-700">
                        {categoryLabel(p.category)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-start gap-2 rounded-xl border border-ink-200 bg-ink-50 p-3 text-xs text-ink-600">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
              <span>
                Uploaded photos are analyzed securely and removed immediately after matching. Results check exact image matches first, then category recognition and visual similarity.
              </span>
            </div>
            <button type="submit" disabled={loading || analyzingImage} className="btn-primary w-full py-3 sm:w-auto sm:px-8">
              <Sparkles className="h-4 w-4" />
              {analyzingImage ? 'Analyzing Image…' : loading ? 'Finding Matches…' : 'Find Similar Products'}
            </button>
          </div>
        </div>
      </form>

      {(loading || analyzingImage) && (
        <LoadingState message={stageMessage || (analyzingImage ? 'Identifying object & visual features…' : 'Ranking catalogue matches…')} />
      )}

      {!loading && !analyzingImage && result && (
        <section className="mt-8 space-y-4">
          {/* Status Banners */}
          {result.exactMatch ? (
            <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>
                Exact catalogue image match found! Showing the matched product first, followed by closest visual alternatives.
              </span>
            </div>
          ) : result.nearDuplicate ? (
            <div className="flex items-center gap-2 rounded-2xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm font-semibold text-cyan-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-cyan-600" />
              <span>
                Near-duplicate image match detected (resized, compressed, or slightly cropped copy). Showing the matched product first.
              </span>
            </div>
          ) : null}

          {/* Recognized object summary */}
          {(result.recognizedObject || result.inferredCategory) && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-ink-200 bg-white px-4 py-3 text-xs">
              <span className="font-bold uppercase tracking-wide text-ink-400">Recognized:</span>
              {result.recognizedObject && (
                <span className="badge bg-brand-50 text-brand-700 capitalize">{result.recognizedObject}</span>
              )}
              {result.inferredCategory && (
                <span className="badge bg-ink-100 text-ink-700">
                  Category: {categoryLabel(result.inferredCategory)}
                </span>
              )}
              {result.categoryConfidence > 0 && (
                <span className="badge bg-emerald-50 text-emerald-700">
                  Confidence {Math.round(result.categoryConfidence * 100)}%
                </span>
              )}
              {result.ambiguous && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800">
                  <AlertTriangle className="h-3 w-3" /> Ambiguous cues — refine text if needed
                </span>
              )}
            </div>
          )}

          {/* Disambiguation / gap notes */}
          {result.disambiguationNotes?.length > 0 && (
            <div className="space-y-1 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              {result.disambiguationNotes.map((n, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{n}</span>
                </div>
              ))}
            </div>
          )}

          {result.matches?.length === 0 ? (
            <div className="card p-8 text-center">
              <AlertTriangle className="mx-auto h-8 w-8 text-amber-500" />
              <h3 className="mt-3 font-display text-lg font-bold text-ink-900">
                {result.isOutOfCatalogue
                  ? 'No Close Match Found in Our Catalogue'
                  : result.confident
                  ? 'No Matching Products Found'
                  : 'Select a Category to Narrow Results'}
              </h3>
              <p className="mx-auto mt-2 max-w-xl text-sm text-ink-600">{result.message}</p>
              <div className="mx-auto mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                {QUICK_CAT_CHIPS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => applyManualCategory(cat)}
                    className="rounded-full border border-ink-200 bg-ink-50 px-3.5 py-1.5 text-xs font-semibold text-ink-700 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
                  >
                    {categoryLabel(cat)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-ink-900">
                    Top {result.matches.length} Visual Matches
                  </h2>
                  <p className="text-xs text-ink-500">
                    {result.inferredCategory && `Category: ${categoryLabel(result.inferredCategory)}`}
                    {result.appliedFilters?.maxPrice && ` · Under ₹${result.appliedFilters.maxPrice.toLocaleString('en-IN')}`}
                  </p>
                </div>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {result.matches.map((m) => (
                  <ProductCard
                    key={m.product.id}
                    product={m.product}
                    badgeText={tierBadgeText(m)}
                    reason={m.matchReasons?.join(' · ')}
                  />
                ))}
              </div>
              {result.disclaimer && (
                <p className="text-center text-[11px] text-ink-400">{result.disclaimer}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
