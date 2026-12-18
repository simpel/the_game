// Small SVG charts for the tuning page: lines (optionally stepped) or bars over a row of labels, with shaded
// target bands. The server draws them at a typical width; in the browser they are redrawn at the card's real
// width, so text stays readable on a phone.
import { useEffect, useRef, useState } from 'react';

interface Series {
  name: string;
  color: string;
  /** One value per label; null leaves a gap. */
  values: (number | null)[];
  /** Hold each value until the next (a setting that changes in steps). */
  step?: boolean;
  bars?: boolean;
}

export interface ChartSpec {
  labels: string[];
  series: Series[];
  /** Shaded target bands. With `steps`, the band moves: one lo..hi per label (null: none there). */
  bands?: Band[];
  /** Always show this range (the data can widen it). */
  yFrom?: number;
  yTo?: number;
  format?: (v: number) => string;
  /** Shown instead of the chart when there is nothing to draw. */
  empty?: string;
}

export interface Band {
  lo: number;
  hi: number;
  color: string;
  steps?: ({ lo: number; hi: number } | null)[];
}

const H = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 38 };

/** Round tick values covering lo..hi, about `n` of them. */
function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function Plot({ spec, W }: { spec: ChartSpec; W: number }) {
  const fmt = spec.format ?? ((v: number) => String(v));
  const all = spec.series.flatMap((s) => s.values).filter((v): v is number => v != null);
  if (!all.length || !spec.labels.length)
    return (
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img">
        <text x={W / 2} y={H / 2} textAnchor="middle" className="empty">
          {spec.empty ?? 'No data yet'}
        </text>
      </svg>
    );
  const bandVals = (spec.bands ?? []).flatMap((b) => (b.steps ? b.steps.flatMap((t) => (t ? [t.lo, t.hi] : [])) : [b.lo, b.hi]));
  const hasBars = spec.series.some((s) => s.bars);
  let lo = Math.min(...all, ...bandVals, spec.yFrom ?? Infinity, hasBars ? 0 : Infinity);
  let hi = Math.max(...all, ...bandVals, spec.yTo ?? -Infinity);
  if (lo === hi) [lo, hi] = [lo - 1, hi + 1];
  const ys = ticks(lo, hi);
  lo = Math.min(lo, ys[0]);
  hi = Math.max(hi, ys[ys.length - 1]);
  const n = spec.labels.length;
  const iw = W - PAD.left - PAD.right;
  const ih = H - PAD.top - PAD.bottom;
  // bars sit in slots; lines run point to point (one point alone sits in the middle)
  const slot = iw / n;
  const x = (i: number): number => (hasBars ? PAD.left + slot * (i + 0.5) : n === 1 ? PAD.left + iw / 2 : PAD.left + (iw * i) / (n - 1));
  const y = (v: number): number => PAD.top + ih * (1 - (v - lo) / (hi - lo));
  // x labels: as many as fit without overlapping
  const every = Math.max(1, Math.ceil((n * 44) / iw));
  const xs = spec.labels.map((_, i) => i).filter((i) => i % every === 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img">
      {spec.bands?.map((b, i) =>
        b.steps ? (
          <g key={i}>
            {b.steps.map((t, k) => {
              if (!t) return null;
              const l = k === 0 ? PAD.left : (x(k - 1) + x(k)) / 2;
              const r = k === n - 1 ? W - PAD.right : (x(k) + x(k + 1)) / 2;
              return <rect key={k} x={l} y={y(t.hi)} width={Math.max(0, r - l)} height={Math.max(0, y(t.lo) - y(t.hi))} fill={b.color} />;
            })}
          </g>
        ) : (
          <rect key={i} x={PAD.left} y={y(b.hi)} width={iw} height={Math.max(0, y(b.lo) - y(b.hi))} fill={b.color} rx={4} />
        ),
      )}
      {ys.map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="grid" />
          <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end">
            {fmt(v)}
          </text>
        </g>
      ))}
      {xs.map((i) => (
        <text key={i} x={x(i)} y={H - 8} textAnchor={n === 1 ? 'middle' : i === 0 && !hasBars ? 'start' : 'middle'}>
          {spec.labels[i]}
        </text>
      ))}
      {spec.series.map((s) => {
        if (s.bars) {
          const bw = Math.max(2, Math.min(28, slot * 0.7));
          return s.values.map((v, i) =>
            v == null || v <= 0 ? null : (
              <rect key={`${s.name}${i}`} x={x(i) - bw / 2} y={y(v)} width={bw} height={y(lo) - y(v)} fill={s.color} rx={Math.min(4, bw / 2)}>
                <title>{`${spec.labels[i]}: ${fmt(v)}`}</title>
              </rect>
            ),
          );
        }
        let d = '';
        let prev = false;
        s.values.forEach((v, i) => {
          if (v == null) return void (prev = false);
          d += !prev ? `M${x(i)},${y(v)}` : s.step ? `H${x(i)}V${y(v)}` : `L${x(i)},${y(v)}`;
          prev = true;
        });
        return (
          <g key={s.name}>
            <path d={d} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) =>
              v == null ? null : (
                <circle key={i} cx={x(i)} cy={y(v)} r={3.5} fill={s.color} stroke="#fbfaf7" strokeWidth={1.5}>
                  <title>{`${s.name}, ${spec.labels[i]}: ${fmt(v)}`}</title>
                </circle>
              ),
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** `spec` drawn to fit its card (with a legend if there are several series). */
export function Chart({ spec }: { spec: ChartSpec }) {
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(656); // the card's width on a desktop; the browser measures the real one
  useEffect(() => {
    const el = box.current!;
    const fit = (): void => setW(Math.max(260, el.clientWidth));
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, []);
  return (
    <div className="chart">
      <div ref={box}>
        <Plot spec={spec} W={W} />
      </div>
      {spec.series.length > 1 && (
        <div className="legend">
          {spec.series.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
