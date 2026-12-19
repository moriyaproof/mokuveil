import Link from "next/link";
import { listProducts } from "@/lib/supabase";
import { listArticles } from "@/lib/articles";
import { CATEGORY_LABEL, Category, Product, yen } from "@/lib/design";
import { SITE } from "@/lib/site";
import Swatch from "./_components/Swatch";

export const revalidate = 300;

const CATS: { key: Category; lead: string; examples: string; swatch: React.ComponentProps<typeof Swatch> }[] = [
  { key: "metal", lead: "ステンレス・真鍮・アルミに、細い線まで刻む。", examples: "タグ・キーホルダー・プレート", swatch: { finish: "stainless", shape: "tag", text: "HARUTO", sub: "2026.04.01" } },
  { key: "wood", lead: "木目に、焦げ色の文字がやわらかく残る。", examples: "コースター・木札・キーホルダー", swatch: { finish: "wood", shape: "round", text: "moku", sub: "since 2026" } },
  { key: "leather", lead: "革の表情に、名前を焼き付ける。", examples: "キーホルダー・タグ", swatch: { finish: "leather", shape: "rect", text: "K. Moriya" } },
  { key: "cylinder", lead: "タンブラーやペンのまわりに刻む。", examples: "タンブラー・ボールペン", swatch: { finish: "stainless", shape: "wrap", text: "Thank you", sub: "2026" } },
];

const PICKS = ["naire-gift", "naire-1kokara", "naire-noki", "laser-kokuin", "naire-shotai", "naire-goji-boshi"];

async function safeProducts(): Promise<Product[] | null> {
  try {
    return await listProducts();
  } catch {
    return null;
  }
}

