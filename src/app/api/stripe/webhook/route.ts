// Stripe Webhook：注文の与信・期限切れ・与信取消、別払いの料金（オペレーター修正・追加見積もり）の支払い
import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { db, Order } from "@/lib/supabase";
import { env } from "@/lib/env";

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
          await setStatusFrom(s.metadata?.order_id, ["awaiting_payment"], { status: "expired" });
        }
        break;
      }
      case "payment_intent.canceled": {
        const pi = event.data.object;
        if (pi.metadata?.fee_id) break; // 別払いの料金は即時決済なので通常ここには来ない
        // 与信の有効期限切れ（約7日）や管理画面以外からの取消
        await setStatusFrom(pi.metadata?.order_id, OPEN_STATUSES, {
          status: "canceled",
          canceled_at: new Date().toISOString(),
          fix_token: null,
          admin_note: `与信が取り消されました（${pi.cancellation_reason ?? "理由不明"}）`,
        });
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

  const ship = session.collected_information?.shipping_details;
  await setStatusFrom(orderId, ["awaiting_payment", "expired"], {
    // オペレーター修正付きの注文は、そのまま修正作業へ
    status: session.metadata?.operator_fix === "1" ? "operator_fixing" : "authorized",
    authorized_at: new Date().toISOString(),
    stripe_payment_intent_id: piId,
    customer_email: session.customer_details?.email ?? null,
    customer_name: ship?.name ?? session.customer_details?.name ?? null,
    phone: session.customer_details?.phone ?? null,
    shipping_address: ship?.address ?? session.customer_details?.address ?? null,
  });
}

async function onFeePaid(session: Stripe.Checkout.Session) {
  const feeId = session.metadata!.fee_id!;
  const piId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
  if (session.payment_status !== "paid") return;
  const { data: fee } = await db()
    .from("tag_fees")
    .update({ status: "paid", paid_at: new Date().toISOString(), stripe_payment_intent_id: piId ?? null })
    .eq("id", feeId)
    .in("status", ["pending", "canceled"])
    .select("id,kind,order_id")
    .maybeSingle();
  if (!fee || fee.kind !== "operator_fix") return;

  // 注文後のオペレーター修正：お客様の意思が確定したので本体の与信も確定し、7日の期限切れを防ぐ
  const { data: o } = await db().from("tag_orders").select("*").eq("id", fee.order_id).single<Order>();
  if (!o || o.status !== "awaiting_customer_fix") return;
  if (o.stripe_payment_intent_id) {
    const pi = await stripe().paymentIntents.retrieve(o.stripe_payment_intent_id);
    if (pi.status === "requires_capture") {
      await stripe().paymentIntents.capture(pi.id, {}, { idempotencyKey: `capture-${o.id}` });
    }
  }
  await setStatusFrom(o.id, ["awaiting_customer_fix"], {
    status: "operator_fixing",
    operator_fix: true,
    fix_token: null,
    approved_at: null,
  });
}

async function setStatusFrom(orderId: string | undefined, from: string[], patch: Record<string, unknown>) {
  if (!orderId) return;
  const { error } = await db().from("tag_orders").update(patch).eq("id", orderId).in("status", from);
  if (error) throw error;
}
