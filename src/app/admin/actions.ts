"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { BUCKET } from "@/lib/supabase";
import { listAllProducts } from "@/lib/supabase";
import { engravePixelSize } from "@/lib/design";
import { pngSize } from "@/lib/intake";
import { createFeeCheckout } from "@/lib/fees";
import { env } from "@/lib/env";
import { redirect } from "next/navigation";
import { clearSession, requireAdmin } from "@/lib/admin-auth";
import { db, Order } from "@/lib/supabase";
import { stripe } from "@/lib/stripe";
import { consumeOrder, releaseOrder } from "@/lib/stock";

async function load(id: string) {
  const { data, error } = await db().from("tag_orders").select("*").eq("id", id).single<Order>();
  if (error || !data) throw new Error("注文が見つかりません");
  return data;
}

function done(id: string, msg?: string): never {
  revalidatePath("/admin");
  revalidatePath(`/admin/orders/${id}`);
  redirect(`/admin/orders/${id}${msg ? `?m=${encodeURIComponent(msg)}` : ""}`);
}

/** 承認：与信を確定（capture）して製作キューへ */
export async function approveOrder(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const o = await load(id);
  if (o.status !== "authorized" || !o.stripe_payment_intent_id) done(id, "この状態では承認できません");

  let piStatus: string;
  try {
    const pi = await stripe().paymentIntents.retrieve(o.stripe_payment_intent_id!);
    piStatus = pi.status;
    if (pi.status === "requires_capture") {
      piStatus = (await stripe().paymentIntents.capture(pi.id, {}, { idempotencyKey: `capture-${o.id}` })).status;
    }
  } catch (e) {
    done(id, `Stripeでエラーが発生しました：${e instanceof Error ? e.message : "不明"}`);
  }
  if (piStatus !== "succeeded") done(id, `決済を確定できません（Stripe側の状態: ${piStatus}）`);

  const { data: moved } = await db()
    .from("tag_orders")
    .update({ status: "approved", approved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "authorized")
    .select("id")
    .maybeSingle();
  if (!moved) done(id, "すでに処理されています"); // 二重押し
  // 品物ごとのレーザー（金属＝ファイバー、木・革など＝ダイオード）で製作キューに入れる
  const { data: product } = await db().from("tag_products").select("laser").eq("id", o.product_id).maybeSingle();
  const laser = product?.laser === "diode" ? "diode" : "fiber";
  await db().from("tag_jobs").insert({ order_id: id, laser, machine_id: env.machineId(), params: { source: "admin_approve" } });
  done(id, "決済を確定し、製作キューに追加しました");
}

/** 却下：与信を取り消し（請求は発生しない） */
export async function rejectOrder(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const reason = String(formData.get("reason") ?? "").slice(0, 500);
  const o = await load(id);
  if (!["authorized", "awaiting_customer_fix", "operator_fixing", "awaiting_proof"].includes(o.status) || !o.stripe_payment_intent_id) done(id, "この状態では却下できません");

  let piStatus: string;
  try {
    const pi = await stripe().paymentIntents.retrieve(o.stripe_payment_intent_id!);
    piStatus = pi.status;
    if (pi.status === "requires_capture") {
      piStatus = (await stripe().paymentIntents.cancel(pi.id, { cancellation_reason: "abandoned" })).status;
    }
  } catch (e) {
    done(id, `Stripeでエラーが発生しました：${e instanceof Error ? e.message : "不明"}`);
  }
  if (piStatus === "succeeded") done(id, "すでに決済が確定しています（オペレーター修正付きの注文など）。返金はStripeダッシュボードから行ってください");
  await db()
    .from("tag_orders")
    .update({ status: "canceled", canceled_at: new Date().toISOString(), fix_token: null, admin_note: reason || "入稿データ確認により却下" })
    .eq("id", id);
  await releaseOrder(id);
  done(id, "与信を取り消しました。お客様へ理由を連絡してください");
}

/** お客様に修正を依頼（無料）。専用リンクを発行し、お客様が自分で直して再送する */
export async function requestCustomerFix(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const message = String(formData.get("message") ?? "").trim().slice(0, 1000);
  const o = await load(id);
  if (o.status !== "authorized") done(id, "この状態では修正を依頼できません");
  const token = randomBytes(24).toString("base64url");
  await db()
    .from("tag_orders")
    .update({ status: "awaiting_customer_fix", fix_token: token, fix_message: message || null, fix_requested_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "authorized");
  done(id, "修正依頼のリンクを発行しました。下のリンクをお客様に送ってください");
}

export async function cancelFixRequest(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  await db().from("tag_orders").update({ status: "authorized", fix_token: null }).eq("id", id).eq("status", "awaiting_customer_fix");
  done(id, "修正依頼を取り消しました（リンクは無効になりました）");
}

/** オペレーターが直した刻印データ（白地に黒・実寸20px/mmのPNG）を登録し、お客様に確認を依頼 */
export async function uploadOperatorFix(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const message = String(formData.get("message") ?? "").trim().slice(0, 1000);
  const file = formData.get("engrave");
  const o = await load(id);
  if (!["operator_fixing", "authorized"].includes(o.status)) done(id, "この状態では登録できません");
  if (!(file instanceof File) || file.size === 0 || file.size > 3 * 1024 * 1024) done(id, "PNGファイル（3MBまで）を選んでください");

  const buf = Buffer.from(await (file as File).arrayBuffer());
  const product = (await listAllProducts()).find((p) => p.id === o.product_id) as import("@/lib/design").Product | undefined;
  const size = pngSize(buf);
  const expected = product ? engravePixelSize(product) : null;
  if (!size || !expected || size.width !== expected.width || size.height !== expected.height) {
    done(id, `PNGのサイズが違います（必要：${expected?.width}×${expected?.height}px、白地に黒）。管理画面からダウンロードしたPNGを編集して使ってください`);
  }

  const rev = o.revision + 1;
  const path = `orders/${o.id}/engrave-r${rev}-op.png`;
  const up = await db().storage.from(BUCKET).upload(path, buf, { contentType: "image/png" });
  if (up.error) done(id, "ファイルの保存に失敗しました");

  const token = randomBytes(24).toString("base64url");
  await db()
    .from("tag_orders")
    .update({
      engrave_path: path,
      revision: rev,
      status: "awaiting_proof",
      fix_token: token,
      fix_message: message || null,
      fix_requested_at: new Date().toISOString(),
      preflight: null, // オペレーターの版はチェック対象外（人が作ったもの）
    })
    .eq("id", id)
    .in("status", ["operator_fixing", "authorized"]);
  done(id, "修正データを登録しました。確認用のリンクをお客様に送ってください");
}

/** 追加見積もり（「〜」の部分）の支払いリンクを発行 */
export async function createExtraFee(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const amount = Math.round(Number(formData.get("amount")));
  const note = String(formData.get("note") ?? "").trim().slice(0, 500) || null;
  if (!Number.isFinite(amount) || amount < 100 || amount > 100000) done(id, "金額は100〜100,000円で入力してください");
  const o = await load(id);
  if (["canceled", "expired", "awaiting_payment"].includes(o.status)) done(id, "この状態では追加料金を発行できません");
  const h = await headers();
  const site = env.siteUrl(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`);
  try {
    await createFeeCheckout({
      order: o,
      kind: "extra",
      amountJpy: amount,
      note,
      successUrl: `${site}/fix/done?no=${encodeURIComponent(o.order_no)}&paid=1`,
      cancelUrl: `${site}/`,
    });
  } catch (e) {
    done(id, `支払いリンクの作成に失敗しました：${e instanceof Error ? e.message : "不明"}`);
  }
  done(id, "追加料金の支払いリンクを発行しました（24時間有効）。お客様に送ってください");
}

export async function startProduction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const now = new Date().toISOString();
  await db().from("tag_orders").update({ status: "in_production" }).eq("id", id).eq("status", "approved");
  await consumeOrder(id); // 棚から出したので実在庫から引く
  await db().from("tag_jobs").update({ status: "running", started_at: now }).eq("order_id", id).eq("status", "queued");
  done(id);
}

export async function markShipped(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  const now = new Date().toISOString();
  await db().from("tag_orders").update({ status: "shipped", shipped_at: now }).eq("id", id).in("status", ["approved", "in_production"]);
  await consumeOrder(id); // 製作開始を押さずに発送した場合も在庫から引く（二重には引かない）
  await db().from("tag_jobs").update({ status: "done", finished_at: now }).eq("order_id", id).in("status", ["queued", "running"]);
  done(id, "発送済みにしました");
}

export async function saveNote(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id"));
  await db().from("tag_orders").update({ admin_note: String(formData.get("note") ?? "").slice(0, 2000) }).eq("id", id);
  done(id, "メモを保存しました");
}

export async function logout() {
  await clearSession();
  redirect("/admin/login");
}
