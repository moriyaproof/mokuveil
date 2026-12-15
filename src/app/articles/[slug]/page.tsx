import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getArticle, listArticles } from "@/lib/articles";

export const dynamicParams = false;

export function generateStaticParams() {
  return listArticles().map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const a = getArticle((await params).slug);
  if (!a) return {};
  return { title: `${a.title} | moku veil`, description: a.description };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const a = getArticle((await params).slug);
  if (!a) notFound();
  return (
    <article className="article">
      <nav className="crumbs" aria-label="パンくずリスト">
        <Link href="/articles">名入れの読みもの</Link>
        <span aria-hidden="true">›</span>
      </nav>
      <h1>{a.title}</h1>
      {a.updated && <p className="muted article-date">更新日：{a.updated.replace(/-/g, ".")}</p>}
      <div className="article-body" dangerouslySetInnerHTML={{ __html: a.html }} />
      <aside className="card article-cta">
        <strong>文字を入れて、仕上がりを確かめてみる</strong>
        <p className="muted">注文ページでは、刻む文字や画像を入れると仕上がりイメージをその場で確認できます。</p>
        <Link href="/order" className="btn">注文ページへ</Link>
      </aside>
      {a.jsonLd.map((j, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: j }} />
      ))}
    </article>
  );
}
