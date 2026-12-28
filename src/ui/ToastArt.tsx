// The toasts' little pictures: the map's own pieces (towers, enemies, the road) seen from the game's angle, drawn as
// SVG so they show on any screen before the game has loaded. Pieces pop up one after another (style.css, .art).
import type { CSSProperties, ReactNode } from 'react';

export type Art =
  | 'welcome' | 'done' | 'link' | 'oops' | 'wave' | 'boss' | 'cleared' | 'bossDown' | 'digger' | 'tunnel' | 'broken' | 'gate' | 'heli' | 'ahead' | 'behind';

type P = [number, number];
type Shape = 'circle' | 'tri' | 'diamond' | 'hex' | 'octa' | 'square';
const ring = (n: number, r = 1, turn = 0): P[] => Array.from({ length: n }, (_, i) => [Math.cos(((i + turn) / n) * 2 * Math.PI) * r, Math.sin(((i + turn) / n) * 2 * Math.PI) * r]);
/** Outlines as in render/towers.ts, one unit in radius. */
const SHAPES: Record<Shape, P[]> = {
  circle: ring(40),
  tri: [[0, -1.1], [1.05, 0.75], [-1.05, 0.75]],
  diamond: [[0, -1.15], [1.15, 0], [0, 1.15], [-1.15, 0]],
  hex: ring(6, 1.08),
  octa: ring(8, 1.05, 0.5),
  square: ring(4, 1.2, 0.5),
};
// the towers' and enemies' colours on the map (their folders; render/recolor.ts)
const C = { dot: '#e05a47', frost: '#4a90b8', long: '#7a63a8', pulse: '#d98aa6', healer: '#5aa469', gate: '#6f7885', heli: '#e3a23c', boss: '#3f4fa3', digger: '#e3a23c', house: '#d0506f', gone: '#a8a198', gold: '#d9a531' };

/** How the tilted camera flattens the ground. */
const FLAT = 0.68;

