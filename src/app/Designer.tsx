"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  CATEGORIES,
  CATEGORY_LABEL,
  Category,
  Design,
  FINISH,
  FONTS,
  LASER_LABEL,
  FontKey,
  ImageOpts,
  MAX_TEXT_CHARS,
  MAX_TEXT_LINES,
  OPERATOR_FIX_BASE_JPY,
  Product,
  defaultDesign,
  defaultImageOpts,
  hasContent,
  yen,
} from "@/lib/design";
import { downscaleImage, drawPreview, layerMask, layerToPng, renderEngraveLayer } from "@/lib/render";
import { FIX_LABEL, FixKey, LEVEL_LABEL, SourceInfo, analyzeSource, autoContrast, runPreflight } from "@/lib/preflight";

const SHIPPING_JPY = 370; // 表示用。実際の送料はサーバー側（SHIPPING_JPY）で決定

type SourceState = { blob: Blob | null; bitmap: ImageBitmap; info: SourceInfo; isNew: boolean };

export type DesignerProps = {
  products: Product[];
  /** 修正モード：既存の注文の内容から始める */
  initial?: { productId: string; design: Design; sourceUrl: string | null };
  lockProduct?: boolean;
  submitUrl?: string;
  submitLabel?: string;
  mode?: "order" | "fix";
  /** 最初に開く品物の種類（/order?cat=wood など） */
  initialCategory?: Category;
};

