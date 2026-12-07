// UI motion (DOM only). The canvas game animates itself on the game clock; GSAP never touches it.
import gsap from 'gsap';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
gsap.defaults({ overwrite: 'auto' });
if (reduce) gsap.globalTimeline.timeScale(20);

// Full-screen overlays: backdrop fades, content drops in with a stagger.
export function overlayIn(el) {
  gsap.killTweensOf(el);
  gsap.fromTo(el, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out' });
  const items = el.querySelectorAll('.ov-body > :not(section):not([hidden]), .ov-body > section:not([hidden]) > h2, .ov-body .card');
  gsap.fromTo(items, { y: -14, autoAlpha: 0, scale: 0.97 },
    { y: 0, autoAlpha: 1, scale: 1, duration: 0.42, ease: 'back.out(1.6)', stagger: 0.045, clearProps: 'transform,opacity,visibility' });
}
export function overlayOut(el, done) {
  gsap.killTweensOf(el);
  gsap.to(el, { autoAlpha: 0, duration: 0.16, ease: 'power1.in', onComplete: () => { done(); gsap.set(el, { clearProps: 'opacity,visibility' }); } });
}

// Cards added into an already open overlay (e.g. the next upgrade pick).
export function cardsIn(els) {
  gsap.fromTo(els, { y: -12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.38, ease: 'back.out(1.6)', stagger: 0.05, clearProps: 'transform,opacity,visibility' });
}

// Tower / depot upgrade popover.
export function popIn(el) {
  gsap.fromTo(el, { autoAlpha: 0, scale: 0.92 }, { autoAlpha: 1, scale: 1, duration: 0.28, ease: 'back.out(2)', clearProps: 'opacity,visibility,scale' });
}

// Build/delete toggle: slides in from the right; the knob springs between the two buttons.
let togShown = null;
export function toggleShow(el, show) {
  if (togShown === show) return;
  togShown = show;
  gsap.to(el, { x: show ? 0 : 110, duration: show ? 0.45 : 0.25, ease: show ? 'back.out(1.4)' : 'power2.in' });
}
let knobDel = null;
export function knobTo(knob, del) {
  if (knobDel === del) return;
  const first = knobDel === null;
  knobDel = del;
  gsap.to(knob, { y: del ? 50 : 0, backgroundColor: del ? '#e05a47' : '#3a3a40', duration: first ? 0 : 0.42, ease: 'back.out(2.2)' });
}

// Coin button: number pops when it changes; breathes green while an upgrade is ready.
let shownCoins = null, pulse = null;
export function coins(btn, numEl, value, ready) {
  if (shownCoins !== null && value !== shownCoins) {
    gsap.fromTo(numEl, { scale: value > shownCoins ? 1.35 : 0.8 }, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.5)' });
  }
  shownCoins = value;
  numEl.textContent = value;
  if (ready && !pulse) {
    pulse = gsap.timeline({ repeat: -1, yoyo: true }).to(btn, { scale: 1.1, boxShadow: '0 0 0 6px rgba(90,164,105,.22)', duration: 0.8, ease: 'sine.inOut' });
  } else if (!ready && pulse) {
    pulse.kill(); pulse = null;
    gsap.to(btn, { scale: 1, boxShadow: '0 2px 8px rgba(60,50,40,.1)', duration: 0.2, clearProps: 'transform,boxShadow' });
  }
}
export function plusBadge(el, show) {
  if (show === !el.hidden) return;
  if (show) { el.hidden = false; gsap.fromTo(el, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.5)' }); }
  else gsap.to(el, { scale: 0, duration: 0.15, onComplete: () => { el.hidden = true; } });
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
