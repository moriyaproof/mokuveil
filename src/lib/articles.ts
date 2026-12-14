import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Marked } from "marked";

const DIR = path.join(process.cwd(), "content", "articles");

export type ArticleMeta = {
  no: number;
  slug: string;
  title: string;
  description: string;
  updated: string | null;
};

export type Article = ArticleMeta & {
  html: string;
  jsonLd: string[];
};

function parseFrontMatter(src: string): { meta: Record<string, string>; body: string } {
  const m = src.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, body: src };
  const meta: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: src.slice(m[0].length) };
}

function files(): string[] {
  return fs.readdirSync(DIR).filter((f) => /^\d+-.+\.md$/.test(f));
}

function readMeta(file: string): { meta: ArticleMeta; body: string } {
  const { meta, body } = parseFrontMatter(fs.readFileSync(path.join(DIR, file), "utf8"));
  return {
    meta: {
      no: Number(file.split("-")[0]),
      slug: meta.slug,
      title: meta.title ?? meta.slug,
      description: meta.description ?? "",
      updated: meta.updated || null,
    },
    body,
  };
}

let cache: ArticleMeta[] | null = null;
export function listArticles(): ArticleMeta[] {
  if (!cache) cache = files().map((f) => readMeta(f).meta).sort((a, b) => a.no - b.no);
  return cache;
}

const marked = new Marked({ gfm: true });

/** 公開前の原稿にある、まだ無い写真と「撮影・作成予定」のメモを本文から外す */
function stripPlaceholders(body: string): string {
  return body
    .split("\n")
    .filter((l) => !/^!\[[^\]]*\]\(\/images\/[^)]*\)\s*$/.test(l))
    .filter((l) => !/^\*（(撮影・)?作成予定[^]*）\*\s*$/.test(l))
    .join("\n");
}

export function getArticle(slug: string): Article | null {
  const file = files().find((f) => readMeta(f).meta.slug === slug);
  if (!file) return null;
  const { meta, body } = readMeta(file);
  const jsonLd: string[] = [];
  let text = body.replace(/```json\n([\s\S]*?)\n```/g, (_, j: string) => {
    try {
      jsonLd.push(JSON.stringify(JSON.parse(j)));
    } catch {
      /* 壊れた JSON-LD は出さない */
    }
    return "";
  });
  // ページ側で見出しを出すので、本文の H1 は外す
  text = text.replace(/^# .+\n/m, "");
  text = stripPlaceholders(text);
  let html = marked.parse(text, { async: false }) as string;
  // 参考の URL をリンクにする（素の URL のまま書かれているため）
  html = html.replace(/(^|[\s：:（(])(https?:\/\/[^\s<）)]+)/g, '$1<a href="$2" rel="nofollow noopener" target="_blank">$2</a>');
  // 未決定の箇所を目立たせる（公開前の確認用）
  html = html.replace(/【要確認】/g, '<mark class="todo">【要確認】</mark>');
  // 表は横にスクロールできるように包む
  html = html.replace(/<table>/g, '<div class="table-wrap"><table>').replace(/<\/table>/g, "</table></div>");
  return { ...meta, html, jsonLd };
}