export default function Designer({
  products,
  initial,
  lockProduct = false,
  submitUrl = "/api/orders",
  submitLabel = "この内容でお支払いへ進む",
  mode = "order",
  initialCategory,
}: DesignerProps) {
  const cats = CATEGORIES.filter((c) => products.some((p) => p.category === c));
  const firstOf = (c?: Category) => products.find((p) => (!c || p.category === c) && p.available !== 0) ?? products.find((p) => !c || p.category === c);
  const [productId, setProductId] = useState(initial?.productId ?? (firstOf(initialCategory && cats.includes(initialCategory) ? initialCategory : undefined) ?? products[0])?.id ?? "");
  const product = products.find((p) => p.id === productId) ?? products[0];
  const [cat, setCat] = useState<Category>(product?.category ?? "metal");
  const finish = FINISH[product.finish] ?? FINISH.stainless;
  const [design, setDesign] = useState<Design>(() => normalize(initial?.design ?? defaultDesign));
  const [source, setSource] = useState<SourceState | null>(null);
  const [showSafe, setShowSafe] = useState(true);
  const [agreed, setAgreed] = useState(mode === "fix");
  const [ackWarn, setAckWarn] = useState(false);
  const [operator, setOperator] = useState(false);
  const [operatorText, setOperatorText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fontTick, setFontTick] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  const set = (patch: Partial<Design>) => setDesign((d) => ({ ...d, ...patch }));
  const setImg = (patch: Partial<ImageOpts>) => setDesign((d) => (d.image ? { ...d, image: { ...d.image, ...patch } } : d));

  // 修正モード：前回の画像を読み込む
  useEffect(() => {
    if (!initial?.sourceUrl) return;
    let alive = true;
    fetch(initial.sourceUrl)
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => createImageBitmap(b))
      .then((bitmap) => alive && setSource({ blob: null, bitmap, info: analyzeSource(bitmap), isNew: false }))
      .catch(() => alive && setError("前回の画像を読み込めませんでした。画像を選び直してください。"));
    return () => {
      alive = false;
    };
  }, [initial?.sourceUrl]);

  // フォントを読み込んでから描き直す
  useEffect(() => {
    const family = FONTS[design.font].family;
    document.fonts.load(`${design.bold ? 700 : 400} 16px ${family}`, design.text || "あA1").then(() => setFontTick((t) => t + 1));
  }, [design.font, design.bold, design.text]);

  // 入稿と同じ解像度で描画 → 自動チェック（スライダー操作中は少し遅らせて重さを抑える）
  const deferred = useDeferredValue(design);
  const result = useMemo(() => {
    if (!product || typeof document === "undefined") return null;
    const d = source ? deferred : { ...deferred, image: null };
    const { canvas, meta } = renderEngraveLayer(product, d, source?.bitmap ?? null);
    const { report, thinHighlight } = runPreflight(product, d, source?.info ?? null, layerMask(canvas), meta);
    return { canvas, report, thinHighlight };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, deferred, source, fontTick]);

  useEffect(() => {
    const draw = () => {
      if (canvasRef.current && product && result)
        drawPreview(canvasRef.current, product, result.canvas, { showSafeArea: showSafe, highlight: result.thinHighlight });
    };
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [product, result, showSafe]);

  // チェック結果が変わったら「了承」は取り直す
  const reportKey = result?.report.issues.map((i) => i.code + i.level).join(",");
  useEffect(() => setAckWarn(false), [reportKey]);

  async function onFile(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return setError("PNG・JPEG・WebPの画像を選んでください");
    if (f.size > 20 * 1024 * 1024) return setError("画像は20MB以下にしてください");
    try {
      const { blob, bitmap } = await downscaleImage(f);
      const info = analyzeSource(bitmap);
      setSource({ blob, bitmap, info, isNew: true });
      setDesign((d) => ({ ...d, image: d.image ?? { ...defaultImageOpts } }));
    } catch {
      setError("画像を読み込めませんでした");
    }
  }

  function applyFix(k: FixKey) {
    const img = design.image;
    switch (k) {
      case "auto_contrast":
        if (source) setImg(autoContrast(source.info));
        break;
      case "photo_mode":
        setImg({ mode: "dither" });
        break;
      case "logo_mode":
        setImg({ mode: "threshold" });
        break;
      case "thicken":
        setImg({ thickenMm: Math.min(0.2, round2((img?.thickenMm ?? 0) + 0.05)) });
        break;
      case "despeckle":
        setImg({ despeckle: true });
        break;
      case "invert":
        setImg({ invert: !img?.invert });
        break;
      case "smaller_image":
        setImg({ scale: Math.max(0.2, round2((img?.scale ?? 1) * 0.75)) });
        break;
      case "reupload":
        fileRef.current?.click();
        break;
      case "fewer_text":
        textRef.current?.focus();
        textRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
        break;
    }
  }

  async function submit() {
    if (!product || !result) return;
    setBusy(true);
    setError(null);
    try {
      const d: Design = { ...design, image: source ? design.image : null };
      const family = FONTS[d.font].family;
      await document.fonts.load(`${d.bold ? 700 : 400} 16px ${family}`, d.text || "A");
      await document.fonts.ready;
      // 送信直前の最新状態で作り直す
      const { canvas, meta } = renderEngraveLayer(product, d, source?.bitmap ?? null);
      const { report } = runPreflight(product, d, source?.info ?? null, layerMask(canvas), meta);
      const useOperator = mode === "order" && operator;
      if (report.level === "ng" && !useOperator) throw new Error("製作できない項目があります。チェック結果をご確認ください");
      const png = await layerToPng(product, canvas);
      const fd = new FormData();
      fd.set("product_id", product.id);
      fd.set("design", JSON.stringify(d));
      fd.set("preflight", JSON.stringify(report));
      fd.set("engrave", png, "engrave.png");
      if (useOperator) {
        fd.set("operator_fix", "1");
        fd.set("operator_request", operatorText);
      }
      if (source && d.image) {
        if (source.isNew && source.blob) fd.set("source", source.blob, "source");
        else fd.set("keep_source", "1");
      }
      const res = await fetch(submitUrl, { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error ?? "送信に失敗しました");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
      setBusy(false);
    }
  }

  if (!product) return <p>現在お受けできる商品がありません。</p>;
  const report = result?.report;
  const canOperator = mode === "order" && (report?.level === "warn" || report?.level === "ng");
  const useOperator = canOperator && operator;
  const needsAck = report?.level === "warn" && !useOperator;
  const ready =
    hasContent(design, !!source) &&
    agreed &&
    !(mode === "order" && product.available === 0) &&
    (report?.level !== "ng" || useOperator) &&
    (!needsAck || ackWarn) &&
    (!useOperator || operatorText.trim().length > 0) &&
    !busy;
  const lines = design.text.split("\n").length;
  const img = source ? design.image : null;

  return (
    <div className="designer">
      <section className="card preview-card" aria-label="仕上がりイメージ">
        <canvas ref={canvasRef} className="preview-canvas" />
        <div className="preview-meta">
          <span className="muted">
            {product.shape === "wrap" ? "刻印範囲 " : ""}
            {product.width_mm}×{product.height_mm}mm ・ {finish.label}・{finish.mark}（{LASER_LABEL[product.laser]}）
            {product.shape === "wrap" && "・筒のまわりを横に展開した図です"}
          </span>
          <label className="check">
            <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} />
            刻印範囲を表示
          </label>
        </div>

        {report && hasContent(design, !!source) && (
          <div className={`check-panel ${report.level}`} aria-live="polite">
            <div className="check-head">
              <strong>データチェック</strong>
              <span className={`badge level-${report.level}`}>{LEVEL_LABEL[report.level]}</span>
            </div>
            {report.issues.length === 0 && <p className="muted">このまま製作できます。</p>}
            <ul className="issues">
              {report.issues.map((i) => (
                <li key={i.code} className={`issue ${i.level}`}>
                  <div className="issue-title">{i.title}</div>
                  <div className="muted">{i.detail}</div>
                  {i.fixes.length > 0 && (
                    <div className="actions" style={{ marginTop: 6 }}>
                      {i.fixes.map((f) => (
                        <button key={f} type="button" className="btn secondary small" onClick={() => applyFix(f)}>
                          {FIX_LABEL[f]}
                        </button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <section className="card" aria-label="デザイン">
        <div className="field">
          <span className="label">品物</span>
          {!lockProduct && cats.length > 1 && (
            <div className="cat-tabs" role="tablist" aria-label="品物の種類">
              {cats.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="tab"
                  aria-selected={c === cat}
                  className="cat-tab"
                  onClick={() => {
                    setCat(c);
                    const f = firstOf(c);
                    if (f) setProductId(f.id);
                  }}
                >
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
          )}
          <div className="choices products">
            {products
              .filter((p) => (lockProduct ? p.id === product.id : cats.length <= 1 || p.category === cat))
              .map((p) => (
                <button key={p.id} type="button" className="choice" aria-pressed={p.id === product.id} onClick={() => setProductId(p.id)} disabled={lockProduct || (mode === "order" && p.available === 0)}>
                  {p.name}
                  {mode === "order" && (
                    <small>
                      {yen(p.price_jpy)}
                      {p.available === 0 ? "・在庫切れ" : p.available != null && p.available <= 5 ? `・残り${p.available}個` : ""}
                    </small>
                  )}
                </button>
              ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="text">
            刻印する文字 <span className="muted">（{MAX_TEXT_LINES}行・{MAX_TEXT_CHARS}文字まで）</span>
          </label>
          <textarea
            id="text"
            ref={textRef}
            value={design.text}
            maxLength={MAX_TEXT_CHARS}
            placeholder={"例）POCHI\n090-0000-0000"}
            onChange={(e) => set({ text: e.target.value.split("\n").slice(0, MAX_TEXT_LINES).join("\n") })}
          />
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {lines}/{MAX_TEXT_LINES}行 ・ 大きすぎる場合は自動で縮小されます
          </p>
        </div>

        <div className="field">
          <span className="label">書体</span>
          <div className="row">
            <div className="choices">
              {(Object.keys(FONTS) as FontKey[]).map((k) => (
                <button key={k} type="button" className="choice" aria-pressed={design.font === k} onClick={() => set({ font: k })}>
                  {FONTS[k].label}
                </button>
              ))}
            </div>
            <label className="check">
              <input type="checkbox" checked={design.bold} onChange={(e) => set({ bold: e.target.checked })} />
              太字
            </label>
          </div>
        </div>

        <div className="field">
          <label htmlFor="size">文字の大きさ：{design.fontSizeMm.toFixed(1)}mm</label>
          <input id="size" type="range" min={1.5} max={12} step={0.5} value={design.fontSizeMm} onChange={(e) => set({ fontSizeMm: Number(e.target.value) })} />
        </div>

        <div className="field">
          <label htmlFor="file">画像（写真・ロゴ・イラストなど／任意）</label>
          <input id="file" ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.target.files?.[0])} />
          {img && (
            <div className="image-tools">
              <span className="label">仕上がり</span>
              <div className="choices" style={{ marginBottom: 10 }}>
                <button type="button" className="choice" aria-pressed={img.mode === "threshold"} onClick={() => setImg({ mode: "threshold" })}>
                  くっきり<small>ロゴ・文字・イラスト</small>
                </button>
                <button type="button" className="choice" aria-pressed={img.mode === "dither"} onClick={() => setImg({ mode: "dither" })}>
                  写真風<small>ペット・人物・風景</small>
                </button>
              </div>
              <Slider id="br" label="明るさ" value={img.brightness} min={-100} max={100} onChange={(v) => setImg({ brightness: v })} />
              <Slider id="ct" label="コントラスト" value={img.contrast} min={-100} max={100} onChange={(v) => setImg({ contrast: v })} />
              {img.mode === "threshold" && (
                <>
                  <Slider id="th" label="白黒の境目" value={img.threshold} min={1} max={254} onChange={(v) => setImg({ threshold: v })} />
                  <Slider id="tk" label="線の太さ" value={img.thickenMm} min={0} max={0.2} step={0.05} format={(v) => (v ? `+${v.toFixed(2)}mm` : "そのまま")} onChange={(v) => setImg({ thickenMm: v })} />
                </>
              )}
              <Slider id="sc" label="画像の大きさ" value={img.scale} min={0.2} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => setImg({ scale: v })} />
              <div className="choices" style={{ gap: 14 }}>
                <label className="check">
                  <input type="checkbox" checked={img.invert} onChange={(e) => setImg({ invert: e.target.checked })} />
                  白黒を反転
                </label>
                <label className="check">
                  <input type="checkbox" checked={img.autoTrim} onChange={(e) => setImg({ autoTrim: e.target.checked })} />
                  余白を詰める
                </label>
                {img.mode === "threshold" && (
                  <label className="check">
                    <input type="checkbox" checked={img.despeckle} onChange={(e) => setImg({ despeckle: e.target.checked })} />
                    細かい点を消す
                  </label>
                )}
              </div>
              <div className="actions" style={{ marginTop: 10 }}>
                {source && <button type="button" className="btn secondary small" onClick={() => source && setImg(autoContrast(source.info))}>明るさを自動補正</button>}
                <button type="button" className="btn secondary small" onClick={() => setImg({ ...defaultImageOpts, mode: img.mode, scale: img.scale })}>調整をリセット</button>
                <button type="button" className="btn secondary small" onClick={() => { setSource(null); set({ image: null }); if (fileRef.current) fileRef.current.value = ""; }}>
                  画像を外す
                </button>
              </div>
            </div>
          )}
        </div>

        {canOperator && (
          <div className="operator-opt">
            <label className="check">
              <input type="checkbox" checked={operator} onChange={(e) => setOperator(e.target.checked)} />
              <span>
                <strong>自分で直すのが難しい：オペレーターに修正を依頼する（+{yen(OPERATOR_FIX_BASE_JPY)}〜）</strong>
              </span>
            </label>
            {operator && (
              <>
                <p className="muted" style={{ margin: "6px 0" }}>
                  オペレーターがデータを修正し、確認用のリンクをお送りします。ご確認後に決済を確定して製作します。内容によっては追加のお見積もりをご案内します。
                </p>
                <textarea aria-label="オペレーターへのご要望" value={operatorText} maxLength={1000} onChange={(e) => setOperatorText(e.target.value)} placeholder="例）犬の顔がはっきり分かるようにしてほしい。背景は消してください。" />
              </>
            )}
          </div>
        )}

        {mode === "order" && (
          <div className="total">
            <span>小計（送料{yen(SHIPPING_JPY)}別）</span>
            <span>{yen(product.price_jpy + (useOperator ? OPERATOR_FIX_BASE_JPY : 0))}</span>
          </div>
        )}

        {needsAck && (
          <label className="check notice" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={ackWarn} onChange={(e) => setAckWarn(e.target.checked)} />
            <span>データチェックの注意点を確認し、仕上がりに影響する場合があることを了承して進めます。</span>
          </label>
        )}

        {mode === "order" && (
          <label className="check" style={{ marginBottom: 12 }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            <span>
              <a href="/legal/terms" target="_blank">ご利用規約</a>
              と<a href="/legal/privacy" target="_blank">プライバシーポリシー</a>
              に同意し、アップロードする画像・文字の権利を持っていることを確認しました（オーダー品のため、製作後の返品はできません）。
            </span>
          </label>
        )}

        {error && <p className="error">{error}</p>}
        {report?.level === "ng" && !useOperator && (
          <p className="error">
            「このままでは製作できません」の項目を直すと進めます。{canOperator && "ご自身で直すのが難しい場合は、オペレーター修正もご利用いただけます。"}
          </p>
        )}
        <button type="button" className="btn block" disabled={!ready} onClick={submit}>
          {busy ? "送信中…" : submitLabel}
        </button>
        {mode === "order" && (
          <p className="muted" style={{ marginTop: 8 }}>
            次の画面（Stripe）でカード情報とお届け先を入力します。
            {useOperator ? "オペレーター修正付きのため、お支払いと同時に決済が確定します。" : "この時点では与信のみで、確定はデータ確認後です。"}
          </p>
        )}
      </section>
    </div>
  );
}

function Slider(props: { id: string; label: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <div className="slider">
      <label htmlFor={props.id}>
        {props.label}：{props.format ? props.format(props.value) : props.value}
      </label>
      <input id={props.id} type="range" min={props.min} max={props.max} step={props.step ?? 1} value={props.value} onChange={(e) => props.onChange(Number(e.target.value))} />
    </div>
  );
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** 古い形式のデザイン（調整項目なし）にも既定値を補う */
function normalize(d: Design): Design {
  return { ...d, image: d.image ? { ...defaultImageOpts, ...{ autoTrim: false }, ...d.image } : null };
}
