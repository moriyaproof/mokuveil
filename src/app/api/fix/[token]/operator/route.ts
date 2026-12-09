// 修正リンクから「自分では直せない → オペレーターに依頼」（基本料金を別払い）
import { NextRequest, NextResponse } from "next/server";
import { db, Order } from "@/lib/supabase";
import { env } from "@/lib/env";
import { createFeeCheckout } from "@/lib/fees";
import { OPERATOR_FIX_BASE_JPY } from "@/lib/design";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return NextResponse.json({ error: "リンクが正しくありません" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const request = String(body.request ?? "").trim().slice(0, 1000);
  if (!request) return NextResponse.json({ error: "ご要望を入力してください" }, { status: 400 });

  const { data: o } = await db().from("tag_orders").select("*").eq("fix_token", token).maybeSingle<Order>();
  if (!o || o.status !== "awaiting_customer_fix") return NextResponse.json({ error: "このリンクは使用済みか、期限が切れています" }, { status: 404 });

  await db().from("tag_orders").update({ operator_request: request }).eq("id", o.id);
  const site = env.siteUrl(req.nextUrl.origin);
  try {
    const { url } = await createFeeCheckout({
      order: o,
      kind: "operator_fix",
      amountJpy: OPERATOR_FIX_BASE_JPY,
      note: request,
      successUrl: `${site}/fix/done?no=${encodeURIComponent(o.order_no)}&op=1`,
      cancelUrl: `${site}/fix/${token}`,
    });
    return NextResponse.json({ url });
  } catch (e) {
    console.error("operator fee checkout failed", e);
    return NextResponse.json({ error: "お支払い画面の作成に失敗しました" }, { status: 502 });
  }
}
