// UI motion (DOM only). The canvas game animates itself on the game clock; GSAP never touches it.
import gsap from 'gsap';
import { setCount } from './counter';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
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

// Full-screen overlays: backdrop fades, content drops in with a stagger.
export function overlayIn(el) {
  gsap.killTweensOf(el);
  gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out' });
  const items = el.querySelectorAll('.ov-body > :not(section):not([hidden]), .ov-body > section:not([hidden]) > h2');
  fadeIn(items, 0.045);
  gsap.fromTo(items, { y: -14, scale: 0.97 }, { y: 0, scale: 1, duration: 0.42, ease: 'back.out(1.6)', stagger: 0.045, clearProps: 'transform' });
}
export function overlayOut(el, done) {
  gsap.killTweensOf(el);
  gsap.to(el, { autoAlpha: 0, duration: 0.16, ease: 'power1.in', onComplete: () => { done(); gsap.set(el, { clearProps: 'opacity,visibility' }); } });
}

// Tower / house menu: the buttons slide out from the side of what was picked, one after another.
// Menu, one timeline in four waves: the discs slide out from the item, then the icons pop, then the
// price badges, and the labels come last. Scale and opacity only on the parts, so disabled styles
// (CSS opacity) still apply once the inline styles are cleared.
let menuTl: gsap.core.Timeline | null = null;
export function menuIn(buttons: HTMLElement[], side: number) {
  menuTl?.kill();
  const pick = (sel: string) => buttons.map((b) => b.querySelector<HTMLElement>(sel)).filter(Boolean);
  const icons = pick('svg');
  const prices = pick('.price');
  const tags = pick('.tag');
  const alpha = restingAlpha(buttons);
  const STAGGER = 0.05;
  menuTl = gsap
    .timeline({ onComplete: () => void (menuTl = null) })
    .fromTo(buttons, { autoAlpha: 0, x: -side * 14, scale: 0.85 }, { autoAlpha: alpha, x: 0, scale: 1, duration: 0.3, ease: 'power3.out', stagger: STAGGER, clearProps: 'opacity,visibility,transform' })
    .fromTo(icons, { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: 0.26, ease: 'back.out(2)', stagger: STAGGER, clearProps: 'transform' }, 0.16)
    .fromTo(prices, { scale: 0 }, { scale: 1, duration: 0.24, ease: 'back.out(2.2)', stagger: STAGGER, clearProps: 'transform' }, '>-0.12')
    .fromTo(tags, { autoAlpha: 0, x: -side * 8 }, { autoAlpha: 1, x: 0, duration: 0.26, ease: 'power2.out', stagger: STAGGER, clearProps: 'opacity,visibility,transform' }, '>-0.1');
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

// Health lost on the map: the same grey badge as a spent coin, popping in at the bottom edge of the tower or
// house and rising over it as it fades. Hits close together on the same thing add up in one badge.
const hurtChips = new Map<object, { chip: HTMLElement; total: number; tl: gsap.core.Timeline }>();
export function hurt(who: object, x: number, bottom: number, amount: number) {
  const open = hurtChips.get(who);
  if (open) {
    open.total += amount;
    open.chip.textContent = `−${+open.total.toFixed(1)}`;
    open.tl.kill();
    open.tl = gsap.timeline({ onComplete: () => drop(who) })
      .fromTo(open.chip, { scale: 1.25 }, { scale: 1, duration: 0.3, ease: 'back.out(2)', force3D: false })
      .to(open.chip, { autoAlpha: 0, y: '-=18', duration: 0.5, ease: 'power1.in', force3D: false }, '+=0.45');
    return;
  }
  const chip = document.createElement('span');
  chip.className = 'delta spend';
  chip.textContent = `−${+amount.toFixed(1)}`;
  chip.style.left = `${x}px`;
  chip.style.top = `${bottom}px`;
  document.body.append(chip);
  gsap.set(chip, { xPercent: -50, yPercent: -50, force3D: false });
  const tl = gsap.timeline({ onComplete: () => drop(who) })
    .fromTo(chip, { autoAlpha: 0, y: 4, scale: 0.6 }, { autoAlpha: 1, y: -6, scale: 1, duration: 0.28, ease: 'back.out(2)', force3D: false })
    .to(chip, { autoAlpha: 0, y: -24, duration: 0.5, ease: 'power1.in', force3D: false }, '+=0.45');
  hurtChips.set(who, { chip, total: amount, tl });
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
