// Stripe Webhook：注文の与信・期限切れ・与信取消、別払いの料金（オペレーター修正・追加見積もり）の支払い
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db, Order } from "@/lib/supabase";
import { env } from "@/lib/env";
import { OutOfStock, releaseOrder, reserveOrder } from "@/lib/stock";

export const runtime = "nodejs";

const OPEN_STATUSES = ["awaiting_payment", "authorized", "awaiting_customer_fix", "operator_fixing", "awaiting_proof"];

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const body = await req.text();
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, sig ?? "", env.stripeWebhookSecret());
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }

  // 処理済みイベントは無視（Stripeは同じイベントを再送することがある）
  const seen = await db().from("tag_stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seen.data) return NextResponse.json({ received: true, duplicate: true });

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const s = event.data.object;
        if (s.metadata?.fee_id) await onFeePaid(s);
        else await onOrderAuthorized(s);
        break;
      }
      case "checkout.session.expired": {
        const s = event.data.object;
        if (s.metadata?.fee_id) {
          await db().from("tag_fees").update({ status: "canceled" }).eq("id", s.metadata.fee_id).eq("status", "pending");
        } else {
          // 支払われなかった：確保していた部材を戻す
          if (await setStatusFrom(s.metadata?.order_id, ["awaiting_payment"], { status: "expired" })) await releaseOrder(s.metadata!.order_id!);
        }
        break;
      }
      case "payment_intent.canceled": {
        const pi = event.data.object;
        if (pi.metadata?.fee_id) break; // 別払いの料金は即時決済なので通常ここには来ない
        // 与信の有効期限切れ（約7日）や管理画面以外からの取消
        const moved = await setStatusFrom(pi.metadata?.order_id, OPEN_STATUSES, {
          status: "canceled",
          canceled_at: new Date().toISOString(),
          fix_token: null,
          admin_note: `与信が取り消されました（${pi.cancellation_reason ?? "理由不明"}）`,
        });
        if (moved) await releaseOrder(pi.metadata!.order_id!);
        break;
      }
    }
  } catch (e) {
    console.error("webhook handling failed", event.type, e);
    return NextResponse.json({ error: "handler failed" }, { status: 500 }); // Stripeが再送する
  }

  await db().from("tag_stripe_events").insert({ id: event.id, type: event.type });
  return NextResponse.json({ received: true });
}

async function onOrderAuthorized(session: Stripe.Checkout.Session) {
  const orderId = session.metadata?.order_id;
  if (!orderId) return;
  const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (!piId) return;
  const pi = await stripe().paymentIntents.retrieve(piId);
  if (pi.status !== "requires_capture" && pi.status !== "succeeded") return;

  const operatorFix = session.metadata?.operator_fix === "1";
  // オペレーター修正付きの注文は作業が7日の与信期限を越えることがあるため、この時点で決済を確定する
  // （先に確定し、失敗したら500でStripeに再送させる。状態の更新は確定後）
  if (operatorFix && pi.status === "requires_capture") {
    await stripe().paymentIntents.capture(pi.id, {}, { idempotencyKey: `capture-${orderId}` });
  }

  const ship = session.collected_information?.shipping_details;
  await setStatusFrom(orderId, ["awaiting_payment", "expired"], {
    // オペレーター修正付きの注文は、そのまま修正作業へ
    status: operatorFix ? "operator_fixing" : "authorized",
    authorized_at: new Date().toISOString(),
    stripe_payment_intent_id: piId,
    customer_email: session.customer_details?.email ?? null,
    customer_name: ship?.name ?? session.customer_details?.name ?? null,
    phone: session.customer_details?.phone ?? null,
    shipping_address: ship?.address ?? session.customer_details?.address ?? null,
  });

  // 通常は注文時に確保済み（何もしない）。期限切れ後に支払いが完了した場合は確保し直す
  try {
    await reserveOrder(orderId);
  } catch (e) {
    if (!(e instanceof OutOfStock)) throw e;
    const { data: o } = await db().from("tag_orders").select("*").eq("id", orderId).single<Order>();
    if (o) await appendNote(o, `【要確認】支払いは完了しましたが、部材（${e.materialId}）の在庫が足りません。入荷を待つか、与信を取り消してください。`);
  }
}

async function onFeePaid(session: Stripe.Checkout.Session) {
  const feeId = session.metadata!.fee_id!;
  const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (session.payment_status !== "paid") return;
  const { error: feeErr } = await db()
    .from("tag_fees")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent_id: piId ?? null })
    .eq("id", feeId)
    .in("status", ["pending", "canceled"]);
  if (feeErr) throw feeErr;
  // 再送時（前回の途中で失敗）も続きを処理できるよう、更新件数ではなく現在の状態で判断する
  const { data: fee } = await db().from("tag_fees").select("id,kind,order_id,status,amount_jpy").eq("id", feeId).maybeSingle();
  if (!fee || fee.status !== "paid" || fee.kind !== "operator_fix") return;

  // 注文後のオペレーター修正：お客様の意思が確定したので本体の与信も確定し、7日の期限切れを防ぐ
  const { data: o } = await db().from("tag_orders").select("*").eq("id", fee.order_id).single<Order>();
  if (!o || o.status === "operator_fixing") return;
  if (o.status !== "awaiting_customer_fix") {
    // 支払い画面を開いたまま自分で修正した・修正依頼が取り消された等。料金だけ払われているので人が判断する
    await appendNote(o, `【要確認】オペレーター修正料金（${fee.amount_jpy}円）が支払われましたが、注文は「${o.status}」の状態でした。作業するか返金するか判断してください。`);
    return;
  }
  if (o.stripe_payment_intent_id) {
    const pi = await stripe().paymentIntents.retrieve(o.stripe_payment_intent_id);
    if (pi.status === "requires_capture") {
      await stripe().paymentIntents.capture(pi.id, {}, { idempotencyKey: `capture-${o.id}` });
    } else if (pi.status !== "succeeded") {
      await appendNote(o, `【要確認】オペレーター修正料金は支払われましたが、本体の与信が無効でした（Stripe: ${pi.status}）。修正料金の返金を含めて対応してください。`);
      return;
    }
  }
  await setStatusFrom(o.id, ["awaiting_customer_fix"], {
    status: "operator_fixing",
    operator_fix: true,
    fix_token: null,
    approved_at: null,
  });
}

async function appendNote(o: Order, line: string) {
  const note = [o.admin_note, line].filter(Boolean).join("\n");
  const { error } = await db().from("tag_orders").update({ admin_note: note }).eq("id", o.id);
  if (error) throw error;
}

/** 指定の状態のときだけ更新する。更新できたら true */
async function setStatusFrom(orderId: string | undefined, from: string[], patch: Record<string, unknown>) {
  if (!orderId) return false;
  const { data, error } = await db().from("tag_orders").update(patch).eq("id", orderId).in("status", from).select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}
