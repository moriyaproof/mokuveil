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

// 料金（税込）。2026-12 の料金案どおり
const PRICES: { item: string; text: string; price: string }[] = [
  { item: "基本料金", text: "品物の固定と位置合わせ。1回のご依頼ごとにかかり、同じご依頼の2個目からはかかりません。", price: "1,100円" },
  { item: "刻印料", text: "1か所ごと。大きさと数で決まります（下の表）。", price: "1,100円〜" },
  { item: "番号・名前の変更", text: "一覧のファイルにそって、1つずつ内容を変えて刻みます。", price: "追加なし" },
  { item: "データの作成・修正", text: "ロゴを刻める形に整える作業。ai・svg・pdf などのデータをそのまま使えるときはかかりません。", price: "3,000円〜" },
  { item: "テスト彫り", text: "予備の品や端材に試しに刻みます。そのまま本番もご依頼いただいたときは、刻印料から差し引きます。", price: "1,100円" },
  { item: "返送料", text: "郵送でお預かりした品を、追跡できる方法でお返しします。", price: "実費" },
];

// 刻印料（1か所あたり・税込）。列は数量 1〜9 / 10〜29 / 30〜99 / 100〜
const QTY = ["1〜9個", "10〜29個", "30〜99個", "100個〜"];
const ENGRAVE: { size: string; note: string; prices: string[] }[] = [
  { size: "S", note: "30×30mmまで（名前・日付）", prices: ["1,100円", "770円", "550円", "お見積もり"] },
  { size: "M", note: "60×60mmまで（ロゴ・短い文）", prices: ["1,650円", "1,100円", "880円", "お見積もり"] },
  { size: "L", note: "100×100mmまで（大きなロゴ・筒の一周）", prices: ["2,200円", "1,650円", "1,320円", "お見積もり"] },
];

const EXAMPLES: { case: string; calc: string; total: string }[] = [
  { case: "水筒1本に名前（S）", calc: "1,100＋1,100", total: "2,200円" },
  { case: "作家の革タグ50個にロゴ（M）", calc: "1,100＋880×50", total: "45,100円（1個 約900円）" },
  { case: "工具80個に管理番号（S・番号は1つずつ）", calc: "1,100＋550×80", total: "45,100円（1個 約560円）" },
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
  { q: "加工で品物が傷んだらどうなりますか？", a: "刻む前に、刻印のイメージを画像で確かめていただきます。初めての素材や替えのきかない品は、テスト彫りをおすすめしています。10個以上のご依頼では、予備をおよそ1割（最低1個）ご用意ください。こちらのミス（確かめたイメージと位置や字が違う）は、やり直せる品なら無料でやり直し、やり直せない品はその品の加工料金を返金します。品物そのものの代金の補償はしていません。テスト彫りで確かめた範囲の、素材による色や焼け方の違いは対象外です。" },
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
          <a href="#price" className="btn btn-lg ghost">料金を見る</a>
        </div>
        <ul className="hero-facts" aria-label="受託加工について">
          <li><strong>版代 0円</strong><span>データから直接刻みます</span></li>
          <li><strong>1個から</strong><span>番号も1つずつ変えられます</span></li>
          <li><strong>2,200円から</strong><span>基本料金＋刻印1か所</span></li>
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
          <h2 className="section-title">料金</h2>
          <p className="muted">いちばん小さいご依頼は、基本料金と刻印1か所で2,200円です。金額はすべて税込です。品物と内容を伺って、刻む前に合計の金額をお知らせします。</p>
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
                  <td className="num">{p.price}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="price-sub">刻印料（1か所あたり）</h3>
        <div className="lot-table-wrap">
          <table className="lot-table price-grid">
            <thead>
              <tr><th>大きさ</th>{QTY.map((q) => <th key={q} className="num">{q}</th>)}</tr>
            </thead>
            <tbody>
              {ENGRAVE.map((e) => (
                <tr key={e.size}>
                  <td><strong>{e.size}</strong><span className="price-note">{e.note}</span></td>
                  {e.prices.map((p, i) => <td key={i} className="num">{p}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">数は、同じ大きさで刻む数の合計です。Lより大きいもの、深彫り、写真の刻印はお見積もりです。</p>

        <h3 className="price-sub">料金の例</h3>
        <div className="lot-table-wrap">
          <table className="lot-table lot-table-wrapcol">
            <thead>
              <tr><th>ご依頼</th><th>計算</th><th>合計（返送料別）</th></tr>
            </thead>
            <tbody>
              {EXAMPLES.map((x) => (
                <tr key={x.case}><td>{x.case}</td><td>{x.calc}</td><td className="num">{x.total}</td></tr>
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
