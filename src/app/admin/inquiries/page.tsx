import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { updateInquiry } from "./actions";

export const dynamic = "force-dynamic";

type Inquiry = {
  id: string;
  kind: "mochikomi" | "matome" | "other";
  name: string;
  email: string;
  phone: string | null;
  quantity: number | null;
  item: string | null;
  message: string;
  status: "new" | "replied" | "closed";
  admin_note: string | null;
  created_at: string;
};

const KIND = { mochikomi: "持ち込み・受託", matome: "まとめ注文", other: "その他" } as const;
const STATUS = { new: "未対応", replied: "返信済み", closed: "完了" } as const;
const fmt = (s: string) => new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function Inquiries({ searchParams }: { searchParams: Promise<{ m?: string; all?: string }> }) {
  await requireAdmin();
  const { m, all } = await searchParams;
  let q = db().from("tag_inquiries").select("*").order("created_at", { ascending: false }).limit(200);
  if (!all) q = q.neq("status", "closed");
  const { data, error } = await q.returns<Inquiry[]>();
  const rows = data ?? [];

  return (
    <>
      <p><Link href="/admin">← 注文管理</Link></p>
      <h1>お問い合わせ</h1>
      <p className="muted">
        ホームと記事の「ご相談」フォームから届いた内容です。返信はメールで行い、ここで状態を更新してください。
        {all ? <Link href="/admin/inquiries"> 完了を隠す</Link> : <Link href="/admin/inquiries?all=1"> 完了も表示</Link>}
      </p>
      {m && <p className="notice">{m}</p>}
      {error && <p className="notice error">読み込めませんでした：{error.message}</p>}
      {rows.length === 0 && <p className="muted">まだお問い合わせはありません。</p>}
      {rows.map((r) => (
        <section key={r.id} className="card" style={{ marginTop: 12 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <strong style={{ flex: "none" }}>{KIND[r.kind]}｜{r.name}</strong>
            <span className="muted" style={{ flex: "none" }}>{fmt(r.created_at)}・{STATUS[r.status]}</span>
          </div>
          <p className="muted" style={{ margin: "4px 0" }}>
            <a href={`mailto:${r.email}`}>{r.email}</a>
            {r.phone && `・${r.phone}`}
            {r.quantity && `・数量 ${r.quantity}`}
            {r.item && `・品物：${r.item}`}
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>{r.message}</p>
          <form action={updateInquiry} className="row">
            <input type="hidden" name="id" value={r.id} />
            <select name="status" defaultValue={r.status} style={{ flex: "none" }}>
              {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="text" name="admin_note" defaultValue={r.admin_note ?? ""} placeholder="メモ（社内用）" maxLength={2000} />
            <button type="submit" className="btn small" style={{ flex: "none" }}>更新</button>
          </form>
        </section>
      ))}
    </>
  );
}
