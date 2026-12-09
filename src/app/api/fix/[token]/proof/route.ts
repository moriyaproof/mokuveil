// オペレーターが直したデータへのお客様の回答（OK／もう一度直してほしい）
import { NextRequest, NextResponse } from "next/server";
import { db, Order } from "@/lib/supabase";

export const runtime = "nodejs";

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return NextResponse.json({ error: "リンクが正しくありません" }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const action = body.action === "ok" ? "ok" : body.action === "redo" ? "redo" : null;
  const comment = String(body.comment ?? "").trim().slice(0, 1000);
  if (!action) return NextResponse.json({ error: "操作が正しくありません" }, { status: 400 });
  if (action === "redo" && !comment) return NextResponse.json({ error: "直してほしい点を入力してください" }, { status: 400 });

  const { data: o } = await db().from("tag_orders").select("*").eq("fix_token", token).maybeSingle<Order>();
  if (!o || o.status !== "awaiting_proof") return NextResponse.json({ error: "このリンクは使用済みか、期限が切れています" }, { status: 404 });

  const now = new Date().toISOString();
  const patch =
    action === "ok"
      ? { status: "authorized", proof_ok_at: now, fix_token: null }
      : {
          status: "operator_fixing",
          fix_token: null,
          operator_request: `${o.operator_request ?? ""}\n\n【再修正のご要望 ${now.slice(0, 10)}】\n${comment}`.trim(),
        };
  const { data: updated } = await db()
    .from("tag_orders")
    .update(patch)
    .eq("id", o.id)
    .eq("status", "awaiting_proof")
    .eq("fix_token", token)
    .select("order_no")
    .maybeSingle();
  if (!updated) return NextResponse.json({ error: "送信に失敗しました。もう一度お試しください" }, { status: 409 });
  return NextResponse.json({ url: `/fix/done?no=${encodeURIComponent(updated.order_no)}&proof=${action}` });
}
