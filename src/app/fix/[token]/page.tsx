import { notFound } from "next/navigation";
import Designer from "@/app/Designer";
import OperatorRequest from "./OperatorRequest";
import ProofView from "./ProofView";
import { BUCKET, db, listProducts, Order } from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

const AUTH_DAYS = 7;

export default async function FixPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) notFound();
  const { data: o } = await db().from("tag_orders").select("*").eq("fix_token", token).maybeSingle<Order>();

  if (!o || (o.status !== "awaiting_customer_fix" && o.status !== "awaiting_proof")) {
    return (
      <div className="card" style={{ maxWidth: 640, margin: "24px auto" }}>
        <h1>このリンクは使用できません</h1>
        <p>修正はすでに送信済みか、受付が終了しています。ご不明な点はお問い合わせください。</p>
      </div>
    );
  }

  const products = await listProducts();
  const product = products.find((p) => p.id === o.product_id);
  if (!product) notFound();

  // オペレーターが直したデータの確認
  if (o.status === "awaiting_proof") {
    const { data } = await db().storage.from(BUCKET).createSignedUrl(o.engrave_path, 60 * 30);
    return (
      <>
        <h1>修正したデータのご確認</h1>
        <p className="muted">注文番号 {o.order_no}</p>
        {o.fix_message && (
          <div className="card" style={{ marginTop: 12 }}>
            <h2>オペレーターより</h2>
            <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{o.fix_message}</p>
          </div>
        )}
        {data?.signedUrl ? <ProofView token={token} product={product} engraveUrl={data.signedUrl} /> : <p className="error">データを読み込めませんでした。</p>}
      </>
    );
  }

  let sourceUrl: string | null = null;
  if (o.source_image_path) {
    const { data } = await db().storage.from(BUCKET).createSignedUrl(o.source_image_path, 60 * 30);
    sourceUrl = data?.signedUrl ?? null;
  }
  const deadline = o.authorized_at ? new Date(Date.parse(o.authorized_at) + (AUTH_DAYS - 1) * 86400e3) : null;
  const issues = o.preflight?.issues ?? [];

  return (
    <>
      <h1>入稿データの修正のお願い</h1>
      <p className="muted">注文番号 {o.order_no}</p>
      <div className="card" style={{ marginTop: 12 }}>
        {o.fix_message && (
          <>
            <h2>当店からのご連絡</h2>
            <p style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{o.fix_message}</p>
          </>
        )}
        {issues.length > 0 && (
          <>
            <h2>前回のデータチェックの結果</h2>
            <ul>
              {issues.map((i) => (
                <li key={i.code}>{i.title}</li>
              ))}
            </ul>
          </>
        )}
        <p className="muted" style={{ marginBottom: 0 }}>
          下の画面で内容を直して「修正して送信」を押してください。修正は無料です。
          {deadline && (
            <>
              {" "}カードの仮押さえの期限のため、
              <strong>{deadline.toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric" })}</strong>
              までにお願いします。
            </>
          )}
          キャンセルをご希望の場合はお問い合わせください（ご請求は発生しません）。
        </p>
      </div>
      <Designer
        products={products}
        initial={{ productId: o.product_id, design: o.design, sourceUrl }}
        lockProduct
        mode="fix"
        submitUrl={`/api/fix/${token}`}
        submitLabel="修正して送信"
      />
      <OperatorRequest token={token} />
    </>
  );
}
