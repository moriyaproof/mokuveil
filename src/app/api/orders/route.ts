// 入稿 → 注文作成 → Stripe Checkout（与信のみ。確定は管理画面で人が承認してから）
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { BUCKET, db, listProducts } from "@/lib/supabase";
import { stripe } from "@/lib/stripe";
import { env } from "@/lib/env";
import { IntakeError, parseIntake } from "@/lib/intake";
import { OPERATOR_FIX_BASE_JPY } from "@/lib/design";
import { OutOfStock, releaseOrder, reserveOrder } from "@/lib/stock";

export const runtime = "nodejs";

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return bad("送信データを読み取れませんでした");
  }

  const productId = String(form.get("product_id") ?? "");
  const product = (await listProducts()).find((p) => p.id === productId);
  if (!product) return bad("商品が見つかりません");
  if (product.available === 0) return bad("申し訳ありません。この商品はただいま在庫切れです", 409);

  let intake;
  try {
    intake = await parseIntake(form, product);
  } catch (e) {
    if (e instanceof IntakeError) return bad(e.message);
    throw e;
  }
  if (intake.keepSource) return bad("画像が添付されていません");
  const { design, engrave, source, preflight, operatorFix, operatorRequest } = intake;
  const operatorFee = operatorFix ? OPERATOR_FIX_BASE_JPY : 0;

  const orderId = randomUUID();
  const engravePath = `orders/${orderId}/engrave-r1.png`;
  const sourcePath = source ? `orders/${orderId}/source-r1.${source.ext}` : null;

  const storage = db().storage.from(BUCKET);
  const up1 = await storage.upload(engravePath, engrave, { contentType: "image/png" });
  if (up1.error) return bad("ファイルの保存に失敗しました", 500);
  if (source && sourcePath) {
    const up2 = await storage.upload(sourcePath, source.buf, { contentType: source.type });
    if (up2.error) return bad("ファイルの保存に失敗しました", 500);
  }

  const shipping = env.shippingJpy();
  const { data: order, error } = await db()
    .from("tag_orders")
    .insert({
      id: orderId,
      product_id: product.id,
      design,
      engrave_path: engravePath,
      source_image_path: sourcePath,
      amount_jpy: product.price_jpy,
      shipping_jpy: shipping,
      preflight,
      operator_fix: operatorFix,
      operator_request: operatorRequest,
      operator_fee_jpy: operatorFee,
    })
    .select("id,order_no")
    .single();
  if (error || !order) return bad("注文の作成に失敗しました", 500);

  // 決済画面に進む前に部材を確保する（決済中の売り切れを防ぐ）。払われなければ期限切れで戻す
  try {
    await reserveOrder(order.id);
  } catch (e) {
    await db().from("tag_orders").update({ status: "expired", admin_note: "在庫切れで受付できず" }).eq("id", order.id);
    if (e instanceof OutOfStock) return bad("申し訳ありません。ちょうど在庫がなくなりました", 409);
    console.error("reserve failed", e);
    return bad("注文の作成に失敗しました", 500);
  }

  const site = env.siteUrl(req.nextUrl.origin);
  try {
    const session = await stripe().checkout.sessions.create({
      mode: "payment",
      locale: "ja",
      // 部材を確保している時間。Stripeの最短は30分
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      // 支払い方法はダッシュボードの設定に従う。与信のみ（manual capture）に対応しない方法はStripe側で自動的に除外される
      client_reference_id: order.id,
      metadata: { order_id: order.id, order_no: order.order_no, operator_fix: operatorFix ? "1" : "0" },
      payment_intent_data: {
        capture_method: "manual",
        metadata: { order_id: order.id, order_no: order.order_no },
        description: `刻印ステンレスタグ ${order.order_no}`,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "jpy",
            unit_amount: product.price_jpy,
            product_data: {
              name: `刻印ステンレスタグ（${product.name}）`,
              description: `注文番号 ${order.order_no}`,
            },
          },
        },
        ...(operatorFee
          ? [
              {
                quantity: 1,
                price_data: {
                  currency: "jpy",
                  unit_amount: operatorFee,
                  product_data: {
                    name: "オペレーターによるデータ修正（基本料金）",
                    description: "内容によっては追加のお見積もりをご案内します",
                  },
                },
              },
            ]
          : []),
      ],
      shipping_address_collection: { allowed_countries: ["JP"] },
      shipping_options: [
        {
          shipping_rate_data: {
            display_name: "メール便（追跡あり）",
            type: "fixed_amount",
            fixed_amount: { amount: shipping, currency: "jpy" },
          },
        },
      ],
      phone_number_collection: { enabled: true },
      custom_text: {
        submit: {
          message:
            operatorFix
              ? "オペレーター修正付きのご注文は、お支払いと同時に決済が確定します。修正したデータをご確認いただいてから製作に入ります。"
              : "この時点ではカードの与信（仮押さえ）のみ行います。入稿データを確認後に決済を確定し、製作に入ります。",
        },
      },
      success_url: `${site}/thanks?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/?canceled=1`,
    });

    await db().from("tag_orders").update({ stripe_checkout_session_id: session.id }).eq("id", order.id);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    console.error("stripe checkout error", e);
    await db().from("tag_orders").update({ status: "expired", admin_note: "決済画面の作成に失敗" }).eq("id", order.id);
    await releaseOrder(order.id).catch((err) => console.error("release failed", err));
    return bad("決済画面の作成に失敗しました", 502);
  }
}
