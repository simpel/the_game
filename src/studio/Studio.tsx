// The image studio's page: the picture as it will be saved, the tools to put the scene together, and the camera.
import { Bug, Camera, ClipboardCopy, ClipboardPaste, Download, Eraser, Route as RoadIcon, Rotate3d, TowerControl, Trash2, Undo2, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { PerspectiveCamera, Raycaster, Vector2, Vector3 } from 'three';
import { roadLength, S } from '../core/state';
import { store } from '../core/storage';
import type { DepotBranch, EnemyType, Point, TowerType } from '../core/types';
import { clamp } from '../core/util';
import { ENEMIES } from '../enemies';
import type { Shot } from '../render/scene';
import { TOWERS, TOWER_ORDER } from '../towers';
import { BRANCH_TEXT, DEPOT_BRANCHES, SHOWN_MAX, TOWER_BRANCHES } from '../towers/branches';
import { view as gameView } from '../ui/view';
import { roadPos } from '../world/road';
import { apply, drawRoad, free, longer, readDoc, reachOf, startFrom, STARTERS, viewOf, type Doc, type EnemyItem, type Level, type MenuSide, type TitleSpot, type TowerItem, type View } from './doc';
import { FORMATS, formatOf, type Format } from './formats';
import { download, png, resized, takePicture, zipped } from './picture';
import { drawHud } from './hud';
import { drawMenu, menuSize } from './menu';
import { drawTitle, spotOf } from './title';

type Render = typeof import('../render/scene');
type Tool = 'camera' | 'road' | 'tower' | 'enemy';
type Picked = { kind: 'tower' | 'enemy'; i: number } | { kind: 'house' } | null;
const TOOLS: [Tool, string, LucideIcon][] = [['camera', 'Camera', Rotate3d], ['road', 'Road', RoadIcon], ['tower', 'Towers', TowerControl], ['enemy', 'Enemies', Bug]];
const HINTS: Record<Tool, string> = {
  camera: 'Drag to turn, two fingers or Space to move, pinch or scroll to zoom. Tap anything to change it.',
  road: 'Drag on from the road’s end. Drag back, or tap the road, to cut it there.',
  tower: 'Tap an empty spot to build, a tower to change it. Drag it to move it.',
  enemy: 'Tap the road to put one there, an enemy to change it. Drag it along the road.',
};
const FOES: [EnemyType, string][] = (['grunt', 'fast', 'swarm', 'armor', 'tank', 'split', 'mend', 'gunner', 'digger', 'boss'] as const).map((t) => [t, ENEMIES[t].name ?? t]);
const SIDES: [MenuSide, string][] = [['auto', 'Auto'], ['right', 'Right'], ['below', 'Below'], ['left', 'Left'], ['above', 'Above']];
const SAVED = 'studio';
const PAST = 100;

/** The scene, kept on this device, with undo. Changes with the same `step` in a row undo as one. */
function useDoc() {
  const [doc, setDoc] = useState<Doc>(() => readDoc(store.getItem(SAVED)) ?? STARTERS.battle.doc);
  const past = useRef<{ doc: Doc; step: string }[]>([]);
  const now = useRef(doc);
  const set = (d: Doc): void => {
    now.current = d;
    setDoc(d);
    store.setItem(SAVED, JSON.stringify(d));
  };
  const edit = (change: (d: Doc) => Partial<Doc>, step = ''): void => {
    const old = now.current;
    if (!step || past.current.at(-1)?.step !== step) past.current = [...past.current.slice(1 - PAST), { doc: old, step }];
    set({ ...old, ...change(old) });
  };
  const undo = (): void => {
    const last = past.current.pop();
    if (last) set(last.doc);
  };
  return { doc, now, edit, undo, canUndo: past.current.length > 0 };
}

export default function Studio() {
  const { doc, now, edit, undo, canUndo } = useDoc();
  const [tool, setTool] = useState<Tool>('camera');
  const [build, setBuild] = useState<TowerType>('gun');
  const [foe, setFoe] = useState<EnemyType>('grunt');
  const [picked, setPicked] = useState<Picked>(null);
  const [render, setRender] = useState<Render | null>(null);
  const [say, setSay] = useState('');
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLCanvasElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLCanvasElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const strokes = useRef(0);
  const [box, setBox] = useState({ w: 100, h: 100 });
  const format = formatOf(doc.format);
  const view = viewOf(doc);

  // the map's code looks for its canvases as it loads: only once they are on the page
  useEffect(() => {
    void Promise.all([import('../render/scene'), import('../render/solids'), import('../render/canvas')]).then(([scene, solids, canvas]) => {
      if (!canvas.gl) return setSay('This browser can’t draw in 3D (WebGL).');
      solids.Outline.step = 0.03;
      setRender(scene);
    });
  }, []);

  // the picture as large as its frame has room for
  useLayoutEffect(() => {
    const fit = (): void => {
      const r = area.current!.getBoundingClientRect();
      const k = Math.min((r.width - 24) / format.w, (r.height - 24) / format.h);
      setBox({ w: Math.max(40, Math.round(format.w * k)), h: Math.max(40, Math.round(format.h * k)) });
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(area.current!);
    return () => watch.disconnect();
  }, [format]);

  // the tower menu, the game's buttons and the title, over the picture
  useLayoutEffect(() => {
    const el = words.current!;
    const dpr = devicePixelRatio || 1;
    Object.assign(el, { width: Math.round(box.w * dpr), height: Math.round(box.h * dpr) });
    const pen = el.getContext('2d')!;
    if (render) drawMenu(pen, render.aimShot, doc, el.width, el.height);
    drawHud(pen, doc, el.width, el.height);
    const at = drawTitle(pen, doc, el.width, el.height);
    grip.current!.hidden = !at;
    if (at) for (const k of ['left', 'top', 'width', 'height'] as const) grip.current!.style[k] = `${at[k] / dpr}px`;
  }, [doc, box, render]);

  const shotOf = (d: Doc, width: number, height: number): Shot => {
    const v = viewOf(d);
    return { ...v, width, height, reach: reachOf(d, v), house: d.house.on };
  };

  // drawn all the time, like the game: new pieces pop up, the flyer bobs
  const live = useRef({ tool, picked, box });
  live.current = { tool, picked, box };
  const saving = useRef(false);
  useEffect(() => {
    if (!render) return;
    let shown: Doc | null = null;
    let last = performance.now();
    let id = 0;
    const eye = new PerspectiveCamera();
    const frame = (t: number): void => {
      id = requestAnimationFrame(frame);
      if (saving.current) return;
      const d = now.current;
      if (shown !== d) apply((shown = d));
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      S.clock += dt;
      S.time += dt;
      const { tool: tl, box: b, picked: p } = live.current;
      gameView.edit = d.dots || tl === 'road' || tl === 'tower';
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const shot = shotOf(d, Math.round(b.w * dpr), Math.round(b.h * dpr));
      render.drawScene(shot);
      // the ring round what is picked: over the picture, never in it
      const at = p && placeOf(p);
      const m = mark.current!;
      m.hidden = !at;
      if (at) {
        render.aimShot(eye, shot);
        const q = new Vector3(at.x, 0.1, at.y).project(eye);
        const size = ((p.kind === 'house' ? 3 : 1) * Math.min(b.w, b.h)) / shot.span;
        Object.assign(m.style, { left: `${((q.x + 1) / 2) * b.w}px`, top: `${((1 - q.y) / 2) * b.h}px`, width: `${size}px`, height: `${size}px` });
      }
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [render]);

  const setView = (v: Partial<View>): void =>
    edit((d) => {
      const n = { ...viewOf(d), ...v };
      n.turn = ((((n.turn + 180) % 360) + 360) % 360) - 180;
      return { views: { ...d.views, [d.format]: { ...n, rise: clamp(n.rise, 5, 90), span: clamp(n.span, 0.8, 80), lens: clamp(n.lens, 8, 75) } } };
    }, 'view');

  const setTitle = (v: Partial<Doc['title']>, step = ''): void => edit((d) => ({ title: { ...d.title, ...v } }), step);
  const moveTitle = (v: Partial<TitleSpot>, step: string): void => edit((d) => ({ titleAt: { ...d.titleAt, [d.format]: { ...spotOf(d), ...v } } }), step);
  const dragTitle = (ev: ReactPointerEvent<HTMLDivElement>): void => {
    const el = ev.currentTarget;
    el.setPointerCapture(ev.pointerId);
    const from = spotOf(now.current);
    const step = `title${++strokes.current}`;
    el.onpointermove = (m) => moveTitle({ x: clamp(from.x + (m.clientX - ev.clientX) / box.w, 0, 1), y: clamp(from.y + (m.clientY - ev.clientY) / box.h, 0, 1) }, step);
    el.onpointerup = el.onpointercancel = () => (el.onpointermove = null);
  };

  const on = useHands({ now, render, map, tool, build, foe, edit, setView, setPicked, shotOf });

  const change = <T extends 'towers' | 'enemies'>(list: T, i: number, v: Partial<Doc[T][number]>, step = ''): void =>
    edit((d) => ({ [list]: d[list].map((o, k) => (k === i ? { ...o, ...v } : o)) }) as Partial<Doc>, step);
  const drop = (list: 'towers' | 'enemies', i: number): void => {
    setPicked(null);
    edit((d) => ({ [list]: (d[list] as unknown[]).filter((_, k) => k !== i) }) as Partial<Doc>);
  };
  /** One menu at a time, as in the game; -1: none. */
  const openMenu = (i: number): void => edit((d) => ({ towers: d.towers.map((o, k) => ({ ...o, menu: k === i ? { side: 'auto' } : undefined })) }));
  const house = (v: Partial<Doc['house']>, step = ''): void => edit((d) => ({ house: { ...d.house, ...v } }), step);

  /** One picture at its full size, with everything on it. */
  const take = (r: Render, d: Doc): HTMLCanvasElement => {
    const { w, h } = formatOf(d.format);
    gameView.edit = d.dots;
    // everything new has finished popping up
    const small = shotOf(d, 64, 64);
    for (let i = 0; i < 40; i++) {
      S.clock += 0.1;
      r.drawScene(small);
    }
    const pic = takePicture(r.drawScene, map.current!, shotOf(d, w, h));
    const pen = pic.getContext('2d')!;
    drawMenu(pen, r.aimShot, d, w, h);
    drawHud(pen, d, w, h);
    drawTitle(pen, d, w, h);
    return pic;
  };
  const save = async (what: 'this' | 'icons' | 'all'): Promise<void> => {
    if (!render || busy) return;
    setBusy(true);
    const shown = (): Promise<void> => new Promise((r) => setTimeout(r, 50)); // lets the words show first
    setSay('Taking the picture…');
    await shown();
    saving.current = true;
    try {
      const d = now.current;
      const files: { name: string; data: Blob }[] = [];
      const own = (f: Format): string => `road-${f.id}-${f.w}x${f.h}.png`;
      const icons = async (pic: HTMLCanvasElement, sizes: [string, number][], folder = ''): Promise<void> => {
        for (const [name, side] of sizes) files.push({ name: `${folder}${name}.png`, data: await png(resized(pic, side, side)) });
      };
      if (what === 'all') {
        for (const [i, f] of FORMATS.entries()) {
          setSay(`Picture ${i + 1} of ${FORMATS.length}: ${f.name}…`);
          await shown();
          // one never looked at has the camera it would open with
          const pic = take(render, { ...d, format: f.id, views: { ...d.views, [f.id]: d.views[f.id] ?? viewOf(d) } });
          if (f.also) await icons(pic, f.also, 'icons/');
          else files.push({ name: own(f), data: await png(pic) });
        }
        download(await zipped(files), 'road-pictures.zip');
        return setSay(`${files.length} pictures saved in road-pictures.zip`);
      }
      const pic = take(render, d);
      if (what === 'icons' && format.also) await icons(pic, format.also);
      else files.push({ name: own(format), data: await png(pic) });
      for (const { name, data } of files) {
        download(data, name);
        await new Promise((r) => setTimeout(r, 250)); // browsers drop downloads that come at once
      }
      setSay(files.length > 1 ? `${files.length} pictures saved` : 'Saved');
    } catch (e) {
      setSay(`That didn’t work: ${(e as Error).message}`);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const copy = (): void => void navigator.clipboard.writeText(JSON.stringify(doc)).then(() => setSay('Scene copied'), () => setSay('Could not copy'));
  const paste = async (): Promise<void> => {
    const d = readDoc(await navigator.clipboard.readText().catch(() => null));
    if (!d) return setSay('No scene on the clipboard');
    setPicked(null);
    edit(() => d);
    setSay('Scene pasted');
  };

  const t = picked?.kind === 'tower' ? doc.towers[picked.i] : undefined;
  const e = picked?.kind === 'enemy' ? doc.enemies[picked.i] : undefined;
  return (
    <div id="studio">
      <canvas id="c" hidden />
      <div id="area" ref={area}>
        <div id="frame" style={{ width: box.w, height: box.h }}>
          <canvas id="s" ref={map} role="img" aria-label="The picture" {...on} />
          <canvas id="words" ref={words} aria-hidden="true" />
          <div id="grip" ref={grip} hidden title="Drag to move the title" onPointerDown={dragTitle} />
          <div id="mark" ref={mark} hidden />
          {format.safe && <div id="safe" style={{ width: `${(format.safe.w / format.w) * 100}%`, height: `${(format.safe.h / format.h) * 100}%` }} />}
        </div>
      </div>
      <div id="panel">
        <header>
          <a href="/">Road</a>
          <h1>Image studio</h1>
          <button disabled={!canUndo} onClick={() => (setPicked(null), undo())} aria-label="Undo" title="Undo"><Undo2 size={18} /></button>
          <button onClick={copy} aria-label="Copy the scene" title="Copy the scene"><ClipboardCopy size={18} /></button>
          <button onClick={() => void paste()} aria-label="Paste a scene" title="Paste a scene"><ClipboardPaste size={18} /></button>
        </header>

        <Group name="Picture">
          <select
            aria-label="Picture"
            value={format.id}
            onChange={(ev) => {
              const id = ev.target.value;
              // each picture has its own camera, starting from the one before it
              edit((d) => ({ format: id, views: { ...d.views, [id]: d.views[id] ?? viewOf(d) } }));
            }}
          >
            {FORMATS.map((f) => <option key={f.id} value={f.id}>{`${f.name} · ${f.w} × ${f.h}`}</option>)}
          </select>
          <p>{format.note}</p>
          <div className="row">
            <button className="main" disabled={!render || busy} onClick={() => void save('this')}><Download size={18} />Save picture</button>
            {format.also && <button disabled={!render || busy} onClick={() => void save('icons')}>All icon sizes</button>}
            <button disabled={!render || busy} onClick={() => void save('all')}>Save all formats</button>
          </div>
          <p role="status">{say}</p>
        </Group>

        <Group name="Layouts">
          <div className="row">
            {Object.entries(STARTERS).map(([id, s]) => (
              <button key={id} onClick={() => (setPicked(null), edit((d) => startFrom(d, s.doc)))}>{s.name}</button>
            ))}
          </div>
        </Group>

        {format.screen && (
          <Group name="Game buttons">
            <Check name="Shown" value={doc.ui.on} set={(v) => edit((d) => ({ ui: { ...d.ui, on: v } }))} />
            {doc.ui.on && (
              <>
                <Slide name="Coins" min={0} max={200} value={doc.ui.coins} set={(v) => edit((d) => ({ ui: { ...d.ui, coins: v } }), 'coins')} />
                <Slide name="Wave" min={1} max={99} value={doc.ui.wave} set={(v) => edit((d) => ({ ui: { ...d.ui, wave: v } }), 'wave')} />
                <Slide name="Health" min={0} max={100} value={Math.round(doc.house.health * 100)} set={(v) => house({ health: v / 100 }, 'house')} />
              </>
            )}
          </Group>
        )}

        {format.id !== 'icon' && (
          <Group name="Title">
            <Check name="Shown" value={doc.title.on} set={(v) => setTitle({ on: v })} />
            {doc.title.on && (
              <>
                <input type="text" aria-label="Title" value={doc.title.text} maxLength={40} onChange={(ev) => setTitle({ text: ev.target.value }, 'words')} />
                <Slide name="Size" min={4} max={40} value={spotOf(doc).size} unit="%" set={(v) => moveTitle({ size: v }, 'size')} />
                <Check name="White" value={doc.title.light} set={(v) => setTitle({ light: v })} />
                <p>Drag it on the picture to move it. Each picture keeps its own place and size.</p>
              </>
            )}
          </Group>
        )}

        <div className="tabs" role="group" aria-label="Tool">
          {TOOLS.map(([id, name, Icon]) => (
            <button key={id} aria-pressed={tool === id} onClick={() => (setTool(id), setPicked(null))}><Icon size={18} />{name}</button>
          ))}
        </div>
        <p>{HINTS[tool]}</p>

        {t && picked?.kind === 'tower' && (
          <Group name={TOWERS[t.type].name} drop={() => drop('towers', picked.i)}>
            <Choice all={towerNames} value={t.type} pick={(type) => change('towers', picked.i, { type })} />
            {(TOWER_BRANCHES as Level[]).map((b) => (
              <Steps key={b} name={BRANCH_TEXT[b].name} value={t.up[b]} set={(v) => change('towers', picked.i, { up: { ...t.up, [b]: v } })} />
            ))}
            <Check name="Aims by itself" value={t.aim === null} set={(v) => change('towers', picked.i, { aim: v ? null : 0 })} />
            {t.aim !== null && <Slide name="Aim" min={-180} max={180} value={t.aim} unit="°" set={(v) => change('towers', picked.i, { aim: v }, 'aim')} />}
            <Check name="Menu open" value={!!t.menu} set={(v) => openMenu(v ? picked.i : -1)} />
            {t.menu && (
              <>
                <Choice all={SIDES} value={t.menu.side} pick={(side) => change('towers', picked.i, { menu: { ...t.menu!, side } })} />
                <Slide name="Menu size" min={4} max={25} step={0.1} value={menuSize(doc, t)} unit="%" set={(v) => change('towers', picked.i, { menu: { ...t.menu!, size: v } }, 'menu')} />
              </>
            )}
          </Group>
        )}
        {e && picked?.kind === 'enemy' && (
          <Group name={ENEMIES[e.type].name ?? e.type} drop={() => drop('enemies', picked.i)}>
            <Choice all={FOES} value={e.type} pick={(type) => change('enemies', picked.i, { type })} />
            <Slide name="Health" min={5} max={100} value={Math.round(e.health * 100)} unit="%" set={(v) => change('enemies', picked.i, { health: v / 100 }, 'health')} />
            <Slide name="Along the road" min={0} max={doc.road.length - 1} step={0.1} value={e.at} set={(v) => change('enemies', picked.i, { at: v }, 'at')} />
            <Check name="Slowed by frost" value={e.frost} set={(v) => change('enemies', picked.i, { frost: v })} />
          </Group>
        )}
        {!t && !e && tool === 'tower' && (
          <Group name="Build"><Choice all={towerNames} value={build} pick={setBuild} /></Group>
        )}
        {!t && !e && tool === 'enemy' && (
          <Group name="Send"><Choice all={FOES} value={foe} pick={setFoe} /></Group>
        )}
        {tool === 'road' && (
          <div className="row">
            <button onClick={() => edit((d) => ({ road: longer(d, 10) }))}>10 longer</button>
            <button onClick={() => edit((d) => ({ road: d.road.slice(0, 2) }))}><Eraser size={18} />Start over</button>
          </div>
        )}

        <Group name="Camera" icon={Camera}>
          <Slide name="Height" min={5} max={90} value={Math.round(view.rise)} unit="°" set={(v) => setView({ rise: v })} />
          <Slide name="Turn" min={-180} max={180} value={Math.round(view.turn)} unit="°" set={(v) => setView({ turn: v })} />
          <Slide name="Zoom" min={-6.3} max={0.3} step={0.02} value={-Math.log2(view.span)} show={`${view.span.toFixed(1)} cells`} set={(v) => setView({ span: 2 ** -v })} />
          <Slide name="Lens" min={8} max={75} value={Math.round(view.lens)} unit="°" set={(v) => setView({ lens: v })} />
          <div className="row">
            <button onClick={() => setView({ rise: 48, turn: 0, lens: 33 })}>As in the game</button>
            <button onClick={() => setView({ rise: 34, turn: -40, lens: 45 })}>Over a table</button>
            <button onClick={() => setView({ rise: 90, turn: 0 })}>From above</button>
          </div>
        </Group>

        <Group name="Home base">
          <Check name="Shown" value={doc.house.on} set={(v) => house({ on: v })} />
          {doc.house.on && (
            <>
              {(DEPOT_BRANCHES as DepotBranch[]).map((b) => (
                <Steps key={b} name={BRANCH_TEXT[b].name} value={doc.house.up[b]} set={(v) => house({ up: { ...doc.house.up, [b]: v } })} />
              ))}
              {doc.house.up.heli > 0 && <Check name="Helicopter in the air" value={doc.house.fly} set={(v) => house({ fly: v })} />}
              <Slide name="Health" min={0} max={100} value={Math.round(doc.house.health * 100)} unit="%" set={(v) => house({ health: v / 100 }, 'house')} />
            </>
          )}
        </Group>

        <Group name="Scene">
          <Check name="Towers firing" value={doc.shots} set={(v) => edit(() => ({ shots: v }))} />
          <Check name="Build dots" value={doc.dots} set={(v) => edit(() => ({ dots: v }))} />
          <Check name="Lakes, mountains and grass" value={doc.land} set={(v) => edit(() => ({ land: v }))} />
          <div className="row">
            <button onClick={() => edit(() => ({ seed: 1 + Math.floor(Math.random() * 1e6) }))}>Another house and land</button>
          </div>
        </Group>
      </div>
    </div>
  );
}

const towerNames: [TowerType, string][] = TOWER_ORDER.filter((t) => t !== 'gate').map((t) => [t, TOWERS[t].name]);

/** Where a picked thing is on the map right now. */
function placeOf(p: NonNullable<Picked>): Point | null {
  if (p.kind === 'house') return { x: 0, y: 0 };
  return (p.kind === 'tower' ? S.towers : S.enemies)[p.i] ?? null;
}

interface Hands {
  now: { current: Doc };
  render: Render | null;
  map: { current: HTMLCanvasElement | null };
  tool: Tool;
  build: TowerType;
  foe: EnemyType;
  edit: (change: (d: Doc) => Partial<Doc>, step?: string) => void;
  setView: (v: Partial<View>) => void;
  setPicked: (p: Picked) => void;
  shotOf: (d: Doc, w: number, h: number) => Shot;
}
/** Fingers and mouse on the picture. */
function useHands({ now, render, map, tool, build, foe, edit, setView, setPicked, shotOf }: Hands) {
  const eye = useRef(new PerspectiveCamera());
  const down = useRef(new Map<number, Point>());
  /** What the one finger down is doing. */
  const act = useRef<{ kind: 'turn' | 'pan' | 'road' | 'tower' | 'enemy'; from: Point; last: Point; hold: Point | null; i: number; moved: boolean; step: string } | null>(null);
  const strokes = useRef(0);
  const space = useSpace(map);

  /** The ground under a point of the picture; none above the horizon. */
  const ground = (p: Point): Point | null => {
    const r = map.current!.getBoundingClientRect();
    render!.aimShot(eye.current, shotOf(now.current, r.width, r.height));
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((p.x - r.left) / r.width) * 2 - 1, 1 - ((p.y - r.top) / r.height) * 2), eye.current);
    const { origin: o, direction: d } = ray.ray;
    if (d.y > -0.01) return null;
    return { x: o.x - (d.x * o.y) / d.y, y: o.z - (d.z * o.y) / d.y };
  };
  /** Moves the camera so `hold` lies under `p`. */
  const pan = (p: Point, hold: Point | null): void => {
    const g = ground(p);
    if (!g || !hold) return;
    const v = viewOf(now.current);
    setView({ x: v.x + hold.x - g.x, y: v.y + hold.y - g.y });
  };
  const cell = (g: Point): Point => ({ x: Math.round(g.x), y: Math.round(g.y) });
  const hit = (g: Point): Picked => {
    const near = (all: Point[], r: number): number => {
      let best = -1;
      all.forEach((o, i) => {
        const l = Math.hypot(o.x - g.x, o.y - g.y);
        if (l < r) [best, r] = [i, l];
      });
      return best;
    };
    const e = near(S.enemies, 0.45);
    if (e >= 0) return { kind: 'enemy', i: e };
    const t = near(S.towers, 0.6);
    if (t >= 0) return { kind: 'tower', i: t };
    return now.current.house.on && Math.hypot(g.x, g.y) < 1.1 ? { kind: 'house' } : null;
  };
  /** How far along the road its nearest point to `g` is, and how far off it `g` lies. */
  const along = (g: Point): { at: number; off: number } => {
    let best = { at: 0, off: Infinity };
    for (let at = 0; at <= roadLength(); at += 0.05) {
      const p = roadPos(at);
      const off = Math.hypot(p.x - g.x, p.y - g.y);
      if (off < best.off) best = { at: Math.round(at * 100) / 100, off };
    }
    return best;
  };

  const onPointerDown = (ev: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (!render) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    const p = { x: ev.clientX, y: ev.clientY };
    down.current.set(ev.pointerId, p);
    if (down.current.size > 1) return void (act.current = null); // two fingers: the camera, whatever the tool
    const g = ground(p);
    const what = g && hit(g);
    const step = `hand${++strokes.current}`;
    const base = { from: p, last: p, hold: g, i: -1, moved: false, step };
    if (space.current) act.current = { ...base, kind: 'pan', moved: true }; // never a tap
    else if (ev.shiftKey || ev.button > 0) act.current = { ...base, kind: 'pan' };
    else if (tool === 'road' && g) {
      act.current = { ...base, kind: 'road' };
      edit((d) => ({ road: drawRoad(d, cell(g), true) }), step);
    } else if (tool !== 'road' && what && what.kind !== 'house' && (tool === what.kind)) act.current = { ...base, kind: what.kind, i: what.i };
    else act.current = { ...base, kind: tool === 'camera' ? 'turn' : 'pan' };
  };

  const onPointerMove = (ev: ReactPointerEvent<HTMLCanvasElement>): void => {
    const before = down.current.get(ev.pointerId);
    if (!render || !before) return;
    const p = { x: ev.clientX, y: ev.clientY };
    if (down.current.size === 2) {
      const other = [...down.current].find(([id]) => id !== ev.pointerId)![1];
      const mid = (a: Point) => ({ x: (a.x + other.x) / 2, y: (a.y + other.y) / 2 });
      const hold = ground(mid(before));
      const [l0, l1] = [before, p].map((a) => Math.hypot(a.x - other.x, a.y - other.y));
      const [a0, a1] = [before, p].map((a) => Math.atan2(a.y - other.y, a.x - other.x));
      const v = viewOf(now.current);
      const twist = (Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0)) * 180) / Math.PI;
      setView({ span: (v.span * l0) / Math.max(1, l1), turn: v.turn + twist });
      pan(mid(p), hold);
      down.current.set(ev.pointerId, p);
      return;
    }
    down.current.set(ev.pointerId, p);
    const a = act.current;
    if (!a) return;
    if (!a.moved && Math.hypot(p.x - a.from.x, p.y - a.from.y) < 6) return;
    a.moved = true;
    const [dx, dy] = [p.x - a.last.x, p.y - a.last.y];
    a.last = p;
    if (a.kind === 'turn') {
      const v = viewOf(now.current);
      return setView({ turn: v.turn - dx * 0.35, rise: v.rise + dy * 0.3 });
    }
    if (a.kind === 'pan') return pan(p, a.hold);
    const g = ground(p);
    if (!g) return;
    if (a.kind === 'road') return edit((d) => ({ road: drawRoad(d, cell(g), false) }), a.step);
    if (a.kind === 'enemy') return edit((d) => ({ enemies: d.enemies.map((e, i): EnemyItem => (i === a.i ? { ...e, at: along(g).at } : e)) }), a.step);
    const c = cell(g);
    if (free(now.current, c.x, c.y)) edit((d) => ({ towers: d.towers.map((t, i): TowerItem => (i === a.i ? { ...t, ...c } : t)) }), a.step);
  };

  const onPointerUp = (ev: ReactPointerEvent<HTMLCanvasElement>): void => {
    down.current.delete(ev.pointerId);
    const a = act.current;
    act.current = null;
    if (!a || a.moved || a.kind === 'road' || !a.hold || ev.type === 'pointercancel') return;
    // a tap: what is there, or something new
    const g = a.hold;
    const what = hit(g);
    if (what) return setPicked(what);
    const d = now.current;
    const c = cell(g);
    if (tool === 'tower' && free(d, c.x, c.y)) {
      setPicked({ kind: 'tower', i: d.towers.length });
      return edit((o) => ({ towers: [...o.towers, { type: build, ...c, up: { reach: 0, power: 0, speed: 0 }, aim: null }] }));
    }
    const { at, off } = along(g);
    if (tool === 'enemy' && off < 0.6) {
      setPicked({ kind: 'enemy', i: d.enemies.length });
      return edit((o) => ({ enemies: [...o.enemies, { type: foe, at, health: 1, frost: false }] }));
    }
    setPicked(null);
  };

  // React listens to the wheel passively: the page would scroll along
  const wheel = useRef((_: WheelEvent) => {});
  wheel.current = (ev) => {
    ev.preventDefault();
    setView({ span: viewOf(now.current).span * Math.exp(clamp(ev.deltaY, -100, 100) * 0.002) });
  };
  useEffect(() => {
    const el = map.current!;
    const go = (ev: WheelEvent): void => wheel.current(ev);
    el.addEventListener('wheel', go, { passive: false });
    return () => el.removeEventListener('wheel', go);
  }, []);

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp, onContextMenu: (ev: { preventDefault(): void }) => ev.preventDefault() };
}

/** Whether Space is held for moving the camera. In the panel it still presses buttons, unless the mouse is over the picture. */
function useSpace(map: { current: HTMLCanvasElement | null }): { current: boolean } {
  const held = useRef(false);
  useEffect(() => {
    const frame = map.current!.parentElement!;
    const hold = (on: boolean): void => {
      held.current = on;
      frame.classList.toggle('move', on);
    };
    const down = (ev: KeyboardEvent): void => {
      if (ev.code !== 'Space' || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const el = ev.target as HTMLElement;
      if (el.matches('input[type=text]') || (!held.current && el !== document.body && !frame.matches(':hover'))) return;
      ev.preventDefault(); // no scrolling, no pressing the button clicked last
      hold(true);
    };
    const up = (ev: KeyboardEvent): void => {
      if (ev.code !== 'Space' || !held.current) return;
      ev.preventDefault(); // Firefox presses buttons as the key comes up
      hold(false);
    };
    const away = (): void => hold(false);
    addEventListener('keydown', down);
    addEventListener('keyup', up);
    addEventListener('blur', away);
    return () => {
      removeEventListener('keydown', down);
      removeEventListener('keyup', up);
      removeEventListener('blur', away);
    };
  }, []);
  return held;
}

function Group({ name, icon: Icon, drop, children }: { name: string; icon?: LucideIcon; drop?: () => void; children: ReactNode }) {
  return (
    <section>
      <h2>
        {Icon && <Icon size={16} />}
        {name}
        {drop && <button onClick={drop} aria-label="Remove" title="Remove"><Trash2 size={18} /></button>}
      </h2>
      {children}
    </section>
  );
}

function Choice<T extends string>({ all, value, pick }: { all: [T, string][]; value: T; pick: (v: T) => void }) {
  return (
    <div className="row">
      {all.map(([id, name]) => <button key={id} aria-pressed={id === value} onClick={() => pick(id)}>{name}</button>)}
    </div>
  );
}

function Steps({ name, value, set }: { name: string; value: number; set: (v: number) => void }) {
  return (
    <div className="line">
      <span>{name}</span>
      <button disabled={value <= 0} aria-label={`${name}: less`} onClick={() => set(value - 1)}>−</button>
      <b>{value}</b>
      <button disabled={value >= SHOWN_MAX} aria-label={`${name}: more`} onClick={() => set(value + 1)}>+</button>
    </div>
  );
}

function Slide({ name, min, max, step = 1, value, unit = '', show, set }: { name: string; min: number; max: number; step?: number; value: number; unit?: string; show?: string; set: (v: number) => void }) {
  return (
    <label className="line">
      <span>{name}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(ev) => set(+ev.target.value)} />
      <b>{show ?? `${value}${unit}`}</b>
    </label>
  );
}

function Check({ name, value, set }: { name: string; value: boolean; set: (v: boolean) => void }) {
  return (
    <label className="line">
      <span>{name}</span>
      <input type="checkbox" checked={value} onChange={(ev) => set(ev.target.checked)} />
    </label>
  );
}
