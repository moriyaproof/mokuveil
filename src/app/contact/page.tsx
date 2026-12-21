import type { Metadata } from "next";
import ContactForm from "./ContactForm";

export const metadata: Metadata = {
  title: "持ち込み・まとめ注文のご相談 | moku veil",
  description: "お手持ちの品への刻印や、名前を変えるまとめ注文のご相談はこちらから。内容を伺ってご案内します。",
};

// 小ロットページの用途ボタンから来たときの下書き
const USE_LABEL: Record<string, string> = {
  sotsudan: "卒団・部活の卒業記念品",
  sotsuen: "卒園・卒業記念品",
  taishoku: "退職・送別の記念品",
  kinzoku: "永年勤続・周年の記念品",
  shop: "お店のタグ・名札",
  novelty: "ノベルティ・景品",
};

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ kind?: string; use?: string }> }) {
  const { kind, use } = await searchParams;
  const k = kind === "mochikomi" || kind === "matome" ? kind : "other";
  const useLabel = use && USE_LABEL[use];
  const initialMessage = useLabel
    ? `用途：${useLabel}\nお届け希望日：\n名前を1つずつ変える：はい／いいえ\nロゴを入れる：はい／いいえ\n`
    : "";
  return (
    <div className="narrow">
      <p className="eyebrow">Contact</p>
      <h1>ご相談・お問い合わせ</h1>
      <p className="muted lead-sm">
        持ち込みの刻印や、数の多いご注文は、内容を伺ってからご案内します。1個からのご注文は、
        <a href="/order">注文画面</a>からそのままお進みいただけます。
      </p>
      <ContactForm initialKind={useLabel ? "matome" : k} initialMessage={initialMessage} />
    </div>
  );
}
