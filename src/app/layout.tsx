import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/noto-sans-jp";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-serif-jp/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "刻印ステンレスタグ | オーダー",
  description: "文字や画像をレーザーで刻印する、ステンレスタグのオーダーメイド。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">刻印ステンレスタグ</Link>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <Link href="/legal/tokushoho">特定商取引法に基づく表記</Link>
          <Link href="/legal/terms">ご利用規約</Link>
        </footer>
      </body>
    </html>
  );
}
