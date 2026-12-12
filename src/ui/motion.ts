// UI motion (DOM only). The canvas game animates itself on the game clock; GSAP never touches it.
import gsap from 'gsap';
import { setCount } from './counter';

// imported by screens the server renders too: only the browser has matchMedia
const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
gsap.defaults({ overwrite: 'auto' });
if (reduce) gsap.globalTimeline.timeScale(20);

// Each element's own resting opacity (a disabled card is dimmed by CSS), read before any tween
// touches it, so fade-ins rise from 0 to that and never overshoot to full first.
function restingAlpha(els: Element | ArrayLike<Element>) {
  const list: Element[] = 'length' in els ? Array.from(els) : [els];
  const alpha = list.map((el) => parseFloat(getComputedStyle(el).opacity) || 1);
  return (i) => alpha[i];
}

/** Fades elements from 0 up to their own resting opacity, with an ease that never overshoots it. */
function fadeIn(els: ArrayLike<Element>, stagger: number) {
  const alpha = restingAlpha(els);
  gsap.fromTo(els, { autoAlpha: 0 }, { autoAlpha: alpha, duration: 0.3, ease: 'power1.out', stagger, clearProps: 'opacity,visibility' });
}

// Full-screen overlays: the content drops in with a stagger; the backdrop fades in too, unless the overlay
// replaces another screen (`swap`), where it stays solid so the game never shows through between pages.
export function overlayIn(el, swap = false) {
  gsap.killTweensOf(el);
  // a swap still clears a fade cut short (strict mode remounts the same element mid-tween in dev)
  if (swap) gsap.set(el, { clearProps: 'opacity,visibility' });
  else gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out', clearProps: 'opacity,visibility' });
  const items = el.querySelectorAll('.ov-body > :not(section):not([hidden]), .ov-body > section:not([hidden]) > h2');
  fadeIn(items, 0.045);
  gsap.fromTo(items, { y: -14, scale: 0.97 }, { y: 0, scale: 1, duration: 0.42, ease: 'back.out(1.6)', stagger: 0.045, clearProps: 'transform' });
}

// Menus, one timeline: the discs come out one after another (with their icons and price badges), and
// once every disc is in place the labels follow, quickly. Scale and opacity only on the parts, so
// disabled styles (CSS opacity) still apply once the inline styles are cleared.
// `from`: for the tower / house menu, each button's offset (px) from where it rests to the picked
// item's centre, so the discs fly out from the item; for drop menus a side (1 right, −1 left, 0 none).
let menuTl: gsap.core.Timeline | null = null;
export function menuIn(buttons: HTMLElement[], from: number | { x: number; y: number }[]) {
  menuTl?.kill();
  const pick = (sel: string) => buttons.map((b) => b.querySelector<HTMLElement>(sel)).filter(Boolean);
  const icons = pick('svg, canvas');
  const prices = pick('.price');
  const tags = pick('.tag');
  const alpha = restingAlpha(buttons);
  const STAGGER = 0.045;
  const OUT = 0.32; // one disc's flight
  const start = typeof from === 'number'
    ? { x: -from * 14, y: 0, scale: 0.85 }
    : { x: (i: number) => from[i]?.x ?? 0, y: (i: number) => from[i]?.y ?? 0, scale: 0.3 };
  const placed = OUT + STAGGER * (buttons.length - 1); // when the last disc lands
  const tagCls = (el: HTMLElement) => el.parentElement?.classList;
  const tagFrom = (_: number, el: HTMLElement) => (typeof from === 'number' ? -from * 6 : tagCls(el)?.contains('tt') || tagCls(el)?.contains('tu') ? 0 : tagCls(el)?.contains('tl') ? 6 : -6);
  const tagFromY = (_: number, el: HTMLElement) => (tagCls(el)?.contains('tt') ? 6 : tagCls(el)?.contains('tu') ? -6 : 0);
  menuTl = gsap
    .timeline({ onComplete: () => void (menuTl = null) })
    .fromTo(buttons, { autoAlpha: 0, ...start }, { autoAlpha: alpha, x: 0, y: 0, scale: 1, duration: OUT, ease: 'power3.out', stagger: STAGGER, clearProps: 'opacity,visibility,transform' })
    .fromTo(icons, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.24, ease: 'back.out(2)', stagger: STAGGER, clearProps: 'transform' }, 0.12)
    .fromTo(prices, { scale: 0 }, { scale: 1, duration: 0.22, ease: 'back.out(2.2)', stagger: STAGGER, clearProps: 'transform' }, 0.2)
    .fromTo(tags, { autoAlpha: 0, x: tagFrom, y: tagFromY }, { autoAlpha: 1, x: 0, y: 0, duration: 0.16, ease: 'power2.out', stagger: 0.03, clearProps: 'opacity,visibility,transform' }, placed);
}

