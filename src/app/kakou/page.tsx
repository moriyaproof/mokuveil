import type { Metadata } from "next";
import Link from "next/link";
import Swatch from "../_components/Swatch";

export const metadata: Metadata = {
  title: "持ち込み・受託のレーザー刻印 | Moku Veil",
  description:
    "お手持ちの品や、自社の商品・部品へのレーザー刻印を1個から承ります。金属・木・竹・コルク・革に対応。版代はかからず、刻印のイメージとテスト彫りで確かめてから本番を刻みます。",
};

// 依頼の種類。use はお問い合わせフォームの下書きに入る（contact/page.tsx の KAKOU_LABEL と合わせる）
const CASES: { key: string; title: string; text: string; examples: string; swatch: React.ComponentProps<typeof Swatch> }[] = [
  { key: "kojin", title: "お手持ちの品に", text: "愛用の水筒やペン、道具、贈りものに、名前や日付を刻みます。", examples: "水筒・タンブラー・ペン・ナイフ・道具", swatch: { finish: "stainless", shape: "wrap", text: "K.MORIYA", sub: "since 2026" } },
  { key: "sakka", title: "作家・ショップの商品に", text: "自分の作品や仕入れた商品に、ロゴや名入れを外注したい方に。", examples: "革小物・木工品・アクセサリーのタグ", swatch: { finish: "leather", shape: "rect", text: "Atelier", sub: "handmade" } },
  { key: "shisaku", title: "試作・展示会用に", text: "量産の前の試作や、展示会・サンプル用を少ない数から。", examples: "プレート・ノベルティの試作", swatch: { finish: "wood", shape: "rect", text: "SAMPLE", sub: "prototype 01" } },
  { key: "serial", title: "番号・QRコードを", text: "道具や部品に、管理番号・シリアル・QRコードを1つずつ刻みます。", examples: "工具・備品・部品の管理番号", swatch: { finish: "aluminum_black", shape: "tag", text: "No.0128", sub: "TOOL-A" } },
];

const MATERIALS: { name: string; ok: string; note: string }[] = [
  { name: "金属", ok: "ステンレス・真鍮・アルミ（アルマイト）など", note: "ファイバーレーザーで刻みます。メッキや塗装の品は、仕上がりが変わるのでテスト彫りで確かめます。" },
  { name: "木・竹・コルク", ok: "無垢材・合板・竹・コルク", note: "焼き色で刻みます。木目や塗装の有無で色の濃さが変わります。" },
  { name: "革", ok: "本革（ヌメ革など）", note: "焼き色で刻みます。合成皮革は素材によってお受けできないことがあります。" },
  { name: "筒の形", ok: "水筒・タンブラー・ペンなど", note: "直径と、刻みたい面の長さを伺って、刻めるかを確かめます。" },
];

const NG: string[] = [
  "塩化ビニール（PVC）を含む素材など、加工で有害なガスが出るもの",
  "他社のロゴや商標、キャラクターなど、権利をお持ちでない図柄",
  "証明書・公的な書類や、他の製品になりすますための刻印",
  "火気・高温で危険のある品、汚れや中身の残った品",
];

// 料金。金額が決まったら price に入れる（null の間は「お見積もり」と表示）
const PRICES: { item: string; text: string; price: string | null }[] = [
  { item: "基本料金", text: "品物の固定と位置合わせ。1回のご依頼ごとにかかります。", price: null },
  { item: "刻印料", text: "1か所ごと。大きさと数量で変わります。", price: null },
  { item: "データの作成・修正", text: "ロゴを刻める形に整える作業。ai・svg・pdf などのデータをそのまま使えるときはかかりません。", price: "3,000円〜" },
  { item: "テスト彫り", text: "予備の品や端材に試しに刻みます。初めての素材のときにおすすめします。", price: null },
  { item: "返送料", text: "郵送でお預かりした品をお返しする送料です。", price: null },
];

const STEPS: { title: string; text: string }[] = [
  { title: "ご相談", text: "品物の素材・大きさ・刻みたい内容と数を、フォームで教えてください。写真があると確かめやすくなります。" },
  { title: "お見積もり", text: "刻めるかどうかと、金額・納期の見通しをメールでご案内します。" },
  { title: "品物のお預け", text: "郵送か、お持ち込みで品物をお預かりします。お持ち込みは事前にご予約ください。" },
  { title: "イメージとテスト彫り", text: "刻印のイメージを画像でお送りします。必要に応じて、予備の品でテスト彫りをします。" },
  { title: "お支払い", text: "内容が確定したら、お支払いのご案内をお送りします。" },
  { title: "刻印・お返し", text: "お支払いの確認後、7営業日以内にお返しします。数が多いときは、事前に日程をお知らせします。" },
];

