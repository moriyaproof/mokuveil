// 入稿データの自動チェック（ルールベース）。各指摘に「お客様が自分で直せる手段」を付ける
import { Design, ImageOpts, PX_PER_MM, Product, safeArea } from "./design";
import { Gray, Mask, adjust, components, grayStats, open3, sharpness, toGray } from "./imaging";
import type { RenderMeta } from "./render";

export type Level = "ok" | "info" | "warn" | "ng";
export type FixKey =
  | "auto_contrast"
  | "photo_mode"
  | "logo_mode"
  | "thicken"
  | "despeckle"
  | "invert"
  | "smaller_image"
  | "reupload"
  | "fewer_text";

export type Issue = {
  code: string;
  level: Exclude<Level, "ok">;
  title: string;
  detail: string;
  fixes: FixKey[];
};

export type PreflightReport = {
  version: 1;
  level: Level;
  issues: Issue[];
  metrics: Record<string, number | null>;
};

export const FIX_LABEL: Record<FixKey, string> = {
  auto_contrast: "明るさを自動補正",
  photo_mode: "写真風（網点）にする",
  logo_mode: "くっきり（白黒）にする",
  thicken: "線を太くする",
  despeckle: "細かい点を消す",
  invert: "白黒を反転",
  smaller_image: "画像を小さくする",
  reupload: "別の画像に差し替える",
  fewer_text: "文字を減らす・大きくする",
};

/** 基準値（実機で彫り比べて調整する） */
export const RULES = {
  resNg: 4, // 元画像の実効解像度 px/mm
  resWarn: 8,
  sharpWarn: 25, // ラプラシアン分散（写真のみ）
  contrastWarn: 80, // p95-p5
  photoMid: 0.45, // 中間調の割合がこれ以上、かつ
  photoEntropy: 4.5, // 濃淡の多様さがこれ以上なら写真とみなす
  lineArtMid: 0.15,
  emptyCoverage: 0.002,
  heavyCoverage: 0.6, // 刻印範囲に対する黒の割合
  thinLostRatio: 0.05, // 細すぎて消える画素の割合
  thinLostMin: 60,
  speckMaxArea: 9, // px（20px/mm で 0.15mm角）
  speckCount: 30,
  textNg: 1.5, // mm
  textWarn: 2.5,
};

/** 元画像の分析（512px程度に縮小して計算） */
export type SourceInfo = { gray: Gray; width: number; height: number };

export function analyzeSource(img: ImageBitmap | HTMLImageElement): SourceInfo {
  const s = Math.min(1, 512 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * s));
  c.height = Math.max(1, Math.round(img.height * s));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return { gray: toGray(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height), width: img.width, height: img.height };
}

/** 「明るさを自動補正」で入れる値 */
export function autoContrast(src: SourceInfo): Partial<ImageOpts> {
  const st = grayStats(src.gray);
  const range = Math.max(10, st.p95 - st.p5);
  const f = Math.min(4, 200 / range);
  const contrast = f >= 1 ? Math.min(100, ((f - 1) / 3) * 100) : Math.max(-100, (f - 1) * 100);
  const mid = (st.p5 + st.p95) / 2;
  const brightness = Math.max(-100, Math.min(100, (-(mid - 128) * f) / 1.28));
  return { contrast: Math.round(contrast), brightness: Math.round(brightness), threshold: 128 };
}

