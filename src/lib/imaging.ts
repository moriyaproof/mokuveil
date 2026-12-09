// 画像処理（ルールベース）。ブラウザでもNodeでも動くよう、純粋な配列演算だけで書く
// mask: 1=彫る, 0=彫らない（Uint8Array, 行優先）

export type Gray = { data: Float32Array; w: number; h: number };
export type Mask = { data: Uint8Array; w: number; h: number };

/** RGBA → 輝度（透明は白扱い＝彫らない） */
export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Gray {
  const data = new Float32Array(w * h);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) {
    const a = rgba[i + 3] / 255;
    const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
    data[j] = lum * a + 255 * (1 - a);
  }
  return { data, w, h };
}

/** 明るさ・コントラスト（-100〜100） */
export function adjust(g: Gray, brightness: number, contrast: number): Gray {
  if (!brightness && !contrast) return g;
  const c = contrast / 100;
  const factor = c >= 0 ? 1 + c * 3 : 1 + c; // 上げる方向は強めに効かせる
  const b = brightness * 1.28;
  const out = new Float32Array(g.data.length);
  for (let i = 0; i < out.length; i++) {
    out[i] = Math.min(255, Math.max(0, (g.data[i] - 128) * factor + 128 + b));
  }
  return { data: out, w: g.w, h: g.h };
}

/** 白っぽい余白を除いた範囲。全部白ならnull */
export function contentBox(g: Gray, whiteLevel = 240) {
  let x0 = g.w, y0 = g.h, x1 = -1, y1 = -1;
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.data[y * g.w + x] < whiteLevel) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

export function thresholdMask(g: Gray, threshold: number, invert: boolean): Mask {
  const data = new Uint8Array(g.data.length);
  for (let i = 0; i < data.length; i++) {
    const dark = g.data[i] < threshold;
    data[i] = (invert ? !dark : dark) ? 1 : 0;
  }
  return { data, w: g.w, h: g.h };
}

/** Floyd–Steinberg 誤差拡散（写真向け網点） */
export function ditherMask(g: Gray, invert: boolean): Mask {
  const { w, h } = g;
  const buf = Float32Array.from(g.data, (v) => (invert ? 255 - v : v));
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const old = buf[i];
      const val = old < 128 ? 0 : 255;
      data[i] = val === 0 ? 1 : 0;
      const err = old - val;
      if (x + 1 < w) buf[i + 1] += (err * 7) / 16;
      if (y + 1 < h) {
        if (x > 0) buf[i + w - 1] += (err * 3) / 16;
        buf[i + w] += (err * 5) / 16;
        if (x + 1 < w) buf[i + w + 1] += err / 16;
      }
    }
  }
  return { data, w, h };
}

/** 連結成分（4近傍）のラベリング。各成分の面積を返す */
export function components(m: Mask) {
  const { w, h, data } = m;
  const label = new Int32Array(w * h).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let s = 0; s < data.length; s++) {
    if (!data[s] || label[s] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    stack.push(s);
    label[s] = id;
    while (stack.length) {
      const i = stack.pop()!;
      n++;
      const x = i % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of nb) {
        if (j >= 0 && j < data.length && data[j] && label[j] < 0) {
          label[j] = id;
          stack.push(j);
        }
      }
    }
    sizes.push(n);
  }
  return { label, sizes };
}

/** 面積 minArea 未満の点を消す */
export function despeckle(m: Mask, minArea: number): Mask {
  const { label, sizes } = components(m);
  const data = new Uint8Array(m.data.length);
  for (let i = 0; i < data.length; i++) data[i] = m.data[i] && sizes[label[i]] >= minArea ? 1 : 0;
  return { data, w: m.w, h: m.h };
}

/** 円形の構造要素で膨張（線を太らせる） */
export function dilate(m: Mask, r: number): Mask {
  if (r <= 0) return m;
  const { w, h } = m;
  const offs: [number, number][] = [];
  const rr = Math.ceil(r);
  for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= r * r + 0.01) offs.push([dx, dy]);
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m.data[y * w + x]) continue;
      for (const [dx, dy] of offs) {
        const xx = x + dx, yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) data[yy * w + xx] = 1;
      }
    }
  }
  return { data, w, h };
}

/** 3×3で収縮 → 膨張（幅2px以下の線・点が消える） */
export function open3(m: Mask): Mask {
  const { w, h } = m;
  const er = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let all = 1;
      for (let dy = -1; dy <= 1 && all; dy++) for (let dx = -1; dx <= 1; dx++) if (!m.data[(y + dy) * w + x + dx]) { all = 0; break; }
      er[y * w + x] = all;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (!er[y * w + x]) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) out[(y + dy) * w + x + dx] = 1;
    }
  }
  return { data: out, w, h };
}

export function coverage(m: Mask) {
  let n = 0;
  for (let i = 0; i < m.data.length; i++) n += m.data[i];
  return n / m.data.length;
}

/** 輝度の分布：パーセンタイルと中間調の割合 */
export function grayStats(g: Gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < g.data.length; i++) hist[Math.round(g.data[i])]++;
  const total = g.data.length;
  const pct = (p: number) => {
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= total * p) return v;
    }
    return 255;
  };
  let mid = 0;
  for (let v = 40; v <= 215; v++) mid += hist[v];
  let mean = 0;
  let entropy = 0; // 濃淡の多様さ（bit）。2色の図形は約1、写真は5以上
  for (let v = 0; v < 256; v++) {
    mean += v * hist[v];
    if (hist[v]) {
      const q = hist[v] / total;
      entropy -= q * Math.log2(q);
    }
  }
  return { p5: pct(0.05), p95: pct(0.95), midRatio: mid / total, mean: mean / total, entropy };
}

/** ラプラシアンの分散（大きいほどくっきり） */
export function sharpness(g: Gray) {
  const { w, h, data } = g;
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const lap = data[i - 1] + data[i + 1] + data[i - w] + data[i + w] - 4 * data[i];
      sum += lap;
      sum2 += lap * lap;
      n++;
    }
  }
  if (!n) return 0;
  const m = sum / n;
  return sum2 / n - m * m;
}
