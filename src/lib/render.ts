// デザイン → 彫刻レイヤー（黒=彫る）を描画する。プレビュー・入稿PNG・自動チェックで同じ処理を使う
import { Design, FINISH, FONTS, ImageOpts, PX_PER_MM, Product, engravePixelSize, holeOf, safeArea, traceOutline } from "./design";
import { Mask, adjust, contentBox, despeckle, dilate, ditherMask, thresholdMask, toGray } from "./imaging";

export type Source = HTMLImageElement | ImageBitmap;

export type RenderMeta = {
  /** 実際に描いた文字の高さ（自動縮小後, mm）。文字なしはnull */
  textSizeMm: number | null;
  /** 画像部分のマスクと、元画像の実効解像度（px/mm） */
  image: { mask: Mask; x: number; y: number; srcPxPerMm: number } | null;
};

/** 画像を箱に収め、白黒化（または網点）したマスクを返す */
export function processImage(img: Source, opt: ImageOpts, boxW: number, boxH: number, pxPerMm: number) {
  // 1) 元画像を読み、余白を詰める
  const sw = img.width;
  const sh = img.height;
  let crop = { x: 0, y: 0, w: sw, h: sh };
  if (opt.autoTrim) {
    const probe = document.createElement("canvas");
    const s = Math.min(1, 400 / Math.max(sw, sh));
    probe.width = Math.max(1, Math.round(sw * s));
    probe.height = Math.max(1, Math.round(sh * s));
    const pc = probe.getContext("2d", { willReadFrequently: true })!;
    pc.drawImage(img, 0, 0, probe.width, probe.height);
    const g = adjust(toGray(pc.getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height), opt.brightness, opt.contrast);
    const b = contentBox(g);
    if (b) {
      const pad = 2;
      crop = {
        x: Math.max(0, (b.x - pad) / s),
        y: Math.max(0, (b.y - pad) / s),
        w: Math.min(sw, (b.w + pad * 2) / s),
        h: Math.min(sh, (b.h + pad * 2) / s),
      };
    }
  }

  // 2) 箱に収まる大きさで描く
  const fit = Math.min(boxW / crop.w, boxH / crop.h) * opt.scale;
  const w = Math.max(1, Math.round(crop.w * fit));
  const h = Math.max(1, Math.round(crop.h * fit));
  const tmp = document.createElement("canvas");
  tmp.width = w;
  tmp.height = h;
  const t = tmp.getContext("2d", { willReadFrequently: true })!;
  t.fillStyle = "#fff"; // 透明部分は「彫らない」
  t.fillRect(0, 0, w, h);
  t.imageSmoothingQuality = "high";
  t.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);

  // 3) 明るさ・コントラスト → 白黒化／網点 → ゴミ取り → 太らせ
  const g = adjust(toGray(t.getImageData(0, 0, w, h).data, w, h), opt.brightness, opt.contrast);
  let mask = opt.mode === "dither" ? ditherMask(g, opt.invert) : thresholdMask(g, opt.threshold, opt.invert);
  if (opt.despeckle && opt.mode !== "dither") mask = despeckle(mask, Math.max(2, Math.round((0.15 * pxPerMm) ** 2)));
  if (opt.thickenMm > 0) mask = dilate(mask, opt.thickenMm * pxPerMm);

  // 元画像1pxが何mmになるか → 実効解像度
  const srcPxPerMm = crop.w / (w / pxPerMm);
  return { mask, w, h, srcPxPerMm };
}

function maskToCanvas(m: Mask) {
  const c = document.createElement("canvas");
  c.width = m.w;
  c.height = m.h;
  const ctx = c.getContext("2d")!;
  const id = ctx.createImageData(m.w, m.h);
  for (let i = 0; i < m.data.length; i++) id.data[i * 4 + 3] = m.data[i] ? 255 : 0;
  ctx.putImageData(id, 0, 0);
  return c;
}

