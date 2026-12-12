import type { ReactNode } from "react";

/**
 * Four little street scenes for the "Made for every small business" cards: a shop, a
 * home seller, a tuk-tuk driver and a market stall. They are drawn in code (not photos)
 * so they stay sharp on every screen, weigh almost nothing on a cheap phone, use the
 * app's own colours and can move a little (every motion is switched off for people who
 * asked their phone for less motion).
 *
 * The colours are the theme's variables, so a change to the theme changes the pictures.
 */
const C = {
  teal: "var(--primary)",
  deep: "var(--primary-deep)",
  soft: "var(--primary-soft)",
  amber: "#f59e0b",
  amberDeep: "var(--warning)",
  cream: "#fff7e6",
  white: "#ffffff",
  red: "#e11d48",
  green: "var(--profit)",
  blue: "var(--info)",
  ink: "#1f2937",
  road: "#475569",
} as const;

/** Sky, sun, clouds and ground; the scene itself is drawn on top. */
function Frame({ sky, ground, children }: { sky: string; ground: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 320 200"
      aria-hidden="true"
      focusable="false"
      preserveAspectRatio="xMidYMid slice"
      className="size-full"
    >
      <rect width="320" height="200" fill={sky} />
      <circle cx="262" cy="40" r="22" fill={C.white} opacity="0.55" />
      <circle cx="262" cy="40" r="13" fill="#fbbf24" />
      <g className="motion-safe:animate-drift-x" fill={C.white} opacity="0.9">
        <ellipse cx="62" cy="36" rx="24" ry="8" />
        <ellipse cx="80" cy="30" rx="14" ry="8" />
        <ellipse cx="190" cy="22" rx="18" ry="6" />
        <ellipse cx="203" cy="17" rx="10" ry="6" />
      </g>
      <rect y="150" width="320" height="50" fill={ground} />
      <rect y="172" width="320" height="28" fill={C.deep} opacity="0.05" />
      <g stroke={C.deep} strokeWidth="2" strokeLinecap="round" fill="none" opacity="0.2">
        {[34, 112, 206, 284].map((x) => (
          <path key={x} d={`M${x} 176 l-3 -7 M${x} 176 v-9 M${x} 176 l3 -7`} />
        ))}
      </g>
      {children}
    </svg>
  );
}

/** A palm tree: curved trunk and a crown of leaves. */
function Palm({ x, height = 70, lean = 6 }: { x: number; height?: number; lean?: number }) {
  const top = 150 - height;
  const leaves = [-70, -35, 0, 35, 70, 110, -110];
  return (
    <g>
      <path d={`M${x} 152 Q${x + lean} ${150 - height / 2} ${x + lean / 2} ${top}`} stroke="#92400e" strokeWidth="4" fill="none" strokeLinecap="round" />
      <g transform={`translate(${x + lean / 2} ${top})`}>
        {leaves.map((angle) => (
          <ellipse key={angle} cx="0" cy="-13" rx="3.2" ry="15" fill={C.green} transform={`rotate(${angle})`} />
        ))}
        <circle r="3.5" fill="#78350f" />
      </g>
    </g>
  );
}

