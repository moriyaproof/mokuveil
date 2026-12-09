"use client";

import { useState } from "react";
import { OPERATOR_FIX_BASE_JPY, yen } from "@/lib/design";

export default function OperatorRequest({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/fix/${token}/operator`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request: text }),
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
    <div className="card operator-box">
      <h2 style={{ marginBottom: 4 }}>ご自身で直すのが難しい場合</h2>
      <p className="muted" style={{ marginTop: 0 }}>
        オペレーターが代わりにデータを修正します（<strong>{yen(OPERATOR_FIX_BASE_JPY)}〜</strong>
        ・内容により追加のお見積もり）。修正したデータをご確認いただいてから製作に入ります。
      </p>
      {!open ? (
        <button type="button" className="btn secondary" onClick={() => setOpen(true)}>
          オペレーターに修正を依頼する
        </button>
      ) : (
        <>
          <div className="field">
            <label htmlFor="op-req">ご要望</label>
            <textarea id="op-req" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="例）犬の顔がはっきり分かるようにしてほしい。背景は消してください。" />
          </div>
          <p className="muted">
            お支払い（{yen(OPERATOR_FIX_BASE_JPY)}）の時点で、ご注文本体の決済も確定します。オペレーターの修正後にキャンセルされる場合、修正料金は返金できません。
          </p>
          {error && <p className="error">{error}</p>}
          <button type="button" className="btn" disabled={busy || !text.trim()} onClick={submit}>
            {busy ? "送信中…" : `${yen(OPERATOR_FIX_BASE_JPY)}を支払って依頼する`}
          </button>
        </>
      )}
    </div>
  );
}