/** 彫刻レイヤー：透明背景に黒（彫る部分）＋メタ情報 */
export function renderEngraveLayer(p: Product, d: Design, img: Source | null, pxPerMm = PX_PER_MM) {
  const width = Math.round(p.width_mm * pxPerMm);
  const height = Math.round(p.height_mm * pxPerMm);
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  const k = pxPerMm;
  const area = safeArea(p);
  const meta: RenderMeta = { textSizeMm: null, image: null };

  const text = d.text.trim();
  const useImage = img && d.image;
  // 画像と文字の両方なら、上6割を画像・下4割を文字
  const imgBox = useImage ? { x: area.x, y: area.y, w: area.w, h: text ? area.h * 0.6 : area.h } : null;
  const textBox = text ? (useImage ? { x: area.x, y: area.y + area.h * 0.62, w: area.w, h: area.h * 0.38 } : area) : null;

  if (imgBox && img && d.image) {
    const r = processImage(img, d.image, imgBox.w * k, imgBox.h * k, k);
    const x = Math.round((imgBox.x + imgBox.w / 2) * k - r.w / 2);
    const y = Math.round((imgBox.y + imgBox.h / 2) * k - r.h / 2);
    ctx.drawImage(maskToCanvas(r.mask), x, y);
    meta.image = { mask: r.mask, x, y, srcPxPerMm: r.srcPxPerMm };
  }

  if (textBox) {
    const lines = text.split("\n");
    const family = FONTS[d.font].family;
    const weight = d.bold ? 700 : 400;
    let size = d.fontSizeMm * k;
    const lineGap = 1.25;
    const fits = () => {
      ctx.font = `${weight} ${size}px ${family}`;
      const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      return maxW <= textBox.w * k && size * lineGap * lines.length <= textBox.h * k;
    };
    while (!fits() && size > 1.2 * k) size *= 0.95;
    meta.textSizeMm = size / k;
    ctx.fillStyle = "#000";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const cx = (textBox.x + textBox.w / 2) * k;
    const total = size * lineGap * lines.length;
    const top = (textBox.y + textBox.h / 2) * k - total / 2;
    lines.forEach((l, i) => ctx.fillText(l, cx, top + size * lineGap * (i + 0.5)));
  }

  // 外形と吊り穴の外は必ず消す（彫りはみ出し防止）
  ctx.globalCompositeOperation = "destination-in";
  ctx.beginPath();
  traceOutline(ctx, p, k);
  ctx.fill();
  const h = holeOf(p);
  if (h) {
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.arc(h.cx * k, h.cy * k, (h.r + 0.6) * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";
  return { canvas: c, meta };
}

/** レイヤー全体（文字＋画像）のマスク */
export function layerMask(canvas: HTMLCanvasElement): Mask {
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const data = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < data.length; i++) data[i] = px[i * 4 + 3] > 127 ? 1 : 0;
  return { data, w: canvas.width, h: canvas.height };
}

/** 入稿用PNG：白背景に黒。サイズは engravePixelSize と一致 */
export async function layerToPng(p: Product, layer: HTMLCanvasElement) {
  const { width, height } = engravePixelSize(p);
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);
  // 中間調を残さない（レーザーは2値で扱う）
  ctx.drawImage(layer, 0, 0);
  const id = ctx.getImageData(0, 0, width, height);
  for (let i = 0; i < id.data.length; i += 4) {
    const v = id.data[i] < 128 ? 0 : 255;
    id.data[i] = id.data[i + 1] = id.data[i + 2] = v;
    id.data[i + 3] = 255;
  }
  ctx.putImageData(id, 0, 0);
  return await new Promise<Blob>((res, rej) =>
    out.toBlob((b) => (b ? res(b) : rej(new Error("PNGの生成に失敗しました"))), "image/png"),
  );
}

export async function renderEngravePng(p: Product, d: Design, img: Source | null) {
  return layerToPng(p, renderEngraveLayer(p, d, img, PX_PER_MM).canvas);
}