/** A shop with a striped awning, a window full of goods and a door. */
export function ShopScene() {
  return (
    <Frame sky="var(--primary-soft)" ground="#cfe6df">
      {/* Building */}
      <rect x="76" y="78" width="168" height="72" fill={C.white} />
      <rect x="68" y="60" width="184" height="22" rx="5" fill={C.deep} />
      <rect x="128" y="65" width="64" height="12" rx="3" fill={C.soft} />
      <circle cx="140" cy="71" r="3" fill={C.amber} />
      <rect x="148" y="69" width="36" height="4" rx="2" fill={C.teal} />
      {/* Awning */}
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={`M${76 + i * 21} 82 h21 v10 a10.5 10.5 0 0 1 -21 0 z`}
          fill={i % 2 ? C.white : C.teal}
        />
      ))}
      <rect x="76" y="80" width="168" height="3" fill={C.deep} opacity="0.25" />
      {/* Window with shelves */}
      <rect x="90" y="108" width="66" height="40" rx="3" fill={C.soft} stroke={C.deep} strokeWidth="3" />
      <line x1="92" y1="128" x2="154" y2="128" stroke={C.deep} strokeWidth="2.5" />
      <rect x="97" y="114" width="10" height="14" rx="2" fill={C.amber} />
      <rect x="111" y="116" width="10" height="12" rx="2" fill={C.teal} />
      <rect x="125" y="112" width="9" height="16" rx="2" fill={C.red} />
      <rect x="138" y="117" width="11" height="11" rx="2" fill={C.blue} />
      <rect x="97" y="133" width="16" height="13" rx="2" fill="#fde68a" />
      <rect x="117" y="135" width="14" height="11" rx="2" fill={C.green} />
      <rect x="135" y="132" width="14" height="14" rx="2" fill="#fbcfe8" />
      {/* Door */}
      <rect x="174" y="106" width="46" height="44" rx="3" fill={C.deep} />
      <rect x="181" y="113" width="32" height="22" rx="2" fill={C.soft} />
      <line x1="197" y1="113" x2="197" y2="135" stroke={C.deep} strokeWidth="2" />
      <circle cx="213" cy="142" r="2.6" fill={C.amber} />
      {/* Hanging sign */}
      <g className="origin-top [transform-box:fill-box] motion-safe:animate-sway">
        <line x1="230" y1="96" x2="230" y2="104" stroke={C.deep} strokeWidth="1.5" />
        <rect x="222" y="104" width="16" height="10" rx="2" fill={C.green} />
        <rect x="225" y="108" width="10" height="2" rx="1" fill={C.white} />
      </g>
      {/* Plant */}
      <path d="M252 150 l3 -16 h14 l3 16 z" fill={C.amberDeep} />
      <circle cx="262" cy="126" r="9" fill={C.green} />
      <circle cx="254" cy="131" r="6" fill={C.green} opacity="0.85" />
      <circle cx="270" cy="131" r="6" fill={C.green} opacity="0.85" />
      {/* Steps */}
      <rect x="170" y="148" width="54" height="5" rx="2" fill="#94a3b8" opacity="0.6" />
    </Frame>
  );
}

/** A home seller: a house with a table of cake and jars, bunting and smoke. */
export function HomeScene() {
  return (
    <Frame sky="var(--warning-soft)" ground="#d9ead3">
      {/* Smoke */}
      <g fill={C.white}>
        <circle cx="206" cy="46" r="5" className="motion-safe:animate-puff" />
        <circle cx="206" cy="46" r="6" className="motion-safe:animate-puff" style={{ animationDelay: "1.1s" }} />
        <circle cx="206" cy="46" r="4" className="motion-safe:animate-puff" style={{ animationDelay: "2.2s" }} />
      </g>
      {/* Chimney, roof, body */}
      <rect x="198" y="52" width="16" height="30" fill={C.deep} />
      <rect x="104" y="88" width="116" height="62" fill={C.cream} />
      <polygon points="92,92 162,44 232,92" fill={C.amberDeep} />
      <g stroke={C.white} strokeWidth="2" opacity="0.28">
        <line x1="108" y1="82" x2="216" y2="82" />
        <line x1="124" y1="70" x2="200" y2="70" />
        <line x1="140" y1="58" x2="184" y2="58" />
      </g>
      {/* Door and windows */}
      <rect x="150" y="112" width="26" height="38" rx="3" fill={C.deep} />
      <circle cx="171" cy="132" r="2.2" fill={C.amber} />
      <path d="M150 112 a13 13 0 0 1 26 0z" fill={C.teal} />
      {[114, 184].map((x) => (
        <g key={x}>
          <rect x={x} y="102" width="24" height="24" rx="2" fill={C.soft} stroke={C.deep} strokeWidth="2.5" />
          <line x1={x + 12} y1="102" x2={x + 12} y2="126" stroke={C.deep} strokeWidth="2" />
          <line x1={x} y1="114" x2={x + 24} y2="114" stroke={C.deep} strokeWidth="2" />
        </g>
      ))}
      {/* Table with cake and jars */}
      <rect x="28" y="124" width="66" height="7" rx="2" fill={C.amberDeep} />
      <rect x="34" y="131" width="4" height="19" fill={C.amberDeep} />
      <rect x="84" y="131" width="4" height="19" fill={C.amberDeep} />
      <rect x="34" y="108" width="26" height="16" rx="3" fill="#fbcfe8" />
      <rect x="34" y="108" width="26" height="6" rx="3" fill={C.white} />
      <circle cx="47" cy="104" r="3.5" fill={C.red} />
      <rect x="66" y="110" width="12" height="14" rx="3" fill={C.amber} />
      <rect x="68" y="106" width="8" height="4" rx="1" fill={C.deep} />
      <rect x="80" y="113" width="10" height="11" rx="3" fill={C.green} />
      {/* Bunting */}
      <path d="M22 78 Q62 100 100 92" stroke={C.deep} strokeWidth="1.5" fill="none" />
      {[
        [34, 84, C.teal],
        [50, 90, C.amber],
        [66, 93, C.blue],
        [82, 94, C.red],
      ].map(([x, y, fill]) => (
        <polygon key={String(x)} points={`${Number(x) - 6},${y} ${Number(x) + 6},${y} ${x},${Number(y) + 12}`} fill={String(fill)} />
      ))}
      {/* Bush with flowers */}
      <circle cx="256" cy="142" r="12" fill={C.green} />
      <circle cx="270" cy="146" r="9" fill={C.green} opacity="0.85" />
      <circle cx="252" cy="138" r="2.4" fill={C.red} />
      <circle cx="262" cy="144" r="2.4" fill="#fde68a" />
      <circle cx="271" cy="142" r="2.4" fill="#fbcfe8" />
    </Frame>
  );
}

