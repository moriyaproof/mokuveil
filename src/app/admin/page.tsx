import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { db, Order, OrderStatus, STATUS_LABEL } from "@/lib/supabase";
import { yen } from "@/lib/design";
import { logout } from "./actions";
import { LEVEL_LABEL } from "@/lib/preflight";

export const dynamic = "force-dynamic";

const TABS: { key: string; label: string; statuses: OrderStatus[] }[] = [
  { key: "todo", label: "要確認", statuses: ["authorized"] },
  { key: "operator", label: "オペレーター修正", statuses: ["operator_fixing"] },
  { key: "customer", label: "お客様の対応待ち", statuses: ["awaiting_customer_fix", "awaiting_proof"] },
  { key: "production", label: "製作", statuses: ["approved", "in_production"] },
  { key: "shipped", label: "発送済み", statuses: ["shipped"] },
  { key: "closed", label: "キャンセル・期限切れ", statuses: ["canceled", "expired"] },
  { key: "pending", label: "支払い待ち", statuses: ["awaiting_payment"] },
];

const fmt = (s: string | null) =>
  s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const { tab = "todo" } = await searchParams;
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];

  const [{ data: orders, error }, counts] = await Promise.all([
    db()
      .from("tag_orders")
      .select("id,order_no,status,product_id,amount_jpy,shipping_jpy,operator_fee_jpy,operator_fix,customer_name,created_at,authorized_at,preflight,revision,proof_ok_at")
      .in("status", current.statuses)
      .order("created_at", { ascending: current.key === "todo" || current.key === "production" })
      .limit(200)
      .returns<Order[]>(),
    Promise.all(
      TABS.map(async (t) => {
        const { count } = await db().from("tag_orders").select("id", { count: "exact", head: true }).in("status", t.statuses);
        return count ?? 0;
      }),
    ),
  ]);
  if (error) throw error;

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ flex: "none" }}>注文管理</h1>
        <div className="row" style={{ flex: "none", gap: 8 }}>
          <Link href="/admin/products" className="btn secondary small">品物</Link>
          <Link href="/admin/inquiries" className="btn secondary small">お問い合わせ</Link>
          <Link href="/admin/materials" className="btn secondary small">資材・在庫</Link>
          <form action={logout}>
            <button className="btn secondary small">ログアウト</button>
          </form>
        </div>
      </div>
      <nav className="tabs">
        {TABS.map((t, i) => (
          <Link key={t.key} href={`/admin?tab=${t.key}`} aria-current={t.key === current.key ? "page" : undefined}>
            {t.label}（{counts[i]}）
          </Link>
        ))}
      </nav>
      {["todo", "customer", "operator"].includes(current.key) && (
        <p className="muted">カードの与信は約7日で失効します。与信から5日を過ぎた注文は赤字で表示しています。</p>
      )}
      <table>
        <thead>
          <tr>
            <th>注文番号</th>
            <th>状態</th>
            <th>チェック</th>
            <th>商品</th>
            <th>お客様</th>
            <th>金額</th>
            <th>与信日時</th>
          </tr>
        </thead>
        <tbody>
          {(orders ?? []).map((o) => {
            const old = ["authorized", "awaiting_customer_fix", "operator_fixing", "awaiting_proof"].includes(o.status) && o.authorized_at && Date.now() - Date.parse(o.authorized_at) > 5 * 86400e3;
            return (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`}>{o.order_no}</Link></td>
                <td><span className={`badge ${o.status}`}>{STATUS_LABEL[o.status]}</span></td>
                <td>
                  {o.preflight ? <span className={`badge level-${o.preflight.level}`}>{LEVEL_LABEL[o.preflight.level]}</span> : "—"}
                  {o.revision > 1 && <span className="muted"> 修正{o.revision - 1}回</span>}
                  {o.operator_fix && <span className="badge operator_fixing" style={{ marginLeft: 4 }}>OP</span>}
                  {o.proof_ok_at && <span className="muted"> 確認済</span>}
                </td>
                <td>{o.product_id}</td>
                <td>{o.customer_name ?? "—"}</td>
                <td>{yen(o.amount_jpy + o.shipping_jpy + o.operator_fee_jpy)}</td>
                <td style={old ? { color: "var(--danger)", fontWeight: 700 } : undefined}>{fmt(o.authorized_at)}</td>
              </tr>
            );
          })}
          {!orders?.length && (
            <tr><td colSpan={7} className="muted">該当する注文はありません</td></tr>
          )}
        </tbody>
      </table>
    </>
  );
}
