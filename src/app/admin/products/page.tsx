import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { listAllProducts } from "@/lib/supabase";
import { CATEGORIES, CATEGORY_LABEL, FINISH, LASER_LABEL, yen } from "@/lib/design";
import { saveProduct } from "./actions";

export const dynamic = "force-dynamic";

const SHAPE_LABEL = { dogtag: "ドッグタグ型", round: "丸", rect: "角（四角）", wrap: "筒形（展開した刻印範囲）" } as const;

export default async function Products({ searchParams }: { searchParams: Promise<{ m?: string; edit?: string; new?: string }> }) {
  await requireAdmin();
  const { m, edit, new: isNew } = await searchParams;
  const products = await listAllProducts();
  const p = products.find((x) => x.id === edit);
  const showForm = !!p || isNew === "1";

  return (
    <>
      <p><Link href="/admin">← 注文管理</Link></p>
      <h1>品物</h1>
      <p className="muted">注文画面に並ぶ品物です。「公開」にした品物だけがお客様に表示されます。価格が空欄の品物は公開できません。</p>
      {m && <p className="notice">{m}</p>}

      <section className="card" style={{ marginTop: 12 }}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0, flex: "none" }}>一覧</h2>
          <Link href="/admin/products?new=1#form" className="btn small" style={{ flex: "none" }}>品物を追加</Link>
        </div>
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table>
            <thead>
              <tr><th>品物</th><th>種類・素材</th><th>大きさ</th><th>価格</th><th>状態</th></tr>
            </thead>
            <tbody>
              {CATEGORIES.flatMap((c) =>
                products
                  .filter((x) => x.category === c)
                  .map((x) => (
                    <tr key={x.id} style={x.active ? undefined : { opacity: 0.6 }}>
                      <td>
                        <strong>{x.name}</strong>
                        <div className="muted" style={{ fontSize: ".8rem" }}>{x.id}</div>
                        <Link href={`/admin/products?edit=${x.id}#form`} style={{ fontSize: ".8rem" }}>編集</Link>
                      </td>
                      <td>{CATEGORY_LABEL[x.category]}<div className="muted" style={{ fontSize: ".8rem" }}>{FINISH[x.finish]?.label}・{LASER_LABEL[x.laser]}</div></td>
                      <td>{x.width_mm}×{x.height_mm}mm<div className="muted" style={{ fontSize: ".8rem" }}>{SHAPE_LABEL[x.shape]}{x.has_hole ? "・穴あり" : ""}</div></td>
                      <td>{x.price_jpy != null ? yen(x.price_jpy) : <span className="muted">未設定</span>}</td>
                      <td>{x.active ? <span className="badge level-ok">公開</span> : <span className="badge">非公開</span>}</td>
                    </tr>
                  )),
              )}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (
        <section className="card" id="form" style={{ marginTop: 16 }}>
          <h2>{p ? `「${p.name}」を編集` : "品物を追加"}</h2>
          <form action={saveProduct} className="admin-form">
            <div className="grid-2">
              <div className="field">
                <label htmlFor="id">ID（半角英数字・ハイフン）</label>
                <input id="id" name="id" type="text" defaultValue={p?.id} readOnly={!!p} required pattern="[a-z0-9][a-z0-9-]{1,40}" />
              </div>
              <div className="field">
                <label htmlFor="name">表示名</label>
                <input id="name" name="name" type="text" defaultValue={p?.name} required maxLength={100} />
              </div>
              <div className="field">
                <label htmlFor="category">種類</label>
                <select id="category" name="category" defaultValue={p?.category ?? "metal"}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="finish">素材（プレビューの色）</label>
                <select id="finish" name="finish" defaultValue={p?.finish ?? "stainless"}>
                  {Object.entries(FINISH).map(([k, f]) => <option key={k} value={k}>{f.label}（{f.mark}）</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="laser">レーザー</label>
                <select id="laser" name="laser" defaultValue={p?.laser ?? "fiber"}>
                  <option value="fiber">ファイバー（金属・塗装面）</option>
                  <option value="diode">ダイオード（木・竹・コルク・革）</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="shape">形</label>
                <select id="shape" name="shape" defaultValue={p?.shape ?? "rect"}>
                  {Object.entries(SHAPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="width_mm">幅（mm）※丸は直径</label>
                <input id="width_mm" name="width_mm" type="number" step="0.1" min={5} max={300} defaultValue={p?.width_mm} required />
              </div>
              <div className="field">
                <label htmlFor="height_mm">高さ（mm）※丸は不要</label>
                <input id="height_mm" name="height_mm" type="number" step="0.1" min={3} max={300} defaultValue={p?.height_mm} />
              </div>
              <div className="field">
                <label htmlFor="price_jpy">価格（円・税込）※未定なら空欄</label>
                <input id="price_jpy" name="price_jpy" type="number" min={1} step={1} defaultValue={p?.price_jpy ?? undefined} />
              </div>
              <div className="field">
                <label htmlFor="sort">並び順（小さいほど前）</label>
                <input id="sort" name="sort" type="number" step={1} defaultValue={p?.sort ?? 0} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="description">メモ（お客様には表示されません）</label>
              <input id="description" name="description" type="text" maxLength={500} defaultValue={p?.description ?? ""} />
            </div>
            <label className="check"><input type="checkbox" name="has_hole" defaultChecked={p?.has_hole ?? true} />吊り穴あり（筒形は無視）</label>
            <label className="check"><input type="checkbox" name="active" defaultChecked={p?.active ?? false} />公開する（注文画面に表示）</label>
            <div className="actions" style={{ marginTop: 12 }}>
              <button type="submit" className="btn">保存する</button>
              <Link href="/admin/products" className="btn secondary">閉じる</Link>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
