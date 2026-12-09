// Small SVG charts for the stats page: lines (optionally stepped) or bars over a row of labels, with shaded
// target bands. Drawn at the element's real width, so text stays readable on a phone; redrawn on resize.

export interface Series {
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
  bands?: { lo: number; hi: number; color: string }[];
  /** Always show this range (the data can widen it). */
  yFrom?: number;
  yTo?: number;
  format?: (v: number) => string;
  /** Shown instead of the chart when there is nothing to draw. */
  empty?: string;
}

const NS = 'http://www.w3.org/2000/svg';
const H = 220;
const PAD = { top: 12, right: 12, bottom: 26, left: 38 };

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = text;
  return e;
}

/** Round tick values covering lo..hi, about `n` of them. */
function ticks(lo: number, hi: number, n = 4): number[] {
  const raw = (hi - lo) / n || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-6; v += step) out.push(Math.round(v * 1e6) / 1e6);
  return out;
}

function draw(host: HTMLElement, spec: ChartSpec): void {
  const W = Math.max(260, host.clientWidth);
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img' });
  const fmt = spec.format ?? ((v: number) => String(v));
  const all = spec.series.flatMap((s) => s.values).filter((v): v is number => v != null);
  if (!all.length || !spec.labels.length) {
    svg.append(el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'empty' }, spec.empty ?? 'No data yet'));
    host.replaceChildren(svg);
    return;
  }

  const bandVals = (spec.bands ?? []).flatMap((b) => [b.lo, b.hi]);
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

  for (const b of spec.bands ?? [])
    svg.append(el('rect', { x: PAD.left, y: y(b.hi), width: iw, height: Math.max(0, y(b.lo) - y(b.hi)), fill: b.color, rx: 4 }));
  for (const v of ys) {
    svg.append(el('line', { x1: PAD.left, x2: W - PAD.right, y1: y(v), y2: y(v), class: 'grid' }));
    svg.append(el('text', { x: PAD.left - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt(v)));
  }
  // x labels: as many as fit without overlapping
  const every = Math.max(1, Math.ceil((n * 44) / iw));
  for (let i = 0; i < n; i += every)
    svg.append(el('text', { x: x(i), y: H - 8, 'text-anchor': n === 1 ? 'middle' : i === 0 && !hasBars ? 'start' : 'middle' }, spec.labels[i]));

  for (const s of spec.series) {
    if (s.bars) {
      const bw = Math.max(2, Math.min(28, slot * 0.7));
      s.values.forEach((v, i) => {
        if (v == null || v <= 0) return;
        const r = el('rect', { x: x(i) - bw / 2, y: y(v), width: bw, height: y(lo) - y(v), fill: s.color, rx: Math.min(4, bw / 2) });
        r.append(el('title', {}, `${spec.labels[i]}: ${fmt(v)}`));
        svg.append(r);
      });
      continue;
    }
    let d = '';
    let prev: [number, number] | null = null;
    s.values.forEach((v, i) => {
      if (v == null) return void (prev = null);
      const p: [number, number] = [x(i), y(v)];
      if (!prev) d += `M${p[0]},${p[1]}`;
      else d += s.step ? `H${p[0]}V${p[1]}` : `L${p[0]},${p[1]}`;
      prev = p;
    });
    svg.append(el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    s.values.forEach((v, i) => {
      if (v == null) return;
      const c = el('circle', { cx: x(i), cy: y(v), r: 3.5, fill: s.color, stroke: '#fbfaf7', 'stroke-width': 1.5 });
      c.append(el('title', {}, `${s.name}, ${spec.labels[i]}: ${fmt(v)}`));
      svg.append(c);
    });
  }
  host.replaceChildren(svg);
}

/** Draws `spec` into `host` (with a legend if there are several series) and keeps it fitted to the width. */
export function chart(host: HTMLElement, spec: ChartSpec): void {
  const box = document.createElement('div');
  host.replaceChildren(box);
  if (spec.series.length > 1) {
    const legend = document.createElement('div');
    legend.className = 'legend';
    for (const s of spec.series) {
      const item = document.createElement('span');
      const swatch = document.createElement('i');
      swatch.style.background = s.color;
      item.append(swatch, s.name);
      legend.append(item);
    }
    host.append(legend);
  }
  let w = -1;
  const redraw = (): void => {
    if (box.clientWidth === w) return;
    w = box.clientWidth;
    draw(box, spec);
  };
  new ResizeObserver(redraw).observe(box);
  redraw();
}