// HUD counts (coins, wave): the number rolls (NumberFlow) while the button stays still,
// and the difference floats off it: a rise floats up, a drop sinks grey.
const shown = new Map<HTMLElement, number>();
/** New game: the next counts just appear, no −40 floating off the coin. */
export const resetCounts = (): void => shown.clear();
export function count(numEl: HTMLElement, value: number, kind: 'coin' | 'wave') {
  const before = shown.get(numEl);
  shown.set(numEl, value);
  setCount(numEl, value);
  if (before === undefined || value === before) return;
  // the button itself stays still: only its number rolls (and the time button's pie fills)
  const btn = numEl.parentElement!;
  const gain = value > before;
  const r = btn.getBoundingClientRect();
  const chip = document.createElement('span');
  chip.className = `delta ${kind}` + (gain ? '' : ' spend');
  chip.textContent = (gain ? '+' : '−') + Math.abs(value - before);
  chip.style.left = `${r.left + r.width / 2}px`;
  chip.style.top = `${r.bottom + 4}px`;
  document.body.append(chip);
  // centred with xPercent (GSAP owns the transform); force3D off so the text isn't rasterised mid-move (blurry)
  gsap.set(chip, { xPercent: -50, force3D: false });
  gsap.timeline({ onComplete: () => chip.remove() })
    .fromTo(chip, { autoAlpha: 0, y: gain ? 10 : -4, scale: 0.6 }, { autoAlpha: 1, y: gain ? 0 : 4, scale: 1, duration: 0.28, ease: 'back.out(2)', force3D: false })
    .to(chip, { autoAlpha: 0, y: gain ? -10 : 16, duration: 0.45, ease: 'power1.in', force3D: false }, '+=0.5');
}

// Health lost on the map: the same grey badge as a spent coin, popping in at the bottom edge of the tower
// and rising over it as it fades. Hits close together on the same thing add up in one badge.
const hurtChips = new Map<object, { chip: HTMLElement; total: number; tl: gsap.core.Timeline }>();
export function hurt(who: object, x: number, bottom: number, amount: number) {
  const open = hurtChips.get(who);
  const total = (open?.total ?? 0) + amount;
  hitBadge(who, x, bottom, `−${+total.toFixed(1)}`, -50, 'delta spend');
  hurtChips.get(who)!.total = total;
}
// The house shows what it has left instead: a bigger red badge sitting above it. Every hit pops a new
// badge over the one before, which floats off on its own.
export function livesLeft(x: number, top: number, lives: number) {
  const chip = popChip(x, top, `${Math.max(0, Math.ceil(lives))}`, -100, 'delta lives');
  chip.tl.eventCallback('onComplete', () => chip.el.remove());
}
/** Pops a badge in at (x, y), `yPercent` of its height above it, or bumps the one already on `who`. */
function hitBadge(who: object, x: number, y: number, text: string, yPercent: number, className: string) {
  const open = hurtChips.get(who);
  if (open) {
    open.chip.textContent = text;
    open.tl.kill();
    open.tl = gsap.timeline({ onComplete: () => drop(who) })
      .fromTo(open.chip, { scale: 1.25 }, { scale: 1, duration: 0.3, ease: 'back.out(2)', force3D: false })
      .to(open.chip, { autoAlpha: 0, y: '-=18', duration: 0.5, ease: 'power1.in', force3D: false }, '+=0.45');
    return;
  }
  const { el, tl } = popChip(x, y, text, yPercent, className);
  tl.eventCallback('onComplete', () => drop(who));
  hurtChips.set(who, { chip: el, total: 0, tl });
}
/** A new badge popping in at (x, y), then rising as it fades. Added last, so it sits over any before it. */
function popChip(x: number, y: number, text: string, yPercent: number, className: string) {
  const el = document.createElement('span');
  el.className = className;
  el.textContent = text;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.append(el);
  gsap.set(el, { xPercent: -50, yPercent, force3D: false });
  const tl = gsap.timeline()
    .fromTo(el, { autoAlpha: 0, y: 4, scale: 0.6 }, { autoAlpha: 1, y: -6, scale: 1, duration: 0.28, ease: 'back.out(2)', force3D: false })
    .to(el, { autoAlpha: 0, y: -24, duration: 0.5, ease: 'power1.in', force3D: false }, '+=0.45');
  return { el, tl };
}
function drop(who: object) {
  hurtChips.get(who)?.chip.remove();
  hurtChips.delete(who);
}

// "Drag it onto the map": shake a tray button.
export function wiggle(el) {
  gsap.fromTo(el, { rotation: 0 }, { keyframes: { rotation: [-9, 8, -5, 3, 0] }, duration: 0.42, ease: 'power1.out' });
}

// Centre banner ("New", "Boss", …).
export function banner(el) {
  gsap.killTweensOf(el);
  gsap.timeline()
    .fromTo(el, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.35, ease: 'back.out(1.8)' })
    .to(el, { autoAlpha: 0, y: -10, duration: 0.4, ease: 'power1.in' }, '+=1.1');
}

/** A tray slot slides in from the right, opening its place in the row (the row's 12px gap included). */
export function slideIn(el: HTMLElement) {
  gsap.killTweensOf(el);
  gsap.fromTo(el, { width: 0, marginLeft: -12, x: 60, autoAlpha: 0 }, { width: 'auto', marginLeft: 0, x: 0, autoAlpha: 1, duration: 0.55, ease: 'back.out(1.3)', clearProps: 'all' });
}
/** And back out to the right, closing its place; `done` once it is gone. */
export function slideOut(el: HTMLElement, done: () => void) {
  gsap.killTweensOf(el);
  gsap.to(el, { width: 0, marginLeft: -12, x: 60, autoAlpha: 0, duration: 0.35, ease: 'power2.in', onComplete: () => { done(); gsap.set(el, { clearProps: 'all' }); } });
}
