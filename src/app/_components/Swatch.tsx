import { FINISH, Finish } from "@/lib/design";

type Props = {
  finish: Finish;
  shape: "tag" | "round" | "rect" | "wrap";
  text: string;
  sub?: string;
  className?: string;
  title?: string;
};

/** 素材の質感と刻印の色を表す図（写真が用意できるまでの代わり） */
export default function Swatch({ finish, shape, text, sub, className, title }: Props) {
  const f = FINISH[finish];
  const id = `sw-${finish}-${shape}`;
  const W = shape === "round" ? 200 : shape === "wrap" ? 280 : 260;
  const H = shape === "round" ? 200 : shape === "wrap" ? 150 : 150;
  const serif = finish === "wood" || finish === "bamboo" || finish === "brass";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label={title ?? `${f.label}への刻印の例`}>
      <defs>
        <linearGradient id={`${id}-g`} x1="0" y1="0" x2="1" y2="1">
          {f.base.map((c, i) => (
            <stop key={i} offset={[0, 0.35, 0.55, 1][i]} stopColor={c} />
          ))}
        </linearGradient>
        {f.texture === "hairline" && (
          <pattern id={`${id}-t`} width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="1" fill="#fff" opacity=".18" />
            <rect y="2" width="4" height="1" fill="#6b7280" opacity=".08" />
          </pattern>
        )}
        {f.texture === "grain" && (
          <pattern id={`${id}-t`} width="120" height="18" patternUnits="userSpaceOnUse">
            <path d="M0 6 C30 3 60 9 120 5 M0 14 C40 11 80 17 120 13" stroke="#6b4423" strokeWidth=".8" fill="none" opacity=".22" />
          </pattern>
        )}
        {f.texture === "speckle" && (
          <pattern id={`${id}-t`} width="9" height="9" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="3" r=".7" fill="#2b1a0c" opacity=".25" />
            <circle cx="6.5" cy="7" r=".6" fill="#fff3e0" opacity=".25" />
          </pattern>
        )}
        {shape === "wrap" && (
          <linearGradient id={`${id}-v`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#000" stopOpacity=".22" />
            <stop offset=".3" stopColor="#fff" stopOpacity=".18" />
            <stop offset=".7" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#000" stopOpacity=".22" />
          </linearGradient>
        )}
        <filter id={`${id}-s`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" floodOpacity=".18" />
        </filter>
      </defs>
      <g filter={`url(#${id}-s)`}>
        {shape === "round" ? (
          <circle cx={W / 2} cy={H / 2} r={H / 2 - 14} fill={`url(#${id}-g)`} />
        ) : (
          <rect x="14" y="14" width={W - 28} height={H - 28} rx={shape === "tag" ? 22 : shape === "wrap" ? 0 : 10} fill={`url(#${id}-g)`} />
        )}
      </g>
      {f.texture !== "none" &&
        (shape === "round" ? (
          <circle cx={W / 2} cy={H / 2} r={H / 2 - 14} fill={`url(#${id}-t)`} />
        ) : (
          <rect x="14" y="14" width={W - 28} height={H - 28} rx={shape === "tag" ? 22 : shape === "wrap" ? 0 : 10} fill={`url(#${id}-t)`} />
        ))}
      {shape === "wrap" && <rect x="14" y="14" width={W - 28} height={H - 28} fill={`url(#${id}-v)`} />}
      {shape === "tag" && <circle cx="40" cy={H / 2} r="7" fill="#f7f4ef" stroke="rgba(0,0,0,.18)" />}
      <text
        x={shape === "tag" ? W / 2 + 14 : W / 2}
        y={sub ? H / 2 - 4 : H / 2 + 8}
        textAnchor="middle"
        fill={f.ink}
        fontFamily={serif ? '"Noto Serif JP", serif' : '"Noto Sans JP Variable", sans-serif'}
        fontSize={shape === "round" ? 24 : 26}
        fontWeight={serif ? 700 : 600}
        letterSpacing=".08em"
      >
        {text}
      </text>
      {sub && (
        <text x={shape === "tag" ? W / 2 + 14 : W / 2} y={H / 2 + 24} textAnchor="middle" fill={f.ink} opacity=".85" fontSize="13" letterSpacing=".2em" fontFamily='"Noto Sans JP Variable", sans-serif'>
          {sub}
        </text>
      )}
    </svg>
  );
}
