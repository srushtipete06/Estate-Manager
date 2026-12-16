import type { ReactElement } from "react";

/**
 * Line-art isometric building on a blueprint grid — the "architectural
 * preview" from the Obsidian mockup. Pure SVG, scales to its box.
 */
type Box = { x: number; y: number; z: number; w: number; d: number; h: number };

// Isometric projection: x→right-down, y→left-down, z→up.
const P = (x: number, y: number, z: number) => {
  const cx = 260,
    cy = 150,
    k = 0.866;
  return [cx + (x - y) * k * 1, cy + (x + y) * 0.5 - z] as const;
};
const pts = (arr: (readonly [number, number])[]) =>
  arr.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(" ");

function BoxShape({ b, glow }: { b: Box; glow?: boolean }) {
  const { x, y, z, w, d, h } = b;
  const top = [P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  const right = [P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)];
  const left = [P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)];
  // Floor lines (windows bands) on the two visible faces.
  const bands: ReactElement[] = [];
  for (let zz = z + 14; zz < z + h - 4; zz += 14) {
    const a = P(x + w, y + 3, zz),
      c = P(x + w, y + d - 3, zz);
    const e = P(x + 3, y + d, zz),
      f = P(x + w - 3, y + d, zz);
    bands.push(
      <line key={`r${zz}`} x1={a[0]} y1={a[1]} x2={c[0]} y2={c[1]} />,
      <line key={`l${zz}`} x1={e[0]} y1={e[1]} x2={f[0]} y2={f[1]} />,
    );
  }
  return (
    <g>
      <polygon points={pts(left)} className="iso-face-l" />
      <polygon points={pts(right)} className="iso-face-r" />
      <polygon points={pts(top)} className={glow ? "iso-top glow" : "iso-top"} />
      <g className="iso-bands">{bands}</g>
    </g>
  );
}

export default function IsoBuilding() {
  const plinth: Box = { x: -10, y: -10, z: 0, w: 190, d: 150, h: 8 };
  const boxes: Box[] = [
    { x: 10, y: 20, z: 8, w: 90, d: 70, h: 56 },
    { x: 100, y: 10, z: 8, w: 60, d: 60, h: 84 },
    { x: 30, y: 90, z: 8, w: 70, d: 40, h: 28 },
    { x: 110, y: 20, z: 92, w: 40, d: 36, h: 18 },
  ];
  const pool = [P(110, 85, 8.5), P(160, 85, 8.5), P(160, 125, 8.5), P(110, 125, 8.5)];
  const leader = P(150, 20, 110);
  const leader2 = P(30, 120, 36);

  return (
    <svg className="iso-svg" viewBox="0 0 520 300" role="img" aria-label="Architectural preview">
      <defs>
        <pattern id="iso-grid" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0H0V22" fill="none" className="iso-gridline" />
        </pattern>
        <radialGradient id="iso-glow" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="520" height="300" fill="url(#iso-grid)" />
      <ellipse cx="260" cy="190" rx="220" ry="110" fill="url(#iso-glow)" />
      <BoxShape b={plinth} />
      <polygon points={pts(pool)} className="iso-pool" />
      {boxes.map((b, i) => (
        <BoxShape key={i} b={b} glow={i === 1} />
      ))}
      {/* Dimension leaders like a drawing set */}
      <g className="iso-leader">
        <polyline points={`${leader[0]},${leader[1]} ${leader[0] + 50},${leader[1] - 36} ${leader[0] + 110},${leader[1] - 36}`} />
        <line x1={leader[0] + 62} y1={leader[1] - 44} x2={leader[0] + 104} y2={leader[1] - 44} />
        <polyline points={`${leader2[0]},${leader2[1]} ${leader2[0] - 40},${leader2[1] + 30} ${leader2[0] - 100},${leader2[1] + 30}`} />
        <circle cx={leader[0]} cy={leader[1]} r="2.5" />
        <circle cx={leader2[0]} cy={leader2[1]} r="2.5" />
      </g>
    </svg>
  );
}
