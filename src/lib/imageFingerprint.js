// High-Precision Perceptual Image Fingerprint Extractor (v3)
// Runs 100% client-side with EXIF orientation correction and aspect-ratio preservation:
//   - sha256      (exact raw byte hash — 100% match on identical downloaded files)
//   - dHash       (256-bit aspect-preserved letterboxed gradient hash, 64 hex chars)
//   - aHash       (64-bit structural luminance hash, resilient to heavy JPEG recompression)
//   - cropDHash   (64-bit center 78% crop hash — detects slightly cropped / bordered screenshots)
//   - thumbGray   (16x16 aspect-preserved grayscale pixels for L1 & Pearson correlation)
//   - fgThumbGray (12x12 center-crop grayscale for cluttered-background/crop resilience)
//   - colorGrid   (3x3 spatial RGB layout, 27 floats)
//   - colorHist   (18-bin Hue/Luminance histogram)
//   - dominantRgb, colorName, brightness, saturation, edgeDensity, aspectRatio, fgAspectRatio

export const FINGERPRINT_VERSION = 3;
export const PREPROCESSING_VERSION = 3;

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return { h, s, l };
}

function classifyColorName(r, g, b) {
  const { h, s, l } = rgbToHsl(r, g, b);
  if (l < 0.18) return 'black';
  if (l > 0.84 && s < 0.18) return 'white';
  if (s < 0.14) return l > 0.6 ? 'silver' : 'grey';
  if (h < 18 || h >= 342) return 'red';
  if (h < 45) return l < 0.42 ? 'brown' : 'orange';
  if (h < 72) return 'yellow';
  if (h < 165) return 'green';
  if (h < 250) return 'blue';
  if (h < 305) return 'purple';
  return 'pink';
}

async function computeSha256Hex(blob) {
  try {
    if (!blob || !window.crypto?.subtle) return '';
    const buf = await blob.arrayBuffer();
    const digest = await window.crypto.subtle.digest('SHA-256', buf);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

// Draw image preserving aspect ratio onto a clean white letterboxed canvas
function drawLetterboxed(ctx, drawable, srcW, srcH, dstW, dstH, cropFraction = 1.0) {
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, dstW, dstH);
  const sx = srcW * (1 - cropFraction) * 0.5;
  const sy = srcH * (1 - cropFraction) * 0.5;
  const sw = Math.max(1, srcW * cropFraction);
  const sh = Math.max(1, srcH * cropFraction);
  const scale = Math.min(dstW / sw, dstH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = (dstW - dw) / 2;
  const dy = (dstH - dh) / 2;
  ctx.drawImage(drawable, sx, sy, sw, sh, dx, dy, dw, dh);
}

function bitsToHex(bits) {
  let hex = '';
  for (let i = 0; i < bits.length; i += 4) {
    hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
  }
  return hex;
}

function computeDHash(drawable, srcW, srcH, gridW = 17, gridH = 16, cropFraction = 1.0) {
  const c = document.createElement('canvas');
  c.width = gridW;
  c.height = gridH;
  const ctx = c.getContext('2d');
  drawLetterboxed(ctx, drawable, srcW, srcH, gridW, gridH, cropFraction);
  const { data } = ctx.getImageData(0, 0, gridW, gridH);

  let bits = '';
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW - 1; x++) {
      const i1 = (y * gridW + x) * 4;
      const i2 = (y * gridW + (x + 1)) * 4;
      const g1 = data[i1] * 0.299 + data[i1 + 1] * 0.587 + data[i1 + 2] * 0.114;
      const g2 = data[i2] * 0.299 + data[i2 + 1] * 0.587 + data[i2 + 2] * 0.114;
      bits += g1 < g2 ? '1' : '0';
    }
  }
  return bitsToHex(bits);
}

function computeAHash64(drawable, srcW, srcH) {
  const s = 8;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  drawLetterboxed(ctx, drawable, srcW, srcH, s, s, 1.0);
  const { data } = ctx.getImageData(0, 0, s, s);
  const grays = [];
  let sum = 0;
  for (let i = 0; i < s * s; i++) {
    const idx = i * 4;
    const g = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
    grays.push(g);
    sum += g;
  }
  const avg = sum / grays.length;
  let bits = '';
  for (let i = 0; i < grays.length; i++) bits += grays[i] >= avg ? '1' : '0';
  return bitsToHex(bits);
}

function computeThumbGray(drawable, srcW, srcH, size = 16, cropFraction = 1.0) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawLetterboxed(ctx, drawable, srcW, srcH, size, size, cropFraction);
  const { data } = ctx.getImageData(0, 0, size, size);
  const out = [];
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    out.push(Math.round(data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114));
  }
  return out;
}

