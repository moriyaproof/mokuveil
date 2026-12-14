import type { Metadata } from "next";
import Link from "next/link";
import { listArticles } from "@/lib/articles";

export const metadata: Metadata = {
  title: "名入れの読みもの | moku veil",
  description: "名入れギフトの選び方、素材ごとの刻印の特徴、データの作り方など、レーザー刻印の名入れにまつわる記事の一覧です。",
};

export default function ArticlesIndex() {
  const all = listArticles();
  const pillar = all.find((a) => a.slug === "naire-gift");
  const rest = all.filter((a) => a !== pillar);
  return (
    <div className="articles-index">
      <h1>名入れの読みもの</h1>
      <p className="muted">名入れギフトの選び方から、素材ごとの刻印の特徴、データの作り方まで。</p>
      {pillar && (
        <Link href={`/articles/${pillar.slug}`} className="card article-feature">
          <span className="eyebrow">まずはここから</span>
          <strong>{pillar.title}</strong>
          <span className="muted">{pillar.description}</span>
        </Link>
      )}
      <ul className="article-list">
        {rest.map((a) => (
          <li key={a.slug}>
            <Link href={`/articles/${a.slug}`}>{a.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
