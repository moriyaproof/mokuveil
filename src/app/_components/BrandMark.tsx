/** ロゴの代わりの小さな山と木のしるし（正式なロゴ画像が届いたら差し替え） */
export default function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 28" className={className} aria-hidden="true">
      <path d="M2 26 C16 10 34 6 62 22" fill="none" stroke="#9BAA82" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14 26 C26 16 40 14 58 25" fill="none" stroke="#9BAA82" strokeWidth="1.2" strokeLinecap="round" opacity=".6" />
      <path d="M46 4 l-4 7 h2.4 l-3.4 6 h3 l-3 5 h10 l-3-5 h3 l-3.4-6 h2.4z" fill="#5B4A36" opacity=".85" />
      <path d="M54 9 l-3 5 h1.8 l-2.6 4.5 h2.2 l-2.2 3.5 h7.6 l-2.2-3.5 h2.2 l-2.6-4.5 h1.8z" fill="#5B4A36" opacity=".7" />
    </svg>
  );
}
