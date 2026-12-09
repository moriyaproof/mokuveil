import Link from "next/link";
import { stripe } from "@/lib/stripe";

export const dynamic = "force-dynamic";

export default async function Thanks({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  let orderNo: string | null = null;
  let email: string | null = null;
  let operatorFix = false;
  if (session_id?.startsWith("cs_")) {
    try {
      const s = await stripe().checkout.sessions.retrieve(session_id);
      if (s.status === "complete") {
        orderNo = s.metadata?.order_no ?? null;
        email = s.customer_details?.email ?? null;
        operatorFix = s.metadata?.operator_fix === "1";
      }
    } catch {
      // 不正なIDなどは汎用メッセージを表示
    }
  }
  return (
    <div className="card" style={{ maxWidth: 640, margin: "24px auto" }}>
      <h1>ご注文ありがとうございます</h1>
      {orderNo ? (
        <>
          <p>
            注文番号 <strong>{orderNo}</strong>
          </p>
          <p>
            {operatorFix
              ? "お支払いが完了しました。オペレーターがデータを修正し、確認用のリンクをお送りします。ご確認いただいてから製作に入ります。"
              : "現在、カードの与信（仮押さえ）が完了した状態です。入稿データを確認のうえ決済を確定し、製作に入ります。"}
            {email && <>進捗は {email} 宛にご連絡します。</>}
          </p>
          {!operatorFix && <p className="muted">
            データに問題があった場合は、与信を取り消してご連絡します（ご請求は発生しません）。
          </p>}
        </>
      ) : (
        <p>ご注文の確認ができませんでした。お手数ですが、お問い合わせください。</p>
      )}
      <Link href="/" className="btn secondary">トップへ戻る</Link>
    </div>
  );
}