/** ステンレス風プレビュー。彫刻レイヤーは入稿と同じ解像度で作ったものを縮小表示する */
export function drawPreview(
  canvas: HTMLCanvasElement,
  p: Product,
  layer: HTMLCanvasElement,
  opts: { showSafeArea?: boolean; highlight?: Mask | null } = {},
) {
  const pad = 24;
  const cssW = canvas.clientWidth || 560;
  const k = (cssW - pad * 2) / p.width_mm; // px/mm（CSS px）
  const cssH = p.height_mm * k + pad * 2;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.translate(pad, pad);

  // 素材の地
  const f = FINISH[p.finish] ?? FINISH.stainless;
  const W = p.width_mm * k;
  const H = p.height_mm * k;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.22)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  traceOutline(ctx, p, k);
  const g = ctx.createLinearGradient(0, 0, W, H);
  f.base.forEach((c, i) => g.addColorStop([0, 0.35, 0.55, 1][i], c));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  traceOutline(ctx, p, k);
  ctx.clip();
  drawTexture(ctx, f.texture, W, H, p.id);
  if (p.shape === "wrap") {
    // 筒の丸みを表す陰影（展開図なので上下に）
    const v = ctx.createLinearGradient(0, 0, 0, H);
    v.addColorStop(0, "rgba(0,0,0,.18)");
    v.addColorStop(0.3, "rgba(255,255,255,.12)");
    v.addColorStop(0.7, "rgba(255,255,255,0)");
    v.addColorStop(1, "rgba(0,0,0,.18)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // 刻印（素材ごとの色）
  const tinted = document.createElement("canvas");
  tinted.width = layer.width;
  tinted.height = layer.height;
  const tctx = tinted.getContext("2d")!;
  tctx.drawImage(layer, 0, 0);
  tctx.globalCompositeOperation = "source-in";
  tctx.fillStyle = f.ink;
  tctx.fillRect(0, 0, tinted.width, tinted.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(tinted, 0, 0, W, H);

  // 消えてしまう細線などを赤で示す
  if (opts.highlight) {
    const hc = document.createElement("canvas");
    hc.width = opts.highlight.w;
    hc.height = opts.highlight.h;
    const hx = hc.getContext("2d")!;
    const id = hx.createImageData(hc.width, hc.height);
    for (let i = 0; i < opts.highlight.data.length; i++) {
      if (opts.highlight.data[i]) {
        id.data[i * 4] = 230;
        id.data[i * 4 + 1] = 40;
        id.data[i * 4 + 2] = 40;
        id.data[i * 4 + 3] = 255;
      }
    }
    hx.putImageData(id, 0, 0);
    ctx.drawImage(hc, 0, 0, W, H);
  }

  // 吊り穴
  const h = holeOf(p);
  if (h) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.arc(h.cx * k, h.cy * k, h.r * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(h.cx * k, h.cy * k, h.r * k, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,.25)";
  ctx.stroke();
  }

  if (opts.showSafeArea) {
    const a = safeArea(p);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = "rgba(37,99,235,.6)";
    ctx.strokeRect(a.x * k, a.y * k, a.w * k, a.h * k);
    ctx.setLineDash([]);
  }
}

/** 疑似乱数（品物ごとに同じ模様になるよう id から作る） */
function seeded(seed: string) {
  let x = 0;
  for (const c of seed) x = (x * 31 + c.charCodeAt(0)) | 0;
  return () => {
    x = (x * 1103515245 + 12345) | 0;
    return ((x >>> 16) & 0x7fff) / 0x7fff;
  };
}

function drawTexture(ctx: CanvasRenderingContext2D, t: "hairline" | "grain" | "speckle" | "none", W: number, H: number, seed: string) {
  const rnd = seeded(seed);
  if (t === "hairline") {
    ctx.globalAlpha = 0.08;
    for (let y = 0; y < H; y += 2) {
      ctx.fillStyle = y % 4 ? "#fff" : "#6b7280";
      ctx.fillRect(0, y, W, 1);
    }
  } else if (t === "grain") {
    ctx.globalAlpha = 0.14;
    ctx.strokeStyle = "#6b4423";
    for (let i = 0; i < Math.max(12, H / 3); i++) {
      const y0 = rnd() * H;
      ctx.lineWidth = 0.5 + rnd() * 1.2;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      for (let x = 0; x <= W; x += W / 8) ctx.lineTo(x, y0 + Math.sin(x / (W / 3) + i) * (2 + rnd() * 3));
      ctx.stroke();
    }
  } else if (t === "speckle") {
    ctx.globalAlpha = 0.18;
    for (let i = 0; i < (W * H) / 18; i++) {
      ctx.fillStyle = rnd() > 0.5 ? "#2b1a0c" : "#fff3e0";
      ctx.fillRect(rnd() * W, rnd() * H, 1 + rnd(), 1 + rnd());
    }
  }
  ctx.globalAlpha = 1;
}

/** アップロード画像を最大1600pxに縮小（転送量対策）。透過を残すためWebP（非対応ブラウザはPNG） */
export async function downscaleImage(file: Blob, max = 1600) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * s);
  c.height = Math.round(bmp.height * s);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("画像の変換に失敗しました"))), "image/webp", 0.9),
  );
  const scaled = await createImageBitmap(blob);
  return { blob, bitmap: scaled };
}
