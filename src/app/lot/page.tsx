import type { Metadata } from "next";
import Link from "next/link";
import { listProducts } from "@/lib/supabase";
import { CATEGORY_LABEL, CATEGORIES, Product, yen } from "@/lib/design";
import Swatch from "../_components/Swatch";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "チーム・会社の記念品を小ロットで | Moku Veil",
  description:
    "卒団・卒園・退職・永年勤続・周年・お店のタグや名札まで。レーザー刻印なので版代はかからず、1個から、名簿にそって1つずつ名前を変えて作れます。全員分の仕上がりを画像で確かめてから製作します。",
};

// 用途ごとの入口。use はお問い合わせフォームの下書きに入る
const USES: { key: string; title: string; text: string; items: string; swatch: React.ComponentProps<typeof Swatch> }[] = [
  { key: "sotsudan", title: "卒団・部活の卒業", text: "チームのロゴと一人ひとりの名前・背番号を入れて。", items: "ドッグタグ・キーホルダー", swatch: { finish: "stainless", shape: "tag", text: "No.10", sub: "2027 卒団" } },
  { key: "sotsuen", title: "卒園・卒業", text: "園の名前と、子どもの名前・日付を残す記念品に。", items: "木のキーホルダー・コースター", swatch: { finish: "wood", shape: "round", text: "ひまわり組", sub: "2027.03" } },
  { key: "taishoku", title: "退職・送別", text: "職場のみんなから、名前と感謝の言葉を刻んで。", items: "タンブラー・ペン・革小物", swatch: { finish: "stainless", shape: "wrap", text: "Thank you", sub: "2027.03.31" } },
  { key: "kinzoku", title: "永年勤続・周年", text: "社名やロゴと、勤続年数・記念の日付を入れて。", items: "真鍮プレート・タンブラー", swatch: { finish: "brass", shape: "rect", text: "10th Anniversary", sub: "since 2017" } },
  { key: "shop", title: "お店のタグ・名札", text: "ショップタグ、スタッフの名札、ロゴ入りのコースターに。", items: "アルミ・木・革のタグ", swatch: { finish: "aluminum_black", shape: "rect", text: "STAFF", sub: "HADANO" } },
  { key: "novelty", title: "ノベルティ・景品", text: "展示会やゴルフコンペの景品を、少ない数から。", items: "コースター・キーホルダー", swatch: { finish: "cork", shape: "round", text: "LOGO", sub: "2027" } },
];

const MERITS: { title: string; text: string }[] = [
  { title: "版代はかかりません", text: "印刷のような版をつくらず、データから直接レーザーで刻みます。少ない数でも、1個あたりの値段は変わりません。" },
  { title: "1個ずつ名前を変えられます", text: "名簿にそって、名前・背番号・日付を1つずつ変えて刻みます。同じデザインのまま、全員分を作れます。" },
  { title: "全員分の仕上がりを確かめてから", text: "製作の前に、全員分の刻印イメージを画像でお送りします。名前の字や並びを確かめていただいてから刻みます。" },
  { title: "ロゴも刻めます", text: "チームや会社のロゴは、データをいただければそのまま刻めます。データが難しいときは、こちらで整えることもできます。" },
];

const STEPS: { title: string; text: string }[] = [
  { title: "ご相談", text: "用途、品物、おおよその数、お届け希望日をフォームで教えてください。" },
  { title: "お見積もり", text: "内容を確認して、品物と金額、お届けまでの見通しをメールでご案内します。" },
  { title: "名簿とデザイン", text: "名簿のファイルと、ロゴなどのデータをお送りいただきます。" },
  { title: "全員分の確認", text: "全員分の刻印イメージを画像でお送りします。直したいところはここで伺います。" },
  { title: "お支払い", text: "内容が確定したら、お支払いのご案内をお送りします。" },
  { title: "製作・発送", text: "お支払いの確認後、7営業日以内に発送します。数が多いときは、事前に日程をお知らせします。" },
];

const FAQ: { q: string; a: string }[] = [
  { q: "何個から注文できますか？", a: "1個から承ります。名前を変えない同じデザインの品を数個だけ、という場合は、注文画面からそのままご注文いただけます。" },
  { q: "版代やデザイン料はかかりますか？", a: "版代はかかりません。いただいたデータをそのまま刻める場合は、デザインの料金もかかりません。ロゴのデータを整える作業が必要なときは、内容に応じて事前にお見積もりします。" },
  { q: "名簿はどんな形で渡せばよいですか？", a: "下の名簿のひな形（CSV）をExcelなどで開いて、1行に1人分を入れてお送りください。お手持ちの名簿をそのままお送りいただいても、こちらで確認します。" },
  { q: "いつまでに相談すれば間に合いますか？", a: "全員分の確認が済んで、お支払いを確認してから7営業日以内に発送します。名簿の準備や確認のやり取りの時間も見て、お渡しの日の1か月前までのご相談をおすすめします。3月の卒団・卒園・送別に向けては、1月中のご相談が安心です。" },
  { q: "数が多いと安くなりますか？", a: "数量やお届けの条件に合わせて、お見積もりでご案内します。" },
  { q: "見本を見てから決められますか？", a: "素材や刻み方の見本については、ご相談の際にお知らせください。" },
  { q: "支払い方法は？", a: "クレジットカードでのお支払いをご案内しています。会社・団体での請求書払いをご希望の場合は、ご相談のときにお知らせください。" },
  { q: "名簿の個人情報はどう扱われますか？", a: "いただいた名簿は、刻印と発送のためだけに使います。詳しくはプライバシーポリシーをご覧ください。" },
];

