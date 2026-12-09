import Link from "next/link";

export default async function FixDone({ searchParams }: { searchParams: Promise<{ no?: string; op?: string; proof?: string; paid?: string }> }) {
  const { no, op, proof, paid } = await searchParams;
  const [title, body] = paid
    ? ["お支払いありがとうございます", "追加料金のお支払いを確認しました。引き続き修正・製作を進めます。"]
    : op
    ? ["オペレーター修正のご依頼を受け付けました", "オペレーターがデータを修正し、確認用のリンクをお送りします。内容によっては追加のお見積もりをご案内することがあります。"]
    : proof === "ok"
      ? ["ご確認ありがとうございます", "この内容で製作に入ります。発送時にあらためてご連絡します。"]
      : proof === "redo"
        ? ["再修正のご要望を受け付けました", "オペレーターがもう一度修正し、確認用のリンクをお送りします。"]
        : ["修正を受け付けました", "内容を確認のうえ、製作に入ります。追加のご連絡が必要な場合は、メールでお知らせします。"];
  return (
    <div className="card" style={{ maxWidth: 640, margin: "24px auto" }}>
      <h1>{title}</h1>
      {no && <p>注文番号 <strong>{no}</strong></p>}
      <p>{body}</p>
      <Link href="/" className="btn secondary">トップへ戻る</Link>
    </div>
  );
}