export default async function Home() {
  const products = await safeProducts();
  const articles = listArticles();
  const picks = PICKS.map((s) => articles.find((a) => a.slug === s)).filter((a) => !!a);
  const inCat = (c: Category) => products?.filter((p) => p.category === c) ?? [];
  const minPrice = (c: Category) => {
    const ps = inCat(c);
    return ps.length ? Math.min(...ps.map((p) => p.price_jpy)) : null;
  };

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Laser engraving · Made to order</p>
          <h1 className="hero-title">
            名前を、
            <br />
            素材に残す。
          </h1>
          <p className="hero-lead">
            金属・木・革・筒形の品に、名前や日付、ロゴをレーザーで刻む名入れのオーダー。
            仕上がりをその場で確かめて、1個から注文できます。
          </p>
          <div className="hero-actions">
            <Link href="/order" className="btn btn-lg">名入れをはじめる</Link>
            <Link href="/articles/naire-gift" className="btn btn-lg ghost">選び方を読む</Link>
          </div>
          <ul className="hero-facts" aria-label="ご注文について">
            <li><strong>1個から</strong><span>まとめ注文はご相談</span></li>
            <li><strong>7営業日以内</strong><span>決済確定から発送まで</span></li>
            <li><strong>人が確認</strong><span>データを見てから加工</span></li>
          </ul>
        </div>
        <div className="hero-visual">
          {SITE.heroImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={SITE.heroImage} alt="木とレジンのテーブル、波を描いたレジンの時計、革のソファのある部屋" className="hero-img" />
          ) : (
            <div className="hero-stack" aria-hidden="true">
              <Swatch finish="wood" shape="round" text="moku veil" sub="ENGRAVED" className="hs hs-1" />
              <Swatch finish="stainless" shape="tag" text="AOI" sub="2026.12.24" className="hs hs-2" />
              <Swatch finish="leather" shape="rect" text="With love" className="hs hs-3" />
              <Swatch finish="brass" shape="rect" text="守屋" sub="MORIYA" className="hs hs-4" />
            </div>
          )}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">Items</p>
          <h2 className="section-title">刻む品を選ぶ</h2>
          <p className="muted">素材によって、刻印の色や表情が変わります。レーザーは素材に合わせて、金属にはファイバー、木や革にはダイオードを使います。</p>
        </div>
        <div className="cat-grid">
          {CATS.map((c) => {
            const n = inCat(c.key).length;
            const price = minPrice(c.key);
            const ready = products === null || n > 0;
            const img = SITE.categoryImages[c.key];
            return (
              <Link key={c.key} href={ready ? `/order?cat=${c.key}` : "/contact?kind=other"} className={`cat-card${ready ? "" : " is-soon"}`}>
                <div className="cat-visual">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" />
                  ) : (
                    <Swatch {...c.swatch} className="cat-swatch" />
                  )}
                </div>
                <div className="cat-body">
                  <h3>{CATEGORY_LABEL[c.key]}</h3>
                  <p>{c.lead}</p>
                  <p className="cat-meta">
                    {c.examples}
                    {price != null && <span> ・ {yen(price)}〜</span>}
                    {!ready && <span className="soon">準備中</span>}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <p className="eyebrow">How it works</p>
          <h2 className="section-title">ご注文の流れ</h2>
        </div>
        <ol className="flow">
          <li>
            <span className="flow-no">01</span>
            <h3>文字や画像を入れる</h3>
            <p>品物を選び、名前や日付、ロゴを入れると、仕上がりのイメージがその場で表示されます。</p>
          </li>
          <li>
            <span className="flow-no">02</span>
            <h3>データを自動でチェック</h3>
            <p>小さすぎる文字や、刻むと消えてしまう細い線を知らせ、ワンタップで直せます。</p>
          </li>
          <li>
            <span className="flow-no">03</span>
            <h3>カードは仮押さえ</h3>
            <p>お支払いは金額の仮押さえだけ。データを人が確認してから決済を確定します。</p>
          </li>
          <li>
            <span className="flow-no">04</span>
            <h3>刻んで発送</h3>
            <p>決済の確定から7営業日以内に発送します。お届けまでの配送日数は別にかかります。</p>
          </li>
        </ol>
      </section>

      <section className="home-section resin">
        <div className="resin-media">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/resin-table.jpg" alt="木とレジンを組み合わせた丸いテーブル" className="resin-main" loading="lazy" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/resin-clock.jpg" alt="海の波を描いたレジンの壁掛け時計" className="resin-sub" loading="lazy" />
        </div>
        <div className="resin-copy">
          <p className="eyebrow">Resin products</p>
          <h2 className="section-title">
            木の表情を、
            <br />
            透明なヴェールに。
          </h2>
          <p>
            Moku Veil では、木とレジンを組み合わせたテーブルや、海の波を描いた時計などのインテリアもつくっています。
            贈り物には、名前や日付を刻んだ木や金属のプレートを添える組み合わせもご相談いただけます。
          </p>
          <div className="hero-actions">
            {SITE.baseShopUrl ? (
              <a href={SITE.baseShopUrl} className="btn btn-lg" target="_blank" rel="noopener noreferrer">プロダクトを見る</a>
            ) : null}
            <Link href="/contact?kind=other" className={`btn btn-lg${SITE.baseShopUrl ? " ghost" : ""}`}>レジンのプロダクトについて相談する</Link>
          </div>
        </div>
      </section>

      <section className="home-section split">
        <div>
          <p className="eyebrow">Consultation</p>
          <h2 className="section-title">持ち込み・まとめ注文のご相談</h2>
          <p>
            お手持ちの品への刻印や、名簿にそって名前を変える数の多い注文は、内容を伺ってからご案内します。
            自分でデータを直すのが難しいときは、こちらで修正することもできます（基本料金 3,000円〜、内容によりお見積もり）。
          </p>
        </div>
        <div className="consult-actions">
          <Link href="/contact?kind=mochikomi" className="consult-card">
            <strong>手持ちの品に刻みたい</strong>
            <span>素材・形・大きさを伺って、刻めるかを確かめます</span>
          </Link>
          <Link href="/contact?kind=matome" className="consult-card">
            <strong>まとめて作りたい</strong>
            <span>数・名簿・お届け希望日を伺ってお見積もりします</span>
          </Link>
        </div>
      </section>

      {picks.length > 0 && (
        <section className="home-section">
          <div className="section-head row-head">
            <div>
              <p className="eyebrow">Journal</p>
              <h2 className="section-title">名入れの読みもの</h2>
            </div>
            <Link href="/articles" className="text-link">すべて見る →</Link>
          </div>
          <ul className="journal-grid">
            {picks.map((a) => (
              <li key={a.slug}>
                <Link href={`/articles/${a.slug}`}>
                  <span className="journal-title">{a.title.split("｜")[0]}</span>
                  <span className="journal-desc">{a.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="home-cta">
        <h2>仕上がりを見ながら、つくってみる。</h2>
        <p>注文画面では、文字を入れるだけで刻印のイメージを確かめられます。決済の確定はデータを確認してからです。</p>
        <Link href="/order" className="btn btn-lg light">名入れをはじめる</Link>
      </section>
    </div>
  );
}