const FAQ: { q: string; a: string }[] = [
  { q: "1個だけでも頼めますか？", a: "1個から承ります。版をつくらないので、少ない数でも版代はかかりません。" },
  { q: "刻めるかどうか分からない品でも相談できますか？", a: "はい。素材と大きさ、できれば写真を送っていただければ、刻めるかどうかを先にお答えします。刻めない場合は、その理由もお伝えします。" },
  { q: "加工で品物が傷んだらどうなりますか？", a: "お預かりした品は、刻印のイメージを確かめていただいてから刻みます。素材によっては焼け方や色が見本と変わることがあるため、初めての素材や替えのきかない品は、テスト彫りをおすすめしています。数が多いご依頼では、予備の品を数個ご用意いただくと安心です。万一のときの扱いは、お見積もりの際にご案内します。" },
  { q: "データはどんな形式で渡せばよいですか？", a: "ai・svg・pdf などの線のデータが、いちばんきれいに刻めます。画像（jpg・png）しかない場合は、こちらで刻める形に整えることもできます（データの作成・修正 3,000円〜）。" },
  { q: "番号やQRコードを1つずつ変えられますか？", a: "はい。一覧のファイル（Excel・CSV）をいただければ、1つずつ内容を変えて刻みます。" },
  { q: "お店や作家の商品として、継続して頼めますか？", a: "はい。同じ内容をくり返しご依頼いただく場合は、位置や設定を記録しておき、毎回同じ仕上がりで刻みます。数量や頻度に合わせてお見積もりします。" },
  { q: "持ち込みはできますか？", a: "できます。作業中のことがあるため、お越しになる前にフォームからご予約ください。郵送でのお預かりもできます。" },
  { q: "支払い方法は？", a: "クレジットカードでのお支払いをご案内しています。会社での請求書払いをご希望の場合は、ご相談のときにお知らせください。" },
];

export default function KakouPage() {
  return (
    <div className="home lot">
      <section className="lot-hero">
        <p className="eyebrow">Engraving service</p>
        <h1 className="hero-title">
          <span className="nb">お手持ちの品にも、</span>
          <br />
          <span className="nb">1個から刻みます。</span>
        </h1>
        <p className="hero-lead">
          愛用の道具や贈りもの、作家・ショップの商品、部品の管理番号まで。お預かりした品に、レーザーで名前やロゴ、番号を刻みます。
          刻めるかどうかの確認から、お気軽にご相談ください。
        </p>
        <div className="hero-actions">
          <Link href="/contact?kind=mochikomi" className="btn btn-lg">刻めるか相談する</Link>
          <a href="#price" className="btn btn-lg ghost">料金の考え方</a>
        </div>
        <ul className="hero-facts" aria-label="受託加工について">
          <li><strong>版代 0円</strong><span>データから直接刻みます</span></li>
          <li><strong>1個から</strong><span>番号も1つずつ変えられます</span></li>
          <li><strong>先に確認</strong><span>イメージとテスト彫りで</span></li>
        </ul>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Cases</p>
          <h2 className="section-title">こんなご依頼に</h2>
        </div>
        <div className="use-grid use-grid-4">
          {CASES.map((c) => (
            <Link key={c.key} href={`/contact?kind=mochikomi&use=${c.key}`} className="use-card">
              <div className="use-visual"><Swatch {...c.swatch} /></div>
              <div className="use-body">
                <h3>{c.title}</h3>
                <p>{c.text}</p>
                <span className="use-items">{c.examples}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Materials</p>
          <h2 className="section-title">刻める素材</h2>
          <p className="muted">金属はファイバーレーザー、木や革はダイオードレーザーで刻みます。刻める面の大きさは品物の形によって変わるので、ご相談のときに確かめます。</p>
        </div>
        <div className="lot-table-wrap">
          <table className="lot-table lot-table-wrapcol">
            <thead>
              <tr><th>素材</th><th>主な品</th><th>仕上がりと注意</th></tr>
            </thead>
            <tbody>
              {MATERIALS.map((m) => (
                <tr key={m.name}><td>{m.name}</td><td>{m.ok}</td><td>{m.note}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ng-box">
          <h3>お受けできないもの</h3>
          <ul>
            {NG.map((n) => <li key={n}>{n}</li>)}
          </ul>
        </div>
      </section>

      <section className="home-section" id="price">
        <div className="section-head">
          <p className="eyebrow">Price</p>
          <h2 className="section-title">料金の考え方</h2>
          <p className="muted">料金は、次の組み合わせで決まります。品物と内容を伺って、事前に合計の金額をお知らせします。お見積もりは無料です。</p>
        </div>
        <div className="lot-table-wrap">
          <table className="lot-table lot-table-wrapcol">
            <thead>
              <tr><th>項目</th><th>内容</th><th>料金</th></tr>
            </thead>
            <tbody>
              {PRICES.map((p) => (
                <tr key={p.item}>
                  <td>{p.item}</td>
                  <td>{p.text}</td>
                  <td className="num">{p.price ?? "お見積もり"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Flow</p>
          <h2 className="section-title">ご相談からお返しまで</h2>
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
        <h2>写真1枚からでも、ご相談ください</h2>
        <p>素材と大きさが分かれば、刻めるかどうかをお答えできます。チームや会社の記念品をまとめて作るときは<Link href="/lot" style={{ color: "inherit" }}>小ロットのページ</Link>もご覧ください。</p>
        <Link href="/contact?kind=mochikomi" className="btn btn-lg light">刻めるか相談する</Link>
      </section>
    </div>
  );
}
