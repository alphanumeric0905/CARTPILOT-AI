// Upgraded browser-side visual feature extractor using HTML5 Canvas.
// Samples corners for smart background detection so white products (sneakers, shirts, earbuds)
// are NOT accidentally discarded, and computes RGB, hue bucket, saturation, brightness,
// edge density, and aspect ratio.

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
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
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

export function extractImageFeatures(fileOrUrl) {
  return new Promise((resolve) => {
    if (!fileOrUrl) return resolve(null);
    const isFile = typeof fileOrUrl !== 'string';
    const url = isFile ? URL.createObjectURL(fileOrUrl) : fileOrUrl;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // Estimate background color from the 4 corners
        const corners = [
          0,
          (size - 1) * 4,
          ((size - 1) * size) * 4,
          ((size - 1) * size + (size - 1)) * 4,
        ];
        let bgR = 0;
        let bgG = 0;
        let bgB = 0;
        for (const c of corners) {
          bgR += data[c];
          bgG += data[c + 1];
          bgB += data[c + 2];
        }
        bgR /= 4;
        bgG /= 4;
        bgB /= 4;

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let satSum = 0;
        let brightSum = 0;
        let count = 0;
        let allRSum = 0;
        let allGSum = 0;
        let allBSum = 0;
        const grays = new Float32Array(size * size);

        for (let i = 0; i < size * size; i++) {
          const idx = i * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          const a = data[idx + 3];
          const bright = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          grays[i] = bright;
          allRSum += r;
          allGSum += g;
          allBSum += b;

          const x = i % size;
          const y = Math.floor(i / size);
          const inBorder = x < 4 || x > size - 5 || y < 4 || y > size - 5;
          const distBg = Math.sqrt((r - bgR) ** 2 + (g - bgG) ** 2 + (b - bgB) ** 2);
          const isBg = a < 20 || (distBg < 24 && (inBorder || x < 10 || x > size - 11));

          if (!isBg) {
            const max = Math.max(r, g, b) / 255;
            const min = Math.min(r, g, b) / 255;
            rSum += r;
            gSum += g;
            bSum += b;
            satSum += max === 0 ? 0 : (max - min) / max;
            brightSum += bright;
            count += 1;
          }
        }

        const totalPx = size * size;
        const domR = count > totalPx * 0.04 ? Math.round(rSum / count) : Math.round(allRSum / totalPx);
        const domG = count > totalPx * 0.04 ? Math.round(gSum / count) : Math.round(allGSum / totalPx);
        const domB = count > totalPx * 0.04 ? Math.round(bSum / count) : Math.round(allBSum / totalPx);
        const effCount = Math.max(1, count);

        // Edge density using gradient magnitude
        let edgeSum = 0;
        for (let y = 1; y < size - 1; y++) {
          for (let x = 1; x < size - 1; x++) {
            const gx = Math.abs(grays[y * size + (x + 1)] - grays[y * size + (x - 1)]);
            const gy = Math.abs(grays[(y + 1) * size + x] - grays[(y - 1) * size + x]);
            edgeSum += Math.min(1, gx + gy);
          }
        }
        const edgeDensity = Math.min(1, (edgeSum / ((size - 2) * (size - 2))) * 3.8);
        const aspectRatio = Number(((img.naturalWidth || 4) / (img.naturalHeight || 3)).toFixed(2));
        const colorName = classifyColorName(domR, domG, domB);

        if (isFile) URL.revokeObjectURL(url);
        resolve({
          dominantRgb: [domR, domG, domB],
          colorName,
          brightness: Number((brightSum / effCount).toFixed(3)),
          saturation: Number((satSum / effCount).toFixed(3)),
          aspectRatio,
          edgeDensity: Number(edgeDensity.toFixed(3)),
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      } catch {
        if (isFile) URL.revokeObjectURL(url);
        resolve(null);
      }
    };
    img.onerror = () => {
      if (isFile) URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}