async function safeProducts(): Promise<Product[] | null> {
  try {
    return await listProducts();
  } catch {
    return null;
  }
}

export default async function LotPage() {
  const products = await safeProducts();

  return (
    <div className="home lot">
      <section className="lot-hero">
        <p className="eyebrow">For teams &amp; companies</p>
        <h1 className="hero-title">
          <span className="nb">チームと会社の</span>
          <span className="nb">記念品を、</span>
          <br />
          1個から。
        </h1>
        <p className="hero-lead">
          卒団・卒園・退職・永年勤続・周年、お店のタグや名札まで。レーザーで刻むので版代はかからず、
          名簿にそって一人ひとりの名前を入れられます。全員分の仕上がりを確かめてから製作します。
        </p>
        <div className="hero-actions">
          <Link href="/contact?kind=matome" className="btn btn-lg">見積もりを相談する</Link>
          <a href="/templates/meibo.csv" className="btn btn-lg ghost" download>名簿のひな形（CSV）</a>
        </div>
        <ul className="hero-facts" aria-label="小ロットのご注文について">
          <li><strong>版代 0円</strong><span>少ない数でも同じ単価</span></li>
          <li><strong>1個から</strong><span>名前は1つずつ変えられます</span></li>
          <li><strong>7営業日以内</strong><span>確認とお支払いの後に発送</span></li>
        </ul>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Occasions</p>
          <h2 className="section-title">こんな記念品に</h2>
        </div>
        <div className="use-grid">
          {USES.map((u) => (
            <Link key={u.key} href={`/contact?kind=matome&use=${u.key}`} className="use-card">
              <div className="use-visual"><Swatch {...u.swatch} /></div>
              <div className="use-body">
                <h3>{u.title}</h3>
                <p>{u.text}</p>
                <span className="use-items">{u.items}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Why Moku Veil</p>
          <h2 className="section-title">少ない数でも、頼みやすく</h2>
        </div>
        <div className="merit-grid">
          {MERITS.map((m, i) => (
            <div key={m.title} className="merit">
              <span className="flow-no">{String(i + 1).padStart(2, "0")}</span>
              <h3>{m.title}</h3>
              <p>{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      {products && products.length > 0 && (
        <section className="home-section">
          <div className="section-head">
            <p className="eyebrow">Items</p>
            <h2 className="section-title">選べる品物と1個あたりの値段</h2>
            <p className="muted">税込・名入れ込みの値段です。送料は別にかかります。表にない品物や、お手持ちの品への刻印もご相談ください。</p>
          </div>
          <div className="lot-table-wrap">
            <table className="lot-table">
              <thead>
                <tr><th>種類</th><th>品物</th><th>大きさ</th><th>1個あたり</th></tr>
              </thead>
              <tbody>
                {CATEGORIES.flatMap((c) =>
                  products
                    .filter((p) => p.category === c)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>{CATEGORY_LABEL[c]}</td>
                        <td>{p.name}</td>
                        <td>{p.width_mm}×{p.height_mm}mm</td>
                        <td className="num">{yen(p.price_jpy)}</td>
                      </tr>
                    )),
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Flow</p>
          <h2 className="section-title">ご相談からお届けまで</h2>
        </div>
        <ol className="flow flow-6">
          {STEPS.map((s, i) => (
            <li key={s.title}>
              <span className="flow-no">STEP {String(i + 1).padStart(2, "0")}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="home-section lot-meibo">
        <div className="section-head">
          <p className="eyebrow">Name list</p>
          <h2 className="section-title">名簿のひな形</h2>
          <p>
            1行に1人分を入れてください。Excelで開けるCSVファイルです。項目が合わないときは、お手持ちの名簿をそのままお送りいただいてもかまいません。
          </p>
        </div>
        <div className="lot-table-wrap">
          <table className="lot-table">
            <thead>
              <tr><th>番号</th><th>刻む名前</th><th>読み（確認用）</th><th>背番号・学年など</th><th>品物</th><th>備考</th></tr>
            </thead>
            <tbody>
              <tr><td>1</td><td>HARUTO</td><td>はると</td><td>10</td><td>ドッグタグ</td><td></td></tr>
              <tr><td>2</td><td>山田 花子</td><td>やまだ はなこ</td><td>6年</td><td>ドッグタグ</td><td>旧字「髙」</td></tr>
            </tbody>
          </table>
        </div>
        <p style={{ marginTop: 16 }}>
          <a href="/templates/meibo.csv" className="btn secondary" download>名簿のひな形をダウンロード</a>
        </p>
        <p className="muted">
          名簿の整え方は<Link href="/articles/matome-chumon">名入れのまとめ注文の進め方</Link>でも解説しています。
        </p>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">FAQ</p>
          <h2 className="section-title">よくあるご質問</h2>
        </div>
        <div className="faq">
          {FAQ.map((f) => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="home-cta">
        <h2>まずは、数とお届け希望日だけでも</h2>
        <p>品物が決まっていなくてもかまいません。用途とおおよその数を伺って、合う品物をご提案します。</p>
        <Link href="/contact?kind=matome" className="btn btn-lg light">見積もりを相談する</Link>
      </section>
    </div>
  );
}
