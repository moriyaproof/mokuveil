// お客様による修正の受付（修正依頼リンクから）。無料・与信はそのまま
import { NextRequest, NextResponse } from "next/server";
import { BUCKET, db, listProducts, Order } from "@/lib/supabase";
import { IntakeError, parseIntake } from "@/lib/intake";

export const runtime = "nodejs";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return bad("リンクが正しくありません", 404);

  const { data: o } = await db().from("tag_orders").select("*").eq("fix_token", token).maybeSingle<Order>();
  if (!o || o.status !== "awaiting_customer_fix") return bad("このリンクは使用済みか、期限が切れています", 404);
  const product = (await listProducts()).find((p) => p.id === o.product_id);
  if (!product) return bad("商品が見つかりません", 500);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("送信データを読み取れませんでした");
  }
  let intake;
  try {
    intake = await parseIntake(form, product);
  } catch (e) {
    if (e instanceof IntakeError) return bad(e.message);
    throw e;
  }
  if (intake.keepSource && !o.source_image_path) return bad("画像が添付されていません");

  const rev = o.revision + 1;
  const storage = db().storage.from(BUCKET);
  const engravePath = `orders/${o.id}/engrave-r${rev}.png`;
  const up1 = await storage.upload(engravePath, intake.engrave, { contentType: "image/png" });
  if (up1.error) return bad("ファイルの保存に失敗しました", 500);

  let sourcePath: string | null = intake.keepSource ? o.source_image_path : null;
  if (intake.source) {
    sourcePath = `orders/${o.id}/source-r${rev}.${intake.source.ext}`;
    const up2 = await storage.upload(sourcePath, intake.source.buf, { contentType: intake.source.type });
    if (up2.error) return bad("ファイルの保存に失敗しました", 500);
  }

  // 前の版のファイルは管理画面で比較できるよう残す
  const { data: updated, error } = await db()
    .from("tag_orders")
    .update({
      design: intake.design,
      preflight: intake.preflight,
      engrave_path: engravePath,
      source_image_path: sourcePath,
      revision: rev,
      status: "authorized",
      customer_fixed_at: new Date().toISOString(),
      fix_token: null,
    })
    .eq("id", o.id)
    .eq("status", "awaiting_customer_fix")
    .eq("fix_token", token)
    .select("order_no")
    .maybeSingle();
  if (error || !updated) return bad("修正の保存に失敗しました。もう一度お試しください", 409);

  return NextResponse.json({ url: `/fix/done?no=${encodeURIComponent(updated.order_no)}` });
}
