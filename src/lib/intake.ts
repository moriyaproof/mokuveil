import "server-only";
import { z } from "zod";
import { Design, Product, designSchema, engravePixelSize } from "./design";

const MAX_ENGRAVE_BYTES = 2 * 1024 * 1024;
const MAX_SOURCE_BYTES = 3 * 1024 * 1024;
const SOURCE_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

const preflightSchema = z.object({
  version: z.literal(1),
  level: z.enum(["ok", "info", "warn", "ng"]),
  issues: z
    .array(z.object({ code: z.string().max(40), level: z.enum(["info", "warn", "ng"]), title: z.string().max(100) }).passthrough())
    .max(30),
  metrics: z.record(z.string(), z.number().nullable()),
});
export type StoredPreflight = z.infer<typeof preflightSchema>;

export class IntakeError extends Error {}

export type Intake = {
  design: Design;
  engrave: Buffer;
  source: { buf: Buffer; ext: string; type: string } | null;
  keepSource: boolean;
  preflight: StoredPreflight;
  /** オペレーター修正を依頼（注文時） */
  operatorFix: boolean;
  operatorRequest: string | null;
};

export function pngSize(buf: Buffer) {
  if (buf.length < 24 || buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

/** 入稿フォームの検証（新規注文・お客様修正で共通） */
export async function parseIntake(form: FormData, product: Product): Promise<Intake> {
  let design: Design;
  try {
    design = designSchema.parse(JSON.parse(String(form.get("design") ?? "")));
  } catch {
    throw new IntakeError("デザインの内容が正しくありません");
  }

  let preflight: StoredPreflight;
  try {
    preflight = preflightSchema.parse(JSON.parse(String(form.get("preflight") ?? "")));
  } catch {
    throw new IntakeError("データチェックの結果がありません。ページを再読み込みしてください");
  }
  const operatorFix = form.get("operator_fix") === "1";
  const operatorRequest = String(form.get("operator_request") ?? "").trim().slice(0, 1000) || null;
  if (operatorFix && !operatorRequest) throw new IntakeError("オペレーターへのご要望を入力してください");
  // チェックはブラウザで実行している。NGのものはオペレーター修正付きでなければ拒否（最終判断は管理画面で人が行う）
  if (preflight.level === "ng" && !operatorFix) throw new IntakeError("製作できない項目があります");

  const engraveFile = form.get("engrave");
  if (!(engraveFile instanceof File) || engraveFile.size === 0 || engraveFile.size > MAX_ENGRAVE_BYTES) {
    throw new IntakeError("彫刻データが正しくありません");
  }
  const engrave = Buffer.from(await engraveFile.arrayBuffer());
  const size = pngSize(engrave);
  const expected = engravePixelSize(product);
  if (!size || size.width !== expected.width || size.height !== expected.height) {
    throw new IntakeError("彫刻データのサイズが商品と一致しません");
  }

  let source: Intake["source"] = null;
  const sf = form.get("source");
  if (sf instanceof File && sf.size > 0) {
    const ext = SOURCE_TYPES[sf.type];
    if (!ext || sf.size > MAX_SOURCE_BYTES) throw new IntakeError("画像は3MB以下のPNG/JPEG/WebPにしてください");
    source = { buf: Buffer.from(await sf.arrayBuffer()), ext, type: sf.type };
  }
  const keepSource = !source && form.get("keep_source") === "1";
  if (!design.image) source = null;
  if (design.image && !source && !keepSource) throw new IntakeError("画像が添付されていません");
  if (!design.text.trim() && !design.image) throw new IntakeError("文字か画像を入れてください");

  return { design, engrave, source, keepSource: keepSource && !!design.image, preflight, operatorFix, operatorRequest };
}