const shade = (hex: string, f: number): string => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f).toString(16).padStart(2, '0')).join('')}`;
const path = (pts: P[]): string => `M${pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;
/** The outline round all the points: what a shape swept straight up covers. */
function hull(pts: P[]): P[] {
  const all = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: P[]): P[] => {
    const out: P[] = [];
    for (const p of list) {
      while (out.length > 1 && (out.at(-1)![0] - out.at(-2)![0]) * (p[1] - out.at(-2)![1]) <= (out.at(-1)![1] - out.at(-2)![1]) * (p[0] - out.at(-2)![0])) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(all), ...half(all.reverse())];
}

interface Piece {
  x: number;
  y: number;
  r: number;
  color: string;
  shape?: Shape;
  floors?: number;
  /** One floor's height, in radii. */
  tall?: number;
  /** Stretched along the road (enemies). */
  long?: number;
  eye?: boolean;
  /** Its turn to pop up. */
  i?: number;
  lean?: number;
}
/** A tower, or anything else built of floors: each its darker side, then its top. */
function Stack({ x, y, r, color, shape = 'circle', floors = 1, tall = 0.62, long = 1, eye = true, i = 0, lean = 0 }: Piece) {
  const at = (k: number, up: number): P[] => SHAPES[shape].map(([a, b]) => [x + a * r * k * long, y + b * r * k * FLAT - up]);
  const h = r * tall;
  const foot = at(1, 0);
  const far = h * floors * 0.7;
  const top = 1 - 0.15 * (floors - 1);
  return (
    <>
      <path className="shade" style={{ '--i': i } as CSSProperties} d={path(hull([...foot, ...foot.map(([a, b]): P => [a + far, b + far * 0.45])]))} />
      <g className="pop" style={{ '--i': i } as CSSProperties}>
        <g transform={lean ? `rotate(${lean} ${x} ${y})` : undefined} strokeLinejoin="round" strokeWidth={r * 0.14}>
          {Array.from({ length: floors }, (_, f) => {
            const k = 1 - 0.15 * f;
            const side = shade(color, 0.76);
            return (
              <g key={f}>
                <path d={path(hull([...at(k, h * f), ...at(k, h * (f + 1))]))} fill={side} stroke={side} />
                <path d={path(at(k, h * (f + 1)))} fill={color} stroke={color} />
              </g>
            );
          })}
          {eye && <ellipse cx={x - r * 0.2 * top} cy={y - h * floors + r * 0.12} rx={r * 0.27} ry={r * 0.27 * FLAT} fill="#fbfaf7" />}
        </g>
      </g>
    </>
  );
}

const Road = ({ d, w = 13 }: { d: string; w?: number }) => <path d={d} fill="none" stroke="#fbfaf7" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />;
const Coin = ({ x, y, r = 7, i = 0 }: { x: number; y: number; r?: number; i?: number }) => (
  <g className="pop" style={{ '--i': i } as CSSProperties}>
    <circle cx={x} cy={y} r={r} fill={C.gold} />
    <circle cx={x} cy={y} r={r * 0.68} fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={r * 0.2} />
  </g>
);
/** A shot on its way, as the towers fire them. */
const Shot = ({ x, y, color, turn }: { x: number; y: number; color: string; turn: number }) => <ellipse className="shot" cx={x} cy={y} rx={4} ry={1.5} fill={color} transform={`rotate(${turn} ${x} ${y})`} />;
const Walker = (p: Omit<Piece, 'eye'>) => (
  <g className="walk">
    <Stack tall={0.7} long={1.25} eye={false} {...p} />
  </g>
);

const BEND = 'M-8 50H34Q48 50 52 38L62 -8';
const ACROSS = 'M-8 46L90 34';

const SCENES: Record<Exclude<Art, 'welcome'>, ReactNode> = {
  done: <><Road d={BEND} /><Stack x={30} y={33} r={13} color={C.dot} floors={2} /></>,
  link: (
    <>
      <Road d="M16 44Q26 20 40 32T66 16" w={9} />
      <Stack x={16} y={46} r={8.5} color={C.dot} />
      <Stack x={62} y={20} r={8.5} color={C.frost} shape="hex" i={2} />
    </>
  ),
  oops: <><Road d={BEND} /><Stack x={30} y={34} r={13} color={C.gone} eye={false} lean={-9} /></>,
  wave: (
    <>
      <Road d={ACROSS} w={17} />
      <Walker x={58} y={38} r={6} color="#62666f" i={0} />
      <Walker x={38} y={41} r={6.5} color="#d4728f" i={1} />
      <Walker x={17} y={44} r={7} color="#56707f" shape="octa" floors={2} i={2} />
    </>
  ),
  boss: (
    <>
      <Road d={ACROSS} w={22} />
      <Walker x={38} y={43} r={15} color={C.boss} shape="octa" floors={2} tall={0.5} />
    </>
  ),
  cleared: (
    <>
      <Road d={BEND} />
      <Stack x={27} y={34} r={12} color={C.dot} floors={3} tall={0.5} />
      <Coin x={57} y={34} i={2} />
      <Coin x={50} y={46} r={5} i={3} />
    </>
  ),
  bossDown: (
    <>
      <Road d={ACROSS} w={22} />
      <Stack x={29} y={43} r={14} color={shade(C.boss, 0.9)} shape="octa" tall={0.4} eye={false} lean={-12} />
      <Coin x={55} y={24} r={8} i={2} />
      <Coin x={62} y={40} r={5} i={3} />
    </>
  ),
  digger: (
    <>
      <path d="M-6 44Q18 46 44 36" fill="none" stroke="#cdbd9f" strokeWidth={17} strokeLinecap="round" />
      <path d="M-6 44Q18 46 44 36" fill="none" stroke="#b8a688" strokeWidth={12} strokeLinecap="round" />
      <path d="M50 33L70 20" fill="none" stroke="#b8a688" strokeWidth={3} strokeLinecap="round" strokeDasharray="0.1 6" />
      <Walker x={36} y={39} r={9} color={C.digger} shape="hex" floors={2} tall={0.5} />
    </>
  ),
  tunnel: (
    <>
      <Road d="M12 64V-8" w={12} />
      <Road d="M60 64V-8" w={12} />
      <path d="M12 38Q36 24 60 30" fill="none" stroke="#cdbd9f" strokeWidth={16} strokeLinecap="round" />
      <path d="M12 38Q36 24 60 30" fill="none" stroke="#b8a688" strokeWidth={11} strokeLinecap="round" />
      <Walker x={36} y={31} r={5.5} color="#62666f" />
    </>
  ),
  broken: (
    <>
      <Road d={BEND} />
      <Stack x={30} y={36} r={13} color={C.gone} floors={2} eye={false} lean={-10} />
      <Shot x={51} y={19} color="#c0603a" turn={-28} />
    </>
  ),
  gate: (
    <>
      <path d="M36 70V-10" stroke="#cdbd9f" strokeWidth={32} />
      <path d="M36 70V-10" stroke="#b8a688" strokeWidth={26} />
      <path d="M20 39h32v5H20z" fill={C.gone} />
      <Stack x={16} y={42} r={7} color={C.gate} tall={2} eye={false} i={0} />
      <Stack x={56} y={42} r={7} color={C.gate} tall={2} eye={false} i={1} />
    </>
  ),
  heli: (
    <>
      <ellipse cx={36} cy={42} rx={25} ry={12} fill="#e2dacb" />
      <ellipse cx={36} cy={42} rx={20} ry={9} fill="none" stroke="#fbfaf7" strokeWidth={3} />
      <Stack x={37} y={40} r={11} color={C.heli} floors={2} tall={0.42} lean={-20} />
    </>
  ),
  ahead: (
    <>
      <Road d="M-8 46H80" w={15} />
      <Stack x={54} y={36} r={12} color={C.dot} floors={3} tall={0.5} i={1} />
      <Stack x={20} y={36} r={9} color={C.gone} eye={false} />
    </>
  ),
  behind: (
    <>
      <Road d="M-8 46H80" w={15} />
      <Stack x={20} y={36} r={9} color={C.dot} />
      <Stack x={52} y={36} r={12} color={C.long} shape="diamond" floors={3} tall={0.5} i={1} />
    </>
  ),
};

/** The whole family by the road, the house at its end, enemies on their way. */
const WELCOME = (
  <>
    <path d="M250 -10h64l22 20v26l-26 18h-50l-24-20v-24z" fill="#c9dce1" />
    <path d="M268 0h40l12 12v16l-16 12h-30l-18-14v-14z" fill="#b3cdd5" />
    <Road d="M58 92H132Q152 92 160 76L170 58Q178 44 198 44H222Q242 44 250 60L256 74Q264 90 284 90H380" w={19} />
    <path d="M10 78l52-6 10 30-58 8z" fill="#e2dacb" />
    <Stack x={40} y={93} r={23} color={C.house} shape="square" tall={0.42} eye={false} />
    <Stack x={40} y={83} r={13} color={C.house} shape="octa" floors={3} tall={0.5} eye={false} i={1} />
    <Stack x={104} y={70} r={14} color={C.dot} floors={3} tall={0.52} i={2} />
    <Stack x={150} y={41} r={12} color={C.frost} shape="tri" floors={2} i={3} />
    <Stack x={206} y={84} r={15} color={C.long} shape="diamond" floors={3} tall={0.52} i={4} />
    <Stack x={280} y={66} r={12} color={C.pulse} shape="hex" floors={2} i={5} />
    <Stack x={325} y={62} r={12} color={C.healer} shape="octa" i={6} />
    <Shot x={128} y={75} color={C.dot} turn={22} />
    <Walker x={300} y={92} r={6} color="#62666f" i={5} />
    <Walker x={322} y={92} r={6} color="#d4728f" i={6} />
    <Walker x={345} y={92} r={7} color="#56707f" shape="octa" floors={2} i={7} />
  </>
);

export function ToastArt({ art }: { art: Art }) {
  const wide = art === 'welcome';
  return (
    <svg className="art" viewBox={wide ? '0 0 354 116' : '0 0 72 60'} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="100%" height="100%" fill="#efe9df" />
      {wide ? WELCOME : SCENES[art]}
    </svg>
  );
}
