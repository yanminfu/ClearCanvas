export type DetectedBox = { x: number; y: number; w: number; h: number; score: number };

type Comp = {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  edge: number;
  members: Comp[];
};

type Group = Comp & { members: Comp[] };

const RADIUS = 6;

export function detectWatermarkRegions(source: Uint8ClampedArray, width: number, height: number, options: { relaxed?: boolean } = {}): DetectedBox[] {
  const relaxed = options.relaxed === true;
  const maxGrad = relaxed ? 200 : 90;
  const maxDelta = relaxed ? 130 : 90;
  const maxStd = relaxed ? 60 : 46;
  const n = width * height;
  if (n < 400) return [];

  const luma = new Float32Array(n);
  const sat = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = source[p];
    const g = source[p + 1];
    const b = source[p + 2];
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[i] = Math.max(r, g, b) - Math.min(r, g, b);
  }

  const { mean, std } = localStats(luma, width, height, RADIUS);
  const grad = sobel(luma, width, height);
  const cand = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (grad[i] < 5 || grad[i] > maxGrad) continue;
    if (sat[i] > 72) continue;
    const d = Math.abs(luma[i] - mean[i]);
    if (d < 2.5 || d > maxDelta) continue;
    if (std[i] > maxStd) continue;
    if (luma[i] < 22 || luma[i] > 250) continue;
    cand[i] = 1;
  }

  const { comps, labels } = components(dilate(cand, width, height, 2), cand, width, height);
  const kept = comps.filter((c) => {
    const bw = c.x1 - c.x0 + 1;
    const bh = c.y1 - c.y0 + 1;
    if (bw < 8 || bh < 6) return false;
    if (bw * bh > n * 0.3) return false;
    if (c.edge < 10) return false;
    const density = c.edge / (bw * bh);
    if (density < 0.02 || density > 0.6) return false;
    const aspect = bw / bh;
    return aspect >= 0.12 && aspect <= 16;
  });
  kept.sort((a, b) => b.edge - a.edge);
  kept.length = Math.min(kept.length, 400);

  const groups = mergeGroups(kept, width);
  const boxes: DetectedBox[] = [];
  for (const group of groups) {
    const bw = group.x1 - group.x0 + 1;
    const bh = group.y1 - group.y0 + 1;
    if (bw < 12 || bh < 7) continue;
    if (bh > height * 0.22 || bw > width * 0.9) continue;
    if (bw * bh > n * 0.2) continue;
    const density = group.edge / (bw * bh);
    if (density < 0.02 || density > 0.55) continue;

    const runs = columnRuns(cand, width, group.x0, group.y0, bw, bh, Math.max(1, Math.round(bh * 0.08)));
    const members = group.members;
    const heights = members.map((m) => m.y1 - m.y0 + 1);
    const widths = members.map((m) => m.x1 - m.x0 + 1);
    const centers = members.map((m) => (m.y0 + m.y1) / 2);
    const aspects = members.map((m) => (m.x1 - m.x0 + 1) / (m.y1 - m.y0 + 1));
    const wideShare = aspects.filter((a) => a > 1.8).length / aspects.length;
    const heightCv = variation(heights);
    const widthCv = variation(widths);
    const centerCv = variation(centers) / (meanOf(heights) || 1);

    const medianHeight = median(heights);
    const medianCenter = median(centers);
    const inliers = members.filter(
      (_, i) => Math.abs(heights[i] - medianHeight) <= Math.max(2, 0.2 * medianHeight) && Math.abs(centers[i] - medianCenter) <= Math.max(2, 0.25 * medianHeight),
    ).length;
    const inlierShare = inliers / members.length;

    const alignedText = members.length >= 3 && runs >= 3 && wideShare <= 0.25 && density >= 0.09 && inlierShare >= 0.7 && widthCv < 0.85;
    const mergedText = members.length <= 2 && runs >= 4 && bw / bh >= 2 && density >= 0.18 && bh >= 16;
    if (!alignedText && !mergedText) continue;

    let score = Math.min(5, members.length) + (runs >= 4 ? 2 : 1);
    score += density >= 0.04 && density <= 0.35 ? 2 : 1;
    score += bh <= height * 0.1 ? 1 : 0;
    const cx = (group.x0 + group.x1) / 2 / width;
    const cy = (group.y0 + group.y1) / 2 / height;
    score += Math.min(cx, 1 - cx, cy, 1 - cy) < 0.22 ? 1 : 0;
    if (score < 5) continue;

    boxes.push({ x: group.x0, y: group.y0, w: bw, h: bh, score });
  }

  boxes.sort((a, b) => b.score - a.score);
  return boxes.slice(0, 8);
}

