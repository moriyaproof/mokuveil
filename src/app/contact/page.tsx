import type { Metadata } from "next";
import ContactForm from "./ContactForm";

export const metadata: Metadata = {
  title: "持ち込み・まとめ注文のご相談 | moku veil",
  description: "お手持ちの品への刻印や、名前を変えるまとめ注文のご相談はこちらから。内容を伺ってご案内します。",
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  const k = kind === "mochikomi" || kind === "matome" ? kind : "other";
  return (
    <div className="narrow">
      <p className="eyebrow">Contact</p>
      <h1>ご相談・お問い合わせ</h1>
      <p className="muted lead-sm">
        持ち込みの刻印や、数の多いご注文は、内容を伺ってからご案内します。1個からのご注文は、
        <a href="/order">注文画面</a>からそのままお進みいただけます。
      </p>
      <ContactForm initialKind={k} />
    </div>
  );
}
