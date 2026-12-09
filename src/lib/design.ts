// 入稿デザインの型・検証・形状ジオメトリ（クライアントとサーバーで共有）
import { z } from "zod";

/** 彫刻用PNGの解像度。20px/mm ≒ 508dpi（LP5ファイバーのスポット0.06mmに対して十分） */
export const PX_PER_MM = 20;

export type Shape = "dogtag" | "round" | "rect";

export type Product = {
  id: string;
  name: string;
  shape: Shape;
  width_mm: number;
  height_mm: number;
  price_jpy: number;
  /** 今売れる数。null＝在庫管理なし（部材構成が未登録） */
  available?: number | null;
};

export const FONTS = {
  gothic: { label: "ゴシック", family: '"Noto Sans JP Variable", "Noto Sans JP", sans-serif' },
  mincho: { label: "明朝", family: '"Noto Serif JP", serif' },
} as const;
export type FontKey = keyof typeof FONTS;

/** オペレーター修正の基本料金（円・税込）。内容により追加見積もり */
export const OPERATOR_FIX_BASE_JPY = 3000;

export const MAX_TEXT_CHARS = 60;
export const MAX_TEXT_LINES = 3;

export const designSchema = z.object({
  text: z
    .string()
    .max(MAX_TEXT_CHARS)
    .refine((t) => t.split("\n").length <= MAX_TEXT_LINES, "3行までです"),
  font: z.enum(["gothic", "mincho"]),
  /** 文字の高さ（mm）。枠に収まらない場合は自動で縮小 */
  fontSizeMm: z.number().min(1.5).max(12),
  bold: z.boolean(),
  image: z
    .object({
      /** 白黒化（ロゴ・文字向き）か網点（写真向き） */
      mode: z.enum(["threshold", "dither"]).default("threshold"),
      /** 0-255。これより暗い画素を彫る（白黒化モード） */
      threshold: z.number().int().min(1).max(254),
      invert: z.boolean(),
      /** 画像に割り当てた領域に対する倍率 */
      scale: z.number().min(0.2).max(1),
      /** -100〜100 */
      brightness: z.number().min(-100).max(100).default(0),
      contrast: z.number().min(-100).max(100).default(0),
      /** 線を太らせる量（mm） */
      thickenMm: z.number().min(0).max(0.2).default(0),
      /** 小さな点（ゴミ）を消す */
      despeckle: z.boolean().default(false),
      /** 画像まわりの白い余白を自動で切り詰める */
      autoTrim: z.boolean().default(false),
    })
    .nullable(),
});
export type Design = z.infer<typeof designSchema>;
export type ImageOpts = NonNullable<Design["image"]>;

export const defaultImageOpts: ImageOpts = {
  mode: "threshold",
  threshold: 128,
  invert: false,
  scale: 1,
  brightness: 0,
  contrast: 0,
  thickenMm: 0,
  despeckle: false,
  autoTrim: true,
};

export const defaultDesign: Design = {
  text: "",
  font: "gothic",
  fontSizeMm: 4,
  bold: true,
  image: null,
};

export function hasContent(d: Design, hasImage: boolean) {
  return d.text.trim().length > 0 || (hasImage && d.image !== null);
}

/** 吊り穴（mm）。中心と半径 */
export function holeOf(p: Product): { cx: number; cy: number; r: number } {
  switch (p.shape) {
    case "dogtag":
      return { cx: 4.5, cy: p.height_mm / 2, r: 1.6 };
    case "rect":
      return { cx: 4, cy: p.height_mm / 2, r: 1.5 };
    case "round":
      return { cx: p.width_mm / 2, cy: 3.5, r: 1.5 };
  }
}

/** 彫刻してよい範囲（mm）。外周2mmと吊り穴まわりを避ける */
export function safeArea(p: Product) {
  const margin = 2;
  const h = holeOf(p);
  if (p.shape === "round") {
    // 円に内接する矩形から穴の下側までを除く
    const side = p.width_mm / Math.SQRT2 - margin;
    const x = (p.width_mm - side) / 2;
    const top = Math.max(h.cy + h.r + 1.5, (p.height_mm - side) / 2);
    return { x, y: top, w: side, h: (p.height_mm + side) / 2 - top };
  }
  const left = h.cx + h.r + 2;
  return { x: left, y: margin, w: p.width_mm - left - margin, h: p.height_mm - margin * 2 };
}

/** 外形パス（mm座標）。Canvas用 */
export function traceOutline(ctx: CanvasRenderingContext2D | Path2D, p: Product, s = 1) {
  const w = p.width_mm * s;
  const h = p.height_mm * s;
  if (p.shape === "round") {
    ctx.arc(w / 2, h / 2, w / 2, 0, Math.PI * 2);
    return;
  }
  const r = (p.shape === "dogtag" ? 6 : 2) * s;
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.arcTo(w, 0, w, r, r);
  ctx.lineTo(w, h - r);
  ctx.arcTo(w, h, w - r, h, r);
  ctx.lineTo(r, h);
  ctx.arcTo(0, h, 0, h - r, r);
  ctx.lineTo(0, r);
  ctx.arcTo(0, 0, r, 0, r);
  ctx.closePath();
}

/** 外形のSVGパス（mm）。管理画面のSVG出力用 */
export function outlineSvgPath(p: Product): string {
  const w = p.width_mm;
  const h = p.height_mm;
  if (p.shape === "round") {
    const r = w / 2;
    return `M0 ${r} A${r} ${r} 0 1 0 ${w} ${r} A${r} ${r} 0 1 0 0 ${r} Z`;
  }
  const r = p.shape === "dogtag" ? 6 : 2;
  return `M${r} 0 H${w - r} A${r} ${r} 0 0 1 ${w} ${r} V${h - r} A${r} ${r} 0 0 1 ${w - r} ${h} H${r} A${r} ${r} 0 0 1 0 ${h - r} V${r} A${r} ${r} 0 0 1 ${r} 0 Z`;
}

export function engravePixelSize(p: Product) {
  return {
    width: Math.round(p.width_mm * PX_PER_MM),
    height: Math.round(p.height_mm * PX_PER_MM),
  };
}

export const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