function localStats(L: Float32Array, w: number, h: number, r: number) {
  const iw = w + 1;
  const sum = new Float64Array(iw * (h + 1));
  const sum2 = new Float64Array(iw * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    let row2 = 0;
    const base = (y + 1) * iw;
    const above = base - iw;
    for (let x = 0; x < w; x++) {
      const v = L[y * w + x];
      row += v;
      row2 += v * v;
      sum[base + x + 1] = sum[above + x + 1] + row;
      sum2[base + x + 1] = sum2[above + x + 1] + row2;
    }
  }
  const mean = new Float32Array(w * h);
  const std = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      const count = (y1 - y0 + 1) * (x1 - x0 + 1);
      const s = rectSum(sum, iw, x0, y0, x1, y1);
      const s2 = rectSum(sum2, iw, x0, y0, x1, y1);
      const m = s / count;
      mean[y * w + x] = m;
      std[y * w + x] = Math.sqrt(Math.max(0, s2 / count - m * m));
    }
  }
  return { mean, std };
}

function rectSum(prefix: Float64Array, iw: number, x0: number, y0: number, x1: number, y1: number) {
  return (
    prefix[(y1 + 1) * iw + x1 + 1] -
    prefix[y0 * iw + x1 + 1] -
    prefix[(y1 + 1) * iw + x0] +
    prefix[y0 * iw + x0]
  );
}

function sobel(L: Float32Array, w: number, h: number) {
  const g = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const tl = L[i - w - 1];
      const t = L[i - w];
      const tr = L[i - w + 1];
      const l = L[i - 1];
      const r = L[i + 1];
      const bl = L[i + w - 1];
      const b = L[i + w];
      const br = L[i + w + 1];
      const gx = tr + 2 * r + br - tl - 2 * l - bl;
      const gy = bl + 2 * b + br - tl - 2 * t - tr;
      g[i] = Math.sqrt(gx * gx + gy * gy) / 4;
    }
  }
  return g;
}

function dilate(mask: Uint8Array, w: number, h: number, r: number) {
  const tmp = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) tmp[y * w + xx] = 1;
    }
  }
  const out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!tmp[y * w + x]) continue;
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(h - 1, y + r);
      for (let yy = y0; yy <= y1; yy++) out[yy * w + x] = 1;
    }
  }
  return out;
}

function components(dil: Uint8Array, cand: Uint8Array, w: number, h: number) {
  const n = w * h;
  const labels = new Int32Array(n);
  const stack = new Int32Array(n);
  const comps: Comp[] = [];
  let next = 1;
  for (let i = 0; i < n; i++) {
    if (!dil[i] || labels[i]) continue;
    const label = next++;
    labels[i] = label;
    let sp = 0;
    stack[sp++] = i;
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    let edge = 0;
    while (sp) {
      const p = stack[--sp];
      const x = p % w;
      const y = (p - x) / w;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (cand[p]) edge++;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const q = ny * w + nx;
          if (dil[q] && !labels[q]) {
            labels[q] = label;
            stack[sp++] = q;
          }
        }
      }
    }
    const comp: Comp = { x0, y0, x1, y1, edge, members: [] };
    comp.members = [comp];
    comps.push(comp);
  }
  return { comps, labels };
}

function mergeGroups(input: Comp[], width: number) {
  const list: Group[] = input.map((c) => ({ ...c, members: c.members }));
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 2000) {
    changed = false;
    outer: for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const aHeight = a.y1 - a.y0 + 1;
        const bHeight = b.y1 - b.y0 + 1;
        const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
        if (overlap < 0.55 * Math.min(aHeight, bHeight)) continue;
        if (Math.max(aHeight, bHeight) / Math.min(aHeight, bHeight) > 2.2) continue;
        const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
        if (gap > Math.max(6, 0.9 * Math.max(aHeight, bHeight))) continue;
        const mergedWidth = Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0) + 1;
        if (mergedWidth > width * 0.92) continue;
        list[i] = {
          x0: Math.min(a.x0, b.x0),
          y0: Math.min(a.y0, b.y0),
          x1: Math.max(a.x1, b.x1),
          y1: Math.max(a.y1, b.y1),
          edge: a.edge + b.edge,
          members: [...a.members, ...b.members],
        };
        list.splice(j, 1);
        changed = true;
        break outer;
      }
    }
  }
  return list;
}

function columnRuns(mask: Uint8Array, width: number, x0: number, y0: number, bw: number, bh: number, gap: number) {
  let runs = 0;
  let lastActive = -Infinity;
  for (let x = 0; x < bw; x++) {
    let active = false;
    for (let y = 0; y < bh; y++) {
      if (mask[(y0 + y) * width + x0 + x]) {
        active = true;
        break;
      }
    }
    if (active) {
      if (runs === 0 || x - lastActive > gap + 1) runs++;
      lastActive = x;
    }
  }
  return runs;
}

function meanOf(values: number[]) {
  return values.reduce((s, v) => s + v, 0) / (values.length || 1);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function variation(values: number[]) {
  const m = meanOf(values);
  if (!m) return 1;
  const variance = values.reduce((s, v) => s + (v - m) * (v - m), 0) / values.length;
  return Math.sqrt(variance) / m;
}

export const __debug = { localStats, sobel, dilate, components, mergeGroups, columnRuns, meanOf, variation };
