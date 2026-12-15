import type { Metadata } from "next";
import { listProducts } from "@/lib/supabase";
import { CATEGORIES, Category } from "@/lib/design";
import Designer from "../Designer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "名入れの注文 | moku veil",
  description: "文字や画像を入れて、仕上がりイメージを確かめながら名入れを注文できます。1個から、データの確認後に決済を確定します。",
};

export default async function OrderPage({ searchParams }: { searchParams: Promise<{ canceled?: string; cat?: string }> }) {
  const [products, sp] = await Promise.all([listProducts(), searchParams]);
  const cat = CATEGORIES.includes(sp.cat as Category) ? (sp.cat as Category) : undefined;
  return (
    <>
      <p className="eyebrow">Order</p>
      <h1>名入れの品をつくる</h1>
      <p className="muted lead-sm">
        文字や画像を入れると、仕上がりイメージをその場で確認できます。お支払いはカードの仮押さえのみで、
        データを人が確認してから決済を確定し、製作します。1個から承り、決済確定から7営業日以内に発送します。
      </p>
      {sp.canceled && <p className="notice">お支払いを中断しました。デザインを調整して、もう一度お進みください。</p>}
      {products.length === 0 ? (
        <p className="notice">ただいま注文を受け付けている品物がありません。</p>
      ) : (
        <Designer products={products} initialCategory={cat} />
      )}
    </>
  );
}