/** A tuk-tuk on the road, with palm trees and a coin floating up. */
export function TukTukScene() {
  return (
    <Frame sky="var(--info-soft)" ground="#cfe6df">
      <Palm x={36} height={78} lean={7} />
      <Palm x={294} height={64} lean={-6} />
      {/* Road */}
      <rect y="156" width="320" height="44" fill={C.road} />
      <line x1="-28" y1="182" x2="348" y2="182" stroke={C.white} strokeWidth="3" strokeDasharray="14 14" className="motion-safe:animate-dash" />
      {/* Coin */}
      <g className="motion-safe:animate-float">
        <circle cx="166" cy="40" r="11" fill="#fbbf24" />
        <circle cx="166" cy="40" r="7.5" fill="none" stroke="#b45309" strokeWidth="1.5" />
        <path d="M162 40 h8 M166 35 v10" stroke="#b45309" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <g className="motion-safe:animate-bob">
        {/* Canopy, body, windshield */}
        <path d="M86 92 Q90 70 114 70 L176 70 Q198 70 204 92 Z" fill={C.deep} />
        <rect x="92" y="88" width="98" height="46" rx="8" fill={C.teal} />
        <path d="M188 90 L216 118 L216 134 L188 134 Z" fill={C.teal} />
        <path d="M191 94 L208 112 L191 112 Z" fill={C.soft} />
        <rect x="104" y="95" width="62" height="22" rx="4" fill={C.soft} />
        <line x1="136" y1="95" x2="136" y2="117" stroke={C.teal} strokeWidth="2.5" />
        {/* Driver and passenger */}
        <circle cx="122" cy="104" r="6" fill={C.amber} />
        <rect x="115" y="109" width="14" height="8" rx="4" fill={C.deep} />
        <circle cx="152" cy="105" r="5.5" fill="#fbcfe8" />
        <rect x="146" y="110" width="12" height="7" rx="3.5" fill={C.red} />
        <rect x="94" y="128" width="104" height="8" rx="3" fill={C.deep} />
        <circle cx="215" cy="126" r="4" fill="#fde68a" />
        <line x1="210" y1="134" x2="218" y2="154" stroke={C.deep} strokeWidth="5" strokeLinecap="round" />
        {/* Wheels */}
        {[128, 218].map((x) => (
          <g key={x}>
            <circle cx={x} cy="154" r="16" fill={C.ink} />
            <circle cx={x} cy="154" r="8" fill="#cbd5e1" />
            <g className="origin-center [transform-box:fill-box] motion-safe:animate-spin-slow">
              <line x1={x - 8} y1="154" x2={x + 8} y2="154" stroke={C.ink} strokeWidth="2.5" />
              <line x1={x} y1="146" x2={x} y2="162" stroke={C.ink} strokeWidth="2.5" />
            </g>
          </g>
        ))}
      </g>
    </Frame>
  );
}

