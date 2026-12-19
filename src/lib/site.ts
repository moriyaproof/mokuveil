// サイト全体の表示設定。写真は public/images/ に置き、ここにパスを入れる
export const SITE = {
  /** ホーム最上部のキービジュアル。null にすると素材の図で表示 */
  heroImage: "/images/hero-room.jpg" as string | null,
  /** 種類ごとの写真（例：{ wood: "/images/wood.jpg" }）。無い種類は素材の図で表示 */
  categoryImages: {} as Partial<Record<"metal" | "wood" | "leather" | "cylinder", string>>,
  /** レジンのプロダクトを販売している BASE ショップのURL。未設定のあいだはお問い合わせへ案内 */
  baseShopUrl: null as string | null,
};
