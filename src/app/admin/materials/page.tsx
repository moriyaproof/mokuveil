import Link from "next/link";
import { requireAdmin } from "@/lib/admin-auth";
import { db } from "@/lib/supabase";
import { MATERIAL_KIND_LABEL, Material, MOVE_LABEL, productAvailability } from "@/lib/stock";
import { yen } from "@/lib/design";
import { moveStock, saveMaterial, setComponent } from "./actions";

export const dynamic = "force-dynamic";

const fmt = (s: string) => new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function Materials({ searchParams }: { searchParams: Promise<{ m?: string; edit?: string }> }) {
  await requireAdmin();
  const { m, edit } = await searchParams;
  const [{ data: materials }, { data: products }, { data: comps }, { data: moves }, avail] = await Promise.all([
    db().from("tag_materials").select("*").order("kind").order("id").returns<Material[]>(),
    db().from("tag_products").select("id,name,active").order("sort"),
    db().from("tag_product_components").select("product_id,material_id,qty"),
    db().from("tag_stock_moves").select("id,material_id,kind,qty,reserved_delta,order_id,note,created_at").order("id", { ascending: false }).limit(50),
    productAvailability(),
  ]);
  const mats = materials ?? [];
  const editing = mats.find((x) => x.id === edit);
  const low = mats.filter((x) => x.active && x.on_hand - x.reserved < x.reorder_point);

  return (
    <>
      <p><Link href="/admin">← 注文管理</Link></p>
      <h1>資材・在庫</h1>
      {m && <p className="notice">{m}</p>}
      {low.length > 0 && (
        <div className="notice" style={{ borderColor: "#fda29b", background: "#fef3f2" }}>
          <strong>発注が必要です：</strong>
          {low.map((x) => `${x.name}（売れる数 ${x.on_hand - x.reserved} ／ 発注点 ${x.reorder_point}${x.reorder_qty ? `・目安 ${x.reorder_qty}${x.unit}` : ""}）`).join("、")}
        </div>
      )}

      <section className="card" style={{ marginTop: 12 }}>
        <h2>資材の在庫</h2>
        {mats.length === 0 ? (
          <p className="muted">まだ資材がありません。下のフォームから登録してください。</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr><th>資材</th><th>実在庫</th><th>引き当て</th><th>売れる数</th><th>発注点</th><th>仕入れ</th><th>入荷・廃棄・棚卸</th></tr>
              </thead>
              <tbody>
                {mats.map((x) => {
                  const free = x.on_hand - x.reserved;
                  return (
                    <tr key={x.id} style={x.active ? undefined : { opacity: 0.5 }}>
                      <td>
                        <strong>{x.name}</strong>
                        <div className="muted" style={{ fontSize: ".8rem" }}>{x.id}・{MATERIAL_KIND_LABEL[x.kind]}</div>
                        <Link href={`/admin/materials?edit=${x.id}#form`} style={{ fontSize: ".8rem" }}>編集</Link>
                      </td>
                      <td>{x.on_hand}{x.unit}</td>
                      <td>{x.reserved}</td>
                      <td style={{ fontWeight: 700, color: free < x.reorder_point ? "var(--danger)" : undefined }}>{free}</td>
                      <td>{x.reorder_point}</td>
                      <td style={{ fontSize: ".85rem" }}>
                        {x.unit_cost_jpy != null && <div>{yen(x.unit_cost_jpy)}</div>}
                        {x.supplier && <div className="muted">{x.supplier}</div>}
                        {x.lead_days != null && <div className="muted">{x.lead_days}日</div>}
                      </td>
                      <td>
                        <form action={moveStock} className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                          <input type="hidden" name="material_id" value={x.id} />
                          <select name="kind" aria-label="操作" defaultValue="receive" style={{ flex: "none" }}>
                            <option value="receive">入荷</option>
                            <option value="scrap">廃棄（彫り損じ等）</option>
                            <option value="adjust">棚卸（実数を入力）</option>
                          </select>
                          <input name="qty" type="number" min={0} required aria-label="数量" style={{ width: "6em", flex: "none" }} />
                          <input name="note" placeholder="メモ" aria-label="メモ" style={{ minWidth: "8em" }} />
                          <button className="btn small" style={{ flex: "none" }}>登録</button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card" style={{ marginTop: 12 }} id="form">
        <h2>{editing ? `資材を編集：${editing.name}` : "資材を登録"}</h2>
        <form action={saveMaterial} key={editing?.id ?? "new"}>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="field"><label>ID（英数字）</label><input name="id" required defaultValue={editing?.id} readOnly={!!editing} placeholder="jetstream-black" /></div>
            <div className="field"><label>名前</label><input name="name" required defaultValue={editing?.name} placeholder="ジェットストリーム 0.7 黒" /></div>
            <div className="field">
              <label>種類</label>
              <select name="kind" defaultValue={editing?.kind ?? "blank"}>
                {Object.entries(MATERIAL_KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="field"><label>単位</label><input name="unit" defaultValue={editing?.unit ?? "個"} /></div>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="field"><label>発注点</label><input name="reorder_point" type="number" min={0} defaultValue={editing?.reorder_point ?? 0} /></div>
            <div className="field"><label>発注数の目安</label><input name="reorder_qty" type="number" min={0} defaultValue={editing?.reorder_qty ?? 0} /></div>
            <div className="field"><label>仕入れ値（円）</label><input name="unit_cost_jpy" type="number" min={0} defaultValue={editing?.unit_cost_jpy ?? ""} /></div>
            <div className="field"><label>届くまで（日）</label><input name="lead_days" type="number" min={0} defaultValue={editing?.lead_days ?? ""} /></div>
          </div>
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="field"><label>仕入れ先</label><input name="supplier" defaultValue={editing?.supplier ?? ""} /></div>
            <div className="field"><label>メモ</label><input name="note" defaultValue={editing?.note ?? ""} /></div>
          </div>
          <p className="muted" style={{ marginTop: 0 }}>在庫数は「入荷」「棚卸」で入れてください（ここでは変わりません）。</p>
          <button className="btn">{editing ? "保存" : "登録"}</button>
          {editing && <Link href="/admin/materials" className="btn secondary" style={{ marginLeft: 8 }}>やめる</Link>}
        </form>
      </section>

      <section className="card" style={{ marginTop: 12 }}>
        <h2>商品の部材構成</h2>
        <p className="muted">1個つくるのに使う資材です。登録した商品は、資材の在庫から「売れる数」が決まり、なくなるとサイトで在庫切れになります。部材が未登録の商品は在庫管理なしで売れます。</p>
        <table>
          <thead><tr><th>商品</th><th>使う資材</th><th>売れる数</th></tr></thead>
          <tbody>
            {(products ?? []).map((p) => {
              const list = (comps ?? []).filter((c) => c.product_id === p.id);
              const a = avail.get(p.id);
              return (
                <tr key={p.id}>
                  <td><strong>{p.name}</strong><div className="muted" style={{ fontSize: ".8rem" }}>{p.id}{p.active ? "" : "・販売停止"}</div></td>
                  <td>
                    {list.length === 0 && <span className="muted">未登録（在庫管理なし）</span>}
                    {list.map((c) => (
                      <form key={c.material_id} action={setComponent} className="row" style={{ gap: 6, marginBottom: 4 }}>
                        <input type="hidden" name="product_id" value={p.id} />
                        <input type="hidden" name="material_id" value={c.material_id} />
                        <span style={{ flex: "none", minWidth: "10em" }}>{mats.find((x) => x.id === c.material_id)?.name ?? c.material_id}</span>
                        <span style={{ flex: "none" }}>×</span>
                        <input name="qty" type="number" min={0} defaultValue={c.qty} aria-label="数量" style={{ width: "5em", flex: "none" }} />
                        <button className="btn secondary small" style={{ flex: "none" }}>更新</button>
                        <span className="muted" style={{ fontSize: ".8rem" }}>0で外す</span>
                      </form>
                    ))}
                    {mats.length > 0 && (
                      <form action={setComponent} className="row" style={{ gap: 6, marginTop: 6 }}>
                        <input type="hidden" name="product_id" value={p.id} />
                        <select name="material_id" aria-label="資材" style={{ flex: "none" }}>
                          {mats.filter((x) => !list.some((c) => c.material_id === x.id)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                        <span style={{ flex: "none" }}>×</span>
                        <input name="qty" type="number" min={1} defaultValue={1} aria-label="数量" style={{ width: "5em", flex: "none" }} />
                        <button className="btn secondary small" style={{ flex: "none" }}>追加</button>
                      </form>
                    )}
                  </td>
                  <td style={{ fontWeight: 700, color: a === 0 ? "var(--danger)" : undefined }}>{a == null ? "—" : a === 0 ? "在庫切れ" : a}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="card" style={{ marginTop: 12 }}>
        <h2>在庫の動き（最新50件）</h2>
        {(moves ?? []).length === 0 ? <p className="muted">まだありません。</p> : (
          <table>
            <thead><tr><th>日時</th><th>資材</th><th>内容</th><th>実在庫</th><th>引き当て</th><th>注文・メモ</th></tr></thead>
            <tbody>
              {(moves ?? []).map((v) => (
                <tr key={v.id}>
                  <td>{fmt(v.created_at)}</td>
                  <td>{mats.find((x) => x.id === v.material_id)?.name ?? v.material_id}</td>
                  <td>{MOVE_LABEL[v.kind] ?? v.kind}</td>
                  <td>{v.qty ? (v.qty > 0 ? `+${v.qty}` : v.qty) : ""}</td>
                  <td>{v.reserved_delta ? (v.reserved_delta > 0 ? `+${v.reserved_delta}` : v.reserved_delta) : ""}</td>
                  <td>
                    {v.order_id && <Link href={`/admin/orders/${v.order_id}`}>注文</Link>}
                    {v.note && <span className="muted"> {v.note}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