/** A market stall: striped umbrella, crates of fruit and a cloth-covered table. */
export function MarketScene() {
  const stripes = Array.from({ length: 6 }, (_, i) => i);
  return (
    <Frame sky="var(--profit-soft)" ground="#d9ead3">
      <Palm x={34} height={70} lean={6} />
      <defs>
        <clipPath id="market-canopy">
          <path d="M66 86 A94 54 0 0 1 254 86 Z" />
        </clipPath>
      </defs>
      {/* Pole */}
      <rect x="157" y="34" width="6" height="118" fill="#92400e" />
      {/* Umbrella: the whole half-circle is red, then every other wedge is cream */}
      <g className="origin-top [transform-box:fill-box] motion-safe:animate-sway">
        <path d="M66 86 A94 54 0 0 1 254 86 Z" fill={C.red} />
        <g clipPath="url(#market-canopy)">
          {stripes
            .filter((i) => i % 2 === 0)
            .map((i) => (
              <polygon key={i} points={`160,30 ${66 + i * 31.33},90 ${66 + (i + 1) * 31.33},90`} fill={C.cream} />
            ))}
        </g>
        {stripes.map((i) => (
          <path
            key={i}
            d={`M${66 + i * 31.33} 86 a15.67 12 0 0 0 31.33 0 z`}
            fill={i % 2 === 0 ? C.cream : C.red}
          />
        ))}
      </g>
      {/* Table and cloth */}
      <rect x="78" y="120" width="164" height="9" rx="2" fill="#92400e" />
      <rect x="84" y="129" width="152" height="22" fill={C.teal} />
      <g stroke={C.white} strokeWidth="2" opacity="0.3">
        <line x1="108" y1="129" x2="108" y2="151" />
        <line x1="136" y1="129" x2="136" y2="151" />
        <line x1="164" y1="129" x2="164" y2="151" />
        <line x1="192" y1="129" x2="192" y2="151" />
        <line x1="220" y1="129" x2="220" y2="151" />
      </g>
      <rect x="148" y="134" width="24" height="12" rx="2" fill={C.cream} />
      <rect x="152" y="138" width="16" height="2" rx="1" fill={C.teal} />
      <rect x="152" y="142" width="10" height="2" rx="1" fill={C.teal} opacity="0.6" />
      {/* Crates of fruit */}
      {[
        { x: 90, color: C.amber, fruit: [0, 1, 2] },
        { x: 140, color: C.red, fruit: [0, 1, 2] },
        { x: 190, color: C.green, fruit: [0, 1, 2] },
      ].map(({ x, color, fruit }) => (
        <g key={x}>
          <rect x={x} y="106" width="42" height="14" rx="2" fill="#b45309" />
          <rect x={x} y="110" width="42" height="2" fill="#78350f" opacity="0.5" />
          {fruit.map((n) => (
            <circle key={n} cx={x + 9 + n * 12} cy="102" r="6.5" fill={color} />
          ))}
          <circle cx={x + 15} cy="96" r="6.5" fill={color} opacity="0.9" />
          <circle cx={x + 27} cy="96" r="6.5" fill={color} opacity="0.9" />
        </g>
      ))}
      {/* Basket on the ground */}
      <path d="M262 150 l4 -16 h22 l4 16 z" fill="#d97706" />
      <circle cx="271" cy="132" r="5.5" fill={C.amber} />
      <circle cx="283" cy="132" r="5.5" fill={C.red} />
    </Frame>
  );
}
