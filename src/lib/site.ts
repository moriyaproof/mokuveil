// サイト全体の表示設定。写真が用意できたら public/images/ に置き、ここにパスを入れる
export const SITE = {
  /** ホーム最上部のキービジュアル（例："/images/hero.jpg"）。null のあいだは素材の図で表示 */
  heroImage: null as string | null,
  /** 種類ごとの写真（例：{ wood: "/images/wood.jpg" }）。無い種類は素材の図で表示 */
  categoryImages: {} as Partial<Record<"metal" | "wood" | "leather" | "cylinder", string>>,
};