function computeGridHistAndFg(drawable, srcW, srcH) {
  const size = 48;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawLetterboxed(ctx, drawable, srcW, srcH, size, size, 1.0);
  const { data } = ctx.getImageData(0, 0, size, size);

  const grid = Array.from({ length: 9 }, () => [0, 0, 0, 0]);
  const hist = new Array(18).fill(0);

  const corners = [0, (size - 1) * 4, (size - 1) * size * 4, ((size - 1) * size + (size - 1)) * 4];
  let bgR = 0, bgG = 0, bgB = 0;
  for (const idx of corners) {
    bgR += data[idx]; bgG += data[idx + 1]; bgB += data[idx + 2];
  }
  bgR /= 4; bgG /= 4; bgB /= 4;

  let fgR = 0, fgG = 0, fgB = 0, fgSat = 0, fgBright = 0, fgCount = 0;
  let allR = 0, allG = 0, allB = 0;
  let minX = size, minY = size, maxX = 0, maxY = 0;
  let edges = 0;
  const cell = size / 3;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = data[idx], g = data[idx + 1], b = data[idx + 2];
      const gi = Math.min(2, Math.floor(y / cell)) * 3 + Math.min(2, Math.floor(x / cell));
      grid[gi][0] += r; grid[gi][1] += g; grid[gi][2] += b; grid[gi][3] += 1;

      const { h, s, l } = rgbToHsl(r, g, b);
      if (s > 0.16 && l > 0.1 && l < 0.92) hist[Math.min(11, Math.floor(h / 30))] += 1;
      else hist[12 + Math.min(5, Math.floor(l * 6))] += 1;

      allR += r; allG += g; allB += b;
      const distBg = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
      const isBorder = x < 2 || x >= size - 2 || y < 2 || y >= size - 2;
      if (distBg >= 24 && !isBorder) {
        fgR += r; fgG += g; fgB += b; fgSat += s; fgBright += l; fgCount += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }

      if (x + 1 < size && y + 1 < size) {
        const right = idx + 4;
        const down = idx + size * 4;
        const gx = Math.abs(r - data[right]) + Math.abs(g - data[right + 1]) + Math.abs(b - data[right + 2]);
        const gy = Math.abs(r - data[down]) + Math.abs(g - data[down + 1]) + Math.abs(b - data[down + 2]);
        if (gx + gy > 90) edges += 1;
      }
    }
  }

  const totalPx = size * size;
  const colorGrid = [];
  for (let i = 0; i < 9; i++) {
    const cnt = Math.max(1, grid[i][3]);
    colorGrid.push(
      Number((grid[i][0] / cnt / 255).toFixed(3)),
      Number((grid[i][1] / cnt / 255).toFixed(3)),
      Number((grid[i][2] / cnt / 255).toFixed(3))
    );
  }
  const colorHist = hist.map((v) => Number((v / totalPx).toFixed(4)));
  const domR = fgCount > totalPx * 0.05 ? Math.round(fgR / fgCount) : Math.round(allR / totalPx);
  const domG = fgCount > totalPx * 0.05 ? Math.round(fgG / fgCount) : Math.round(allG / totalPx);
  const domB = fgCount > totalPx * 0.05 ? Math.round(fgB / fgCount) : Math.round(allB / totalPx);
  const eff = Math.max(1, fgCount);

  const fgW = maxX > minX ? maxX - minX + 1 : size;
  const fgH = maxY > minY ? maxY - minY + 1 : size;

  return {
    colorGrid,
    colorHist,
    dominantRgb: [domR, domG, domB],
    colorName: classifyColorName(domR, domG, domB),
    brightness: Number((fgBright / eff).toFixed(3)),
    saturation: Number((fgSat / eff).toFixed(3)),
    edgeDensity: Number(Math.min(1, edges / (totalPx * 0.6)).toFixed(3)),
    fgAspectRatio: Number((fgW / Math.max(1, fgH)).toFixed(2)),
  };
}

async function decodeWithOrientation(blobOrUrl) {
  const isBlob = blobOrUrl instanceof Blob || blobOrUrl instanceof File;
  if (isBlob && typeof window.createImageBitmap === 'function') {
    try {
      const bmp = await window.createImageBitmap(blobOrUrl, { imageOrientation: 'from-image' });
      return {
        drawable: bmp,
        width: bmp.width || 4,
        height: bmp.height || 3,
        cleanup: () => bmp.close?.(),
      };
    } catch {
      // fall through
    }
  }
  const objUrl = isBlob ? URL.createObjectURL(blobOrUrl) : null;
  const src = objUrl || String(blobOrUrl);
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    if (!isBlob && !src.startsWith('data:') && !src.startsWith('/')) el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image load failed'));
    el.src = src;
  });
  if (img.decode) {
    try { await img.decode(); } catch { /* ignore */ }
  }
  return {
    drawable: img,
    width: img.naturalWidth || img.width || 4,
    height: img.naturalHeight || img.height || 3,
    cleanup: () => { if (objUrl) URL.revokeObjectURL(objUrl); },
  };
}

export async function computeImageFingerprint(blobOrUrl) {
  if (!blobOrUrl) return null;
  const isBlob = blobOrUrl instanceof Blob || blobOrUrl instanceof File;
  const sha256 = isBlob ? await computeSha256Hex(blobOrUrl) : '';
  let decoded = null;

  try {
    decoded = await decodeWithOrientation(blobOrUrl);
    const { drawable, width, height } = decoded;

    const dHash = computeDHash(drawable, width, height, 17, 16, 1.0); // 256-bit full aspect-preserved
    const aHash = computeAHash64(drawable, width, height); // 64-bit luminance structure
    const cropDHash = computeDHash(drawable, width, height, 9, 8, 0.78); // 64-bit center-crop resilient
    const thumbGray = computeThumbGray(drawable, width, height, 16, 1.0);
    const fgThumbGray = computeThumbGray(drawable, width, height, 12, 0.78);
    const visual = computeGridHistAndFg(drawable, width, height);
    const aspectRatio = Number((width / Math.max(1, height)).toFixed(2));

    return {
      v: FINGERPRINT_VERSION,
      preprocessingVersion: PREPROCESSING_VERSION,
      sha256,
      dHash,
      aHash,
      cropDHash,
      thumbGray,
      fgThumbGray,
      ...visual,
      aspectRatio,
      width,
      height,
    };
  } catch {
    return null;
  } finally {
    decoded?.cleanup?.();
  }
}
