"use client";

import { useState } from "react";

type Kind = "mochikomi" | "matome" | "other";
const KINDS: { key: Kind; label: string; hint: string }[] = [
  { key: "mochikomi", label: "持ち込み・受託加工", hint: "品物の素材・形・刻みたい面の大きさ、刻みたい文字を教えてください。写真がある場合は、返信のメールでお送りいただけます。" },
  { key: "matome", label: "まとめ注文", hint: "品物、おおよその数、名前を変えるかどうか、お届け希望日を教えてください。" },
  { key: "other", label: "その他", hint: "ご質問やご要望をお書きください。" },
];

export default function ContactForm({ initialKind, initialMessage = "" }: { initialKind: Kind; initialMessage?: string }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hint = KINDS.find((k) => k.key === kind)!.hint;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fd = new FormData(e.currentTarget);
    const body = Object.fromEntries(fd.entries());
    try {
      const res = await fetch("/api/inquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, kind }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? "送信に失敗しました");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "送信に失敗しました");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="card form-done">
        <h2>お問い合わせを受け付けました</h2>
        <p>内容を確認して、ご入力のメールアドレスにご連絡します。</p>
      </div>
    );
  }

  return (
    <form className="card contact-form" onSubmit={onSubmit}>
      <div className="field">
        <span className="label">ご相談の種類</span>
        <div className="seg" role="radiogroup">
          {KINDS.map((k) => (
            <button key={k.key} type="button" role="radio" aria-checked={kind === k.key} className="seg-btn" onClick={() => setKind(k.key)}>
              {k.label}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 8 }}>{hint}</p>
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor="name">お名前（会社・団体名）<em>必須</em></label>
          <input id="name" name="name" type="text" required maxLength={100} autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="email">メールアドレス<em>必須</em></label>
          <input id="email" name="email" type="email" required maxLength={200} autoComplete="email" />
        </div>
        <div className="field">
          <label htmlFor="phone">電話番号</label>
          <input id="phone" name="phone" type="tel" maxLength={40} autoComplete="tel" />
        </div>
        <div className="field">
          <label htmlFor="quantity">数量（おおよそ）</label>
          <input id="quantity" name="quantity" type="number" min={1} max={100000} inputMode="numeric" />
        </div>
      </div>
      <div className="field">
        <label htmlFor="item">品物</label>
        <input id="item" name="item" type="text" maxLength={200} placeholder={kind === "mochikomi" ? "例：ステンレスの水筒（直径7cm）" : "例：木製コースター"} />
      </div>
      <div className="field">
        <label htmlFor="message">ご相談内容<em>必須</em></label>
        <textarea id="message" name="message" required maxLength={4000} rows={6} defaultValue={initialMessage} />
      </div>
      <div className="hp" aria-hidden="true">
        <label htmlFor="website">website</label>
        <input id="website" name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      <p className="muted">ご入力の内容は、このお問い合わせへの回答のためだけに使います（<a href="/legal/privacy" target="_blank">プライバシーポリシー</a>）。</p>
      {error && <p className="notice error">{error}</p>}
      <button type="submit" className="btn btn-lg" disabled={busy}>{busy ? "送信中…" : "この内容で送信する"}</button>
    </form>
  );
}
