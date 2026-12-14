import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-serif-jp/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "moku veil | 名入れ・レーザー刻印のオーダー",
  description: "文字や画像をレーザーで刻印する、名入れのオーダーメイド。仕上がりをその場で確かめて注文できます。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="brand">moku veil</Link>
            <nav className="site-nav" aria-label="メニュー">
              <Link href="/articles">読みもの</Link>
              <Link href="/" className="nav-cta">注文する</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <Link href="/articles">名入れの読みもの</Link>
          <Link href="/legal/tokushoho">特定商取引法に基づく表記</Link>
          <Link href="/legal/terms">ご利用規約</Link>
        </footer>
      </body>
    </html>
  );
}
