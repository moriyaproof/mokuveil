import { listProducts } from "@/lib/supabase";
import Designer from "./Designer";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ canceled?: string }> }) {
  const [products, sp] = await Promise.all([listProducts(), searchParams]);
  return (
    <>
      <h1>刻印ステンレスタグをつくる</h1>
      <p className="muted">
        文字や画像を入れると、仕上がりイメージをその場で確認できます。お支払い時はカードの与信（仮押さえ）のみで、
        データを確認してから決済を確定し、製作します。
      </p>
      {sp.canceled && <p className="notice">お支払いを中断しました。デザインを調整して、もう一度お進みください。</p>}
      <Designer products={products} />
    </>
  );
}
