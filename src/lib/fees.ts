import "server-only";
import { db, Fee, Order } from "./supabase";
import { stripe } from "./stripe";

const FEE_NAME: Record<Fee["kind"], string> = {
  operator_fix: "オペレーターによるデータ修正（基本料金）",
  extra: "データ修正の追加料金",
};

/** 本体とは別に払う料金のStripe Checkoutを作る（即時決済） */
export async function createFeeCheckout(opts: {
  order: Order;
  kind: Fee["kind"];
  amountJpy: number;
  note: string | null;
  successUrl: string;
  cancelUrl: string;
}) {
  const { order, kind, amountJpy, note } = opts;
  const { data: fee, error } = await db()
    .from("tag_fees")
    .insert({ order_id: order.id, kind, amount_jpy: amountJpy, note })
    .select("*")
    .single<Fee>();
  if (error || !fee) throw new Error("料金の登録に失敗しました");

  const metadata = { fee_id: fee.id, order_id: order.id, order_no: order.order_no, kind };
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    locale: "ja",
    client_reference_id: order.id,
    customer_email: order.customer_email ?? undefined,
    metadata,
    payment_intent_data: { metadata, description: `${FEE_NAME[kind]} ${order.order_no}` },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: "jpy",
          unit_amount: amountJpy,
          product_data: { name: FEE_NAME[kind], description: `注文番号 ${order.order_no}${note ? ` ／ ${note.slice(0, 200)}` : ""}` },
        },
      },
    ],
    success_url: opts.successUrl,
    cancel_url: opts.cancelUrl,
  });
  await db().from("tag_fees").update({ stripe_checkout_session_id: session.id, checkout_url: session.url }).eq("id", fee.id);
  return { fee, url: session.url! };
}
