"use client";

import { useEffect, useRef, useState } from "react";
import type { Product } from "@/lib/design";
import { drawPreview } from "@/lib/render";

/** オペレーターが作った刻印データ（白地に黒のPNG）をステンレス風に表示し、OK／再修正を受け付ける */
export default function ProofView({ token, product, engraveUrl }: { token: string; product: Product; engraveUrl: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [layer, setLayer] = useState<HTMLCanvasElement | null>(null);
  const [redo, setRedo] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d", { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const id = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < id.data.length; i += 4) {
        const dark = id.data[i] < 128;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = 0;
        id.data[i + 3] = dark ? 255 : 0;
      }
      ctx.putImageData(id, 0, 0);
      setLayer(c);
    };
    img.onerror = () => setError("データを読み込めませんでした。ページを再読み込みしてください");
    img.src = engraveUrl;
  }, [engraveUrl]);

  useEffect(() => {
    const draw = () => ref.current && layer && drawPreview(ref.current, product, layer);
    draw();
    window.addEventListener("resize", draw);
    return () => window.removeEventListener("resize", draw);
  }, [layer, product]);

  async function send(action: "ok" | "redo") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/fix/${token}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, comment }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.url) throw new Error(json.error ?? "送信に失敗しました");
      window.location.href = json.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : "送信に失敗しました");
      setBusy(false);
    }
  }

  return (
    <div className="designer">
      <section className="card preview-card">
        <canvas ref={ref} className="preview-canvas" />
        <p className="muted">{product.name} ・ 仕上がりイメージ（実際の濃淡は素材により多少異なります）</p>
      </section>
      <section className="card">
        <h2>この内容で製作してよろしいですか？</h2>
        {error && <p className="error">{error}</p>}
        <button type="button" className="btn block" disabled={busy || !layer} onClick={() => send("ok")}>
          この内容でOK（製作へ進む）
        </button>
        {!redo ? (
          <button type="button" className="btn secondary block" style={{ marginTop: 8 }} onClick={() => setRedo(true)}>
            もう一度直してほしい
          </button>
        ) : (
          <div style={{ marginTop: 16 }}>
            <div className="field">
              <label htmlFor="redo">直してほしい点</label>
              <textarea id="redo" value={comment} maxLength={1000} onChange={(e) => setComment(e.target.value)} placeholder="例）目のあたりをもう少し明るくしてほしい" />
            </div>
            <button type="button" className="btn secondary block" disabled={busy || !comment.trim()} onClick={() => send("redo")}>
              再修正を依頼する
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
