// Overlay component. Any <div class="ov" id="…" hidden> gets its content wrapped in .ov-body
// (centred, scrolls if tall). open/close/isOpen are the only way overlays are shown or hidden.
import { emit } from '../core/events';
import { $ } from './dom';
import * as motion from './motion';

const closing = new WeakSet<HTMLElement>();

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
    el.hidden = false;
    el.scrollTop = 0;
    motion.overlayIn(el);
    emit('changed');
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
  },
  /** Back to the main menu: every other overlay closes. */
  toMenu(): void {
    for (const el of document.querySelectorAll<HTMLElement>('.ov')) if (el.id !== 'start') Overlay.close(el.id);
    Overlay.open('start');
  },
  isOpen(id: string): boolean {
    const el: HTMLElement = $(id);
    return !el.hidden && !closing.has(el);
  },
};
