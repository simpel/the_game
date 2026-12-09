// Overlay component. Any <div class="ov" id="…" hidden> gets its content wrapped in .ov-body
// (centred, scrolls if tall). open/close/isOpen are the only way overlays are shown or hidden.
import { emit } from '../core/events';
import { $ } from './dom';
import * as motion from './motion';
import gsap from 'gsap';

const closing = new WeakSet<HTMLElement>();
const watchers: (() => void)[] = [];
let still = false; // opening without the entrance animation (Overlay.still)
const changed = (): void => watchers.forEach((fn) => fn());

export const Overlay = {
  init(): void {
    for (const el of document.querySelectorAll<HTMLElement>('.ov')) {
      if (el.firstElementChild?.classList.contains('ov-body')) continue;
      const body = document.createElement('div');
      body.className = 'ov-body';
      // the back button sits outside the body: the body's items animate with transforms, which would drag a fixed child along
      const back = el.querySelector(':scope > .back');
      while (el.firstChild) if (el.firstChild !== back) body.appendChild(el.firstChild); else el.removeChild(back);
      el.appendChild(body);
      if (back) el.appendChild(back);
    }
  },
  open(id: string): void {
    const el: HTMLElement = $(id);
    if (!el.hidden && !closing.has(el)) return;
    closing.delete(el);
    el.parentElement?.appendChild(el); // the newest overlay on top: same z-index, so the later one in the page wins
    el.hidden = false;
    el.scrollTop = 0;
    if (still) gsap.set(el, { autoAlpha: 1 });
    else motion.overlayIn(el);
    emit('changed');
    changed();
  },
  close(id: string): void {
    const el: HTMLElement = $(id);
    if (el.hidden || closing.has(el)) return;
    closing.add(el);
    motion.overlayOut(el, () => {
      if (!closing.has(el)) return;
      el.hidden = true;
      closing.delete(el);
    });
    emit('changed');
    changed();
  },
  /** Back to the main menu: every other overlay closes. */
  toMenu(): void {
    Overlay.open('start'); // first, so the URL goes straight to / (the router follows the top overlay)
    for (const el of document.querySelectorAll<HTMLElement>('.ov')) if (el.id !== 'start') Overlay.close(el.id);
  },
  /** Runs `fn` with overlays opening at once, no fade: the screen a page loads on is simply there (a fade would
   *  show the game through it). */
  still(fn: () => void): void {
    still = true;
    try {
      fn();
    } finally {
      still = false;
    }
  },
  /** Called after any overlay opens or closes (the router keeps the URL in step). */
  onChange(fn: () => void): void {
    watchers.push(fn);
  },
  isOpen(id: string): boolean {
    const el: HTMLElement = $(id);
    return !el.hidden && !closing.has(el);
  },
};
