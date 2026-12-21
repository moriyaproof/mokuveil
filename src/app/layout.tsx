import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-serif-jp/700.css";
import "./globals.css";
import BrandMark from "./_components/BrandMark";

export const metadata: Metadata = {
  title: "Moku Veil | 名入れ・レーザー刻印のオーダー",
  description: "文字や画像をレーザーで刻印する、名入れのオーダーメイド。仕上がりをその場で確かめて注文できます。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="brand" aria-label="Moku Veil ホーム"><BrandMark className="brand-mark" /><span>Moku Veil</span></Link>
            <nav className="site-nav" aria-label="メニュー">
              <Link href="/order" className="nav-hide-sm">品物</Link>
              <Link href="/lot" className="nav-hide-sm">団体・法人</Link>
              <Link href="/articles">読みもの</Link>
              <Link href="/contact" className="nav-hide-sm">ご相談</Link>
              <Link href="/order" className="nav-cta">注文する</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="footer-inner">
            <div className="footer-brand">
              <span className="brand"><BrandMark className="brand-mark" /><span>Moku Veil</span></span>
              <p>名入れ・レーザー刻印のオーダー<br />運営：株式会社守屋</p>
            </div>
            <nav className="footer-links" aria-label="フッター">
              <Link href="/order">注文する</Link>
              <Link href="/lot">チーム・会社の記念品（小ロット）</Link>
              <Link href="/kakou">持ち込み・受託のレーザー刻印</Link>
              <Link href="/contact">ご相談・お問い合わせ</Link>
              <Link href="/articles">名入れの読みもの</Link>
              <Link href="/legal/tokushoho">特定商取引法に基づく表記</Link>
              <Link href="/legal/terms">ご利用規約</Link>
              <Link href="/legal/privacy">プライバシーポリシー</Link>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
