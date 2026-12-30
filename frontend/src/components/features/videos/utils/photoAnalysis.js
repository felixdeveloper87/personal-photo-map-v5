// Measure an RGB thumbnail, keeping only coarse colour blocks for comparisons.
export function measurePhoto({ data, width, height }) {
  const pixels = width * height;
  const gray = new Float32Array(pixels);
  const blocks = new Float32Array(8 * 8 * 3);
  const counts = new Uint32Array(64);
  let total = 0, clipped = 0;
  for (let i = 0; i < pixels; i++) {
    const y = Math.floor(i / width);
    const cell = Math.floor(y * 8 / height) * 8 + Math.floor(i % width * 8 / width);
    counts[cell]++;
    for (let c = 0; c < 3; c++) blocks[cell * 3 + c] += data[i * 4 + c];
    const luma = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
    gray[i] = luma;
    total += luma;
    if (luma < 10 || luma > 245) clipped++;
  }
  for (let i = 0; i < blocks.length; i++) blocks[i] /= counts[Math.floor(i / 3)] || 1;

  let detail = 0, weight = 0, xSum = 0, ySum = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge = Math.abs(4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - width] - gray[i + width]);
      detail += Math.min(edge, 80);
      const w = Math.max(0, edge - 6);
      weight += w;
      xSum += x * w;
      ySum += y * w;
    }
  }
  const exposure = 1 - Math.abs(total / pixels - 128) / 128;
  return {
    quality: 0.5 * Math.min(1, detail / pixels / 14) + 0.3 * exposure + 0.2 * (1 - clipped / pixels),
    blocks, aspect: width / height,
    focus: weight ? { x: xSum / weight / width, y: ySum / weight / height } : { x: 0.5, y: 0.5 },
  };
}

export function faceBounds(detections, width, height) {
  if (!detections.length) return null;
  let left = 1, right = 0, top = 1, bottom = 0;
  for (const { boundingBox: box } of detections) {
    left = Math.min(left, (box.originX - box.width * 0.22) / width);
    right = Math.max(right, (box.originX + box.width * 1.22) / width);
    top = Math.min(top, (box.originY - box.height * 0.55) / height);
    bottom = Math.max(bottom, (box.originY + box.height * 1.25) / height);
  }
  return { left: Math.max(0, left), right: Math.min(1, right), top: Math.max(0, top), bottom: Math.min(1, bottom) };
}

function similarity(a, b) {
  if (!a?.blocks || !b?.blocks) return 0;
  let difference = 0;
  for (let i = 0; i < a.blocks.length; i++) difference += Math.abs(a.blocks[i] - b.blocks[i]);
  const distance = difference / a.blocks.length;
  if (!a.vector || !b.vector) return distance < 4 ? 1 : Math.max(0, 0.85 - distance / 75);
  let cosine = 0;
  for (let i = 0; i < a.vector.length; i++) cosine += a.vector[i] * b.vector[i];
  // Require agreement between the scene and its layout to remove a near duplicate.
  if (distance < 15 && cosine > 0.94) return 1;
  return Math.min(0.94, Math.max(0, cosine));
}

export function chapterChange(a, b) {
  return !!(a && b && ((a.year && b.year && Number(a.year) !== Number(b.year)) ||
    (a.countryId && b.countryId && a.countryId !== b.countryId)));
}

// Rank within chronological windows so a single picturesque day cannot dominate a trip.
export function highlights(photos, limit) {
  const ranked = photos.map((photo, index) => ({
    photo, index, score: (photo.analysis?.quality ?? 0.45) + (photo.analysis?.faces ? 0.08 : 0),
  }));
  const unique = [];
  for (const item of ranked.sort((a, b) => b.score - a.score)) {
    if (!unique.some(other => !chapterChange(item.photo, other.photo) &&
      similarity(item.photo.analysis, other.photo.analysis) === 1)) unique.push(item);
  }
  unique.sort((a, b) => a.index - b.index);
  if (unique.length <= limit) return unique.map(({ photo }) => photo);
  const selected = [];
  const chapters = new Set();
  for (let i = 0; i < limit; i++) {
    const window = unique.slice(Math.floor(i * unique.length / limit), Math.floor((i + 1) * unique.length / limit));
    let best, high = -Infinity;
    for (const item of window) {
      const { photo } = item;
      const key = [photo.year, photo.countryId].join('/');
      const repeated = Math.max(0, ...selected.map(prev => similarity(prev.analysis, photo.analysis)));
      const scenic = !photo.analysis?.faces && photo.analysis?.aspect > 1;
      const score = item.score + (chapters.has(key) ? 0 : 0.22) - repeated * 0.38 +
        (scenic && (i === 0 || i === limit - 1) ? 0.22 : 0);
      if (score > high) {
        high = score;
        best = photo;
      }
    }
    selected.push(best);
    chapters.add([best.year, best.countryId].join('/'));
  }
  return selected;
}