export function runPreflight(
  p: Product,
  d: Design,
  src: SourceInfo | null,
  layer: Mask,
  meta: RenderMeta,
): { report: PreflightReport; thinHighlight: Mask | null } {
  const issues: Issue[] = [];
  const metrics: Record<string, number | null> = {};
  const add = (i: Issue) => issues.push(i);
  let thinHighlight: Mask | null = null;

  // ---- 画像 ----
  if (src && d.image && meta.image) {
    const opt = d.image;
    const g = adjust(src.gray, opt.brightness, opt.contrast);
    const st = grayStats(g);
    metrics.srcPxPerMm = round(meta.image.srcPxPerMm);
    metrics.contrastRange = st.p95 - st.p5;
    metrics.midRatio = round(st.midRatio);
    metrics.entropy = round(st.entropy);

    if (meta.image.srcPxPerMm < RULES.resNg) {
      add({ code: "resolution_low", level: "ng", title: "画像の解像度が足りません", detail: "このまま彫ると輪郭がギザギザになります。画像を小さくするか、もっと大きな画像に差し替えてください。", fixes: ["smaller_image", "reupload"] });
    } else if (meta.image.srcPxPerMm < RULES.resWarn) {
      add({ code: "resolution_low", level: "warn", title: "画像の解像度が低めです", detail: "輪郭が少し粗くなる可能性があります。", fixes: ["smaller_image", "reupload"] });
    }

    const isPhoto = st.midRatio >= RULES.photoMid && st.entropy >= RULES.photoEntropy;
    if (isPhoto) {
      const sh = sharpness(g);
      metrics.sharpness = round(sh);
      if (sh < RULES.sharpWarn) {
        add({ code: "blurry", level: "warn", title: "ピントが甘い画像のようです", detail: "ぼやけた画像は、彫ってもぼやけた仕上がりになります。", fixes: ["reupload"] });
      }
      if (opt.mode === "threshold") {
        add({ code: "photo_as_threshold", level: "warn", title: "写真のようです", detail: "写真を白黒にすると顔や毛並みがつぶれやすくなります。写真風（網点）がおすすめです。", fixes: ["photo_mode"] });
      }
    } else if (st.midRatio < RULES.lineArtMid && opt.mode === "dither") {
      add({ code: "lineart_as_dither", level: "info", title: "ロゴ・イラストのようです", detail: "くっきり（白黒）のほうが輪郭がきれいに出ます。", fixes: ["logo_mode"] });
    }

    if (opt.mode === "threshold" && metrics.contrastRange! < RULES.contrastWarn) {
      add({ code: "low_contrast", level: "warn", title: "画像が全体にぼんやりしています", detail: "濃淡の差が小さく、思った形に彫れない可能性があります。", fixes: ["auto_contrast"] });
    }

    const imgCov = coverageOf(meta.image.mask);
    metrics.imageCoverage = round(imgCov);
    if (imgCov < RULES.emptyCoverage) {
      add({ code: "image_empty", level: "ng", title: "画像がほとんど彫られません", detail: "明るさや白黒の設定で、画像が消えてしまっています。", fixes: ["auto_contrast", "invert"] });
    }

    if (opt.mode === "threshold" && !opt.despeckle) {
      const { sizes } = components(meta.image.mask);
      const specks = sizes.filter((n) => n < RULES.speckMaxArea).length;
      metrics.specks = specks;
      if (specks >= RULES.speckCount) {
        add({ code: "specks", level: "warn", title: "細かい点（ゴミ）が多く含まれています", detail: "スキャンのノイズや背景の模様が、点々として彫られてしまいます。", fixes: ["despeckle"] });
      }
    }
  }

  // ---- 全体（文字＋画像）----
  const area = safeArea(p);
  const safeCov = countOf(layer) / (area.w * area.h * PX_PER_MM * PX_PER_MM);
  metrics.safeAreaCoverage = round(safeCov);
  if (safeCov > RULES.heavyCoverage) {
    add({ code: "heavy_black", level: "warn", title: "彫る面積がとても広いです", detail: "熱で変色しやすく、加工時間も長くなります。白黒の反転を検討してください。", fixes: d.image ? ["invert"] : [] });
  }

  // 細すぎる線：3×3の開き処理で消える画素（網点モードの画像部分は対象外）
  const target = d.image?.mode === "dither" && meta.image ? subtractImage(layer, meta.image) : layer;
  const opened = open3(target);
  const lost = new Uint8Array(target.data.length);
  let lostN = 0;
  for (let i = 0; i < lost.length; i++) if (target.data[i] && !opened.data[i]) { lost[i] = 1; lostN++; }
  const total = countOf(target);
  metrics.thinLostRatio = total ? round(lostN / total) : 0;
  if (total && lostN >= RULES.thinLostMin && lostN / total >= RULES.thinLostRatio) {
    thinHighlight = { data: lost, w: target.w, h: target.h };
    add({ code: "thin_lines", level: "warn", title: "細すぎて彫れない線があります", detail: "プレビューの赤い部分（0.1mm以下）は、かすれたり消えたりします。", fixes: d.image && d.image.mode === "threshold" ? ["thicken", "fewer_text"] : ["fewer_text"] });
  }

  // ---- 文字 ----
  if (meta.textSizeMm !== null) {
    metrics.textSizeMm = round(meta.textSizeMm);
    if (meta.textSizeMm < RULES.textNg) {
      add({ code: "text_too_small", level: "ng", title: "文字が小さすぎます", detail: `枠に収めるため ${meta.textSizeMm.toFixed(1)}mm まで縮小されました。文字数や行数を減らしてください。`, fixes: ["fewer_text"] });
    } else if (meta.textSizeMm < RULES.textWarn) {
      add({ code: "text_small", level: "warn", title: "文字が小さめです", detail: `${meta.textSizeMm.toFixed(1)}mm の文字は、細部がつぶれて読みにくくなることがあります。`, fixes: ["fewer_text"] });
    }
  }

  const level: Level = issues.some((i) => i.level === "ng") ? "ng" : issues.some((i) => i.level === "warn") ? "warn" : issues.length ? "info" : "ok";
  return { report: { version: 1, level, issues, metrics }, thinHighlight };
}

function countOf(m: Mask) {
  let n = 0;
  for (let i = 0; i < m.data.length; i++) n += m.data[i];
  return n;
}
function coverageOf(m: Mask) {
  return m.data.length ? countOf(m) / m.data.length : 0;
}
function round(v: number) {
  return Math.round(v * 1000) / 1000;
}
function subtractImage(layer: Mask, img: NonNullable<RenderMeta["image"]>): Mask {
  const out = new Uint8Array(layer.data);
  const { x, y, mask } = img;
  for (let yy = 0; yy < mask.h; yy++) {
    for (let xx = 0; xx < mask.w; xx++) {
      const X = x + xx, Y = y + yy;
      if (X >= 0 && Y >= 0 && X < layer.w && Y < layer.h) out[Y * layer.w + X] = 0;
    }
  }
  return { data: out, w: layer.w, h: layer.h };
}

export const LEVEL_LABEL: Record<Level, string> = { ok: "問題なし", info: "おすすめあり", warn: "注意あり", ng: "このままでは製作できません" };
