import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin-auth";
import { db, Fee, listAllProducts, Order, STATUS_LABEL } from "@/lib/supabase";
import { FONTS, yen } from "@/lib/design";
import { headers } from "next/headers";
import { approveOrder, cancelFixRequest, createExtraFee, uploadOperatorFix, markShipped, rejectOrder, requestCustomerFix, saveNote, startProduction } from "../../actions";
import { LEVEL_LABEL } from "@/lib/preflight";
import { env } from "@/lib/env";
import CopyLink from "../../CopyLink";

export const dynamic = "force-dynamic";

const fmt = (s: string | null) => (s ? new Date(s).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "—");

export default async function OrderDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ m?: string }>;
}) {
  await requireAdmin();
  const [{ id }, { m }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { data: o } = await db().from("tag_orders").select("*").eq("id", id).maybeSingle<Order>();
  if (!o) notFound();
  const product = (await listAllProducts()).find((p) => p.id === o.product_id) as import("@/lib/design").Product | undefined;
  const { data: jobs } = await db().from("tag_jobs").select("id,status,laser,machine_id,created_at,started_at,finished_at").eq("order_id", id).order("created_at");
  const a = o.shipping_address;
  const fileUrl = (kind: string, dl = false) => `/admin/orders/${o.id}/file?kind=${kind}${dl ? "&dl" : ""}`;
  const { data: fees } = await db().from("tag_fees").select("*").eq("order_id", id).order("created_at").returns<Fee[]>();
  const h = await headers();
  const origin = env.siteUrl(`${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`);
  const fixUrl = o.fix_token ? `${origin}/fix/${o.fix_token}` : null;
  const authAgeDays = o.authorized_at ? (Date.now() - Date.parse(o.authorized_at)) / 86400e3 : 0;

  return (
    <>
      <p><Link href="/admin">← 注文一覧</Link></p>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1 style={{ flex: "none" }}>{o.order_no}</h1>
        <span className={`badge ${o.status}`} style={{ flex: "none" }}>{STATUS_LABEL[o.status]}</span>
      </div>
      {m && <p className="notice">{m}</p>}

      <div className="designer">
        <section className="card">
          <h2>入稿データ（黒＝刻印）</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fileUrl("engrave")} alt="彫刻データ" className="engrave-img" />
          <p className="muted">
            {product?.name}（{product?.width_mm}×{product?.height_mm}mm）・ 20px/mm
          </p>
          <div className="actions">
            <a className="btn secondary small" href={fileUrl("svg")}>SVG（実寸・LDS/LightBurn用）</a>
            <a className="btn secondary small" href={fileUrl("engrave", true)}>PNG</a>
            {o.source_image_path && <a className="btn secondary small" href={fileUrl("source", true)}>元画像</a>}
          </div>
          <h2 style={{ marginTop: 20 }}>デザイン内容</h2>
          <dl className="kv">
            <dt>文字</dt>
            <dd style={{ whiteSpace: "pre-wrap" }}>{o.design.text || "（なし）"}</dd>
            <dt>書体</dt>
            <dd>{FONTS[o.design.font].label}{o.design.bold ? "・太字" : ""}・{o.design.fontSizeMm}mm</dd>
            <dt>画像</dt>
            <dd>
              {o.design.image
                ? `しきい値 ${o.design.image.threshold}・大きさ ${Math.round(o.design.image.scale * 100)}%${o.design.image.invert ? "・反転" : ""}`
                : "（なし）"}
            </dd>
          </dl>

          <h2 style={{ marginTop: 20 }}>
            データチェック{" "}
            {o.preflight && <span className={`badge level-${o.preflight.level}`}>{LEVEL_LABEL[o.preflight.level]}</span>}
            {o.revision > 1 && <span className="muted" style={{ fontWeight: 400 }}> （お客様修正 {o.revision - 1}回目の版）</span>}
          </h2>
          {o.preflight?.issues.length ? (
            <ul className="issues">
              {o.preflight.issues.map((i) => (
                <li key={i.code} className={`issue ${i.level}`}>
                  <div className="issue-title">{i.title}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{o.preflight ? "指摘なし" : "記録なし"}</p>
          )}
          {o.preflight?.level === "warn" && <p className="muted">※ お客様は注意点を了承して進めています。</p>}
        </section>

        <section className="card">
          <h2>注文情報</h2>
          <dl className="kv">
            <dt>金額</dt>
            <dd>
              {yen(o.amount_jpy)} ＋ 送料 {yen(o.shipping_jpy)}
              {o.operator_fee_jpy > 0 && <> ＋ オペレーター修正 {yen(o.operator_fee_jpy)}</>} ＝{" "}
              <strong>{yen(o.amount_jpy + o.shipping_jpy + o.operator_fee_jpy)}</strong>
              {o.operator_fee_jpy > 0 && <span className="muted">（同じ与信に含む）</span>}
            </dd>
            <dt>お名前</dt>
            <dd>{o.customer_name ?? "—"}</dd>
            <dt>メール</dt>
            <dd>{o.customer_email ?? "—"}</dd>
            <dt>電話</dt>
            <dd>{o.phone ?? "—"}</dd>
            <dt>お届け先</dt>
            <dd>{a ? `〒${a.postal_code ?? ""} ${a.state ?? ""}${a.city ?? ""}${a.line1 ?? ""} ${a.line2 ?? ""}` : "—"}</dd>
            <dt>受付</dt>
            <dd>{fmt(o.created_at)}</dd>
            <dt>与信</dt>
            <dd style={authAgeDays > 5 && ["authorized", "awaiting_customer_fix", "operator_fixing", "awaiting_proof"].includes(o.status) ? { color: "var(--danger)", fontWeight: 700 } : undefined}>
              {fmt(o.authorized_at)}
              {["authorized", "awaiting_customer_fix", "operator_fixing", "awaiting_proof"].includes(o.status) && ` （${authAgeDays.toFixed(1)}日経過）`}
            </dd>
            <dt>確定</dt>
            <dd>{fmt(o.approved_at)}</dd>
            <dt>発送</dt>
            <dd>{fmt(o.shipped_at)}</dd>
            <dt>Stripe</dt>
            <dd style={{ wordBreak: "break-all" }}>{o.stripe_payment_intent_id ?? "—"}</dd>
            <dt>在庫</dt>
            <dd>
              {{ none: "引き当てなし（在庫管理外）", reserved: "部材を引き当て済み", consumed: "製作で使用済み", released: "引き当てを戻しました" }[o.stock_state]}
              {o.quantity > 1 && `（${o.quantity}個）`}
            </dd>
          </dl>

          {(o.operator_fix || o.operator_request) && (
            <div className="operator-opt">
              <strong>オペレーター修正のご要望</strong>
              <p style={{ whiteSpace: "pre-wrap", margin: "4px 0 0" }}>{o.operator_request ?? "（なし）"}</p>
            </div>
          )}

          <h2 style={{ marginTop: 20 }}>操作</h2>
          {(o.status === "operator_fixing" || o.status === "authorized") && (
            <form action={uploadOperatorFix} className={o.status === "operator_fixing" ? "operator-opt" : undefined} style={{ marginBottom: 12 }}>
              <input type="hidden" name="id" value={o.id} />
              <span className="label">
                {o.status === "operator_fixing" ? "修正したデータを登録してお客様に確認を依頼" : "店で直したデータに差し替えてお客様に確認を依頼"}
              </span>
              <p className="muted" style={{ marginTop: 0 }}>
                上の「PNG」をダウンロードして編集（白地に黒・サイズはそのまま）、または元画像から作り直したPNGを選んでください。
              </p>
              <input type="file" name="engrave" accept="image/png" required />
              <div className="field" style={{ marginTop: 8 }}>
                <label htmlFor="opmsg">お客様へのひとこと</label>
                <textarea id="opmsg" name="message" placeholder="例）背景を消し、お顔が明るく見えるよう調整しました。" />
              </div>
              <button className="btn block">登録して確認リンクを発行</button>
            </form>
          )}
          {o.status === "awaiting_proof" && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ marginTop: 0 }}>お客様の確認待ちです。このリンクを送ってください（OKなら「要確認」に戻り、再修正なら「オペレーター修正」に戻ります）。</p>
              {fixUrl && <CopyLink url={fixUrl} />}
            </div>
          )}
          {o.status === "authorized" && o.proof_ok_at && <p className="notice">お客様が修正データを確認済みです（{fmt(o.proof_ok_at)}）。</p>}
          {o.status === "awaiting_customer_fix" && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ marginTop: 0 }}>
                お客様の修正待ちです（依頼 {fmt(o.fix_requested_at)}）。このリンクをメールなどで送ってください。お客様が送信すると「要確認」に戻ります。
              </p>
              {fixUrl && <CopyLink url={fixUrl} />}
              {o.fix_message && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>伝えた内容：{o.fix_message}</p>}
              <form action={cancelFixRequest} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={o.id} />
                <button className="btn secondary small">修正依頼を取り消す</button>
              </form>
            </div>
          )}
          {["awaiting_customer_fix", "operator_fixing", "awaiting_proof"].includes(o.status) && (
            <form action={rejectOrder} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={o.id} />
              <input type="hidden" name="reason" value="修正対応中にキャンセル" />
              <button className="btn danger block">キャンセル：与信を取り消す</button>
            </form>
          )}
          {o.status === "authorized" && (
            <>
              <form action={approveOrder} style={{ marginBottom: 12 }}>
                <input type="hidden" name="id" value={o.id} />
                <button className="btn block">データOK：決済を確定して製作へ</button>
              </form>
              <form action={requestCustomerFix} style={{ marginBottom: 12 }}>
                <input type="hidden" name="id" value={o.id} />
                <div className="field">
                  <label htmlFor="message">お客様に修正をお願いする（無料・お客様が自分で直して再送）</label>
                  <textarea id="message" name="message" placeholder="例）お写真が暗く、お顔がつぶれてしまいます。「写真風」に切り替えるか、明るい写真への差し替えをお願いします。" />
                </div>
                <button className="btn secondary block">修正依頼のリンクを発行</button>
              </form>
              <form action={rejectOrder}>
                <input type="hidden" name="id" value={o.id} />
                <div className="field">
                  <label htmlFor="reason">却下する理由（お客様への連絡用メモ）</label>
                  <textarea id="reason" name="reason" placeholder="例）画像の解像度不足のため" />
                </div>
                <button className="btn danger block">却下：与信を取り消す</button>
              </form>
            </>
          )}
          {o.status === "approved" && (
            <form action={startProduction}>
              <input type="hidden" name="id" value={o.id} />
              <button className="btn block">製作を開始</button>
            </form>
          )}
          {(o.status === "approved" || o.status === "in_production") && (
            <form action={markShipped} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={o.id} />
              <button className="btn secondary block">発送済みにする</button>
            </form>
          )}
          {["awaiting_payment", "shipped", "canceled", "expired"].includes(o.status) && <p className="muted">この状態で行える操作はありません。</p>}

          <h2 style={{ marginTop: 20 }}>別払いの料金</h2>
          {fees?.length ? (
            <ul className="issues">
              {fees.map((f) => (
                <li key={f.id} className="issue">
                  <div>
                    {f.kind === "operator_fix" ? "オペレーター修正" : "追加料金"} {yen(f.amount_jpy)} ・{" "}
                    {{ pending: "未払い", paid: "支払い済み", canceled: "期限切れ・取消", refunded: "返金済み" }[f.status]}
                    {f.paid_at && <span className="muted">（{fmt(f.paid_at)}）</span>}
                  </div>
                  {f.note && <div className="muted" style={{ whiteSpace: "pre-wrap" }}>{f.note}</div>}
                  {f.status === "pending" && f.checkout_url && <CopyLink url={f.checkout_url} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">なし</p>
          )}
          {!["awaiting_payment", "canceled", "expired"].includes(o.status) && (
            <form action={createExtraFee} style={{ marginTop: 8 }}>
              <input type="hidden" name="id" value={o.id} />
              <span className="label">追加見積もりの支払いリンクを発行（「〜」の部分）</span>
              <div className="row">
                <input type="text" name="amount" inputMode="numeric" pattern="[0-9]*" placeholder="金額（円）" required />
                <input type="text" name="note" placeholder="内容（例：ロゴの描き起こし）" />
                <button className="btn secondary small" style={{ flex: "none" }}>発行</button>
              </div>
            </form>
          )}

          <form action={saveNote} style={{ marginTop: 20 }}>
            <input type="hidden" name="id" value={o.id} />
            <div className="field">
              <label htmlFor="note">メモ</label>
              <textarea id="note" name="note" defaultValue={o.admin_note ?? ""} />
            </div>
            <button className="btn secondary small">メモを保存</button>
          </form>

          {!!jobs?.length && (
            <>
              <h2 style={{ marginTop: 20 }}>製作ジョブ</h2>
              <ul className="muted">
                {jobs.map((j) => (
                  <li key={j.id}>{j.machine_id}（{j.laser === "fiber" ? "ファイバー" : "ダイオード"}）・ {j.status} ・ 登録 {fmt(j.created_at)}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </>
  );
}
