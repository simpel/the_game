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
      while (el.firstChild) body.appendChild(el.firstChild);
      el.appendChild(body);
      // a tap on the backdrop (not on the content) closes it, unless the overlay is data-modal
      if (!el.hasAttribute('data-modal'))
        el.addEventListener('click', (e) => {
          if (e.target === el || e.target === body) Overlay.close(el.id);
        });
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
  isOpen(id: string): boolean {
    const el: HTMLElement = $(id);
    return !el.hidden && !closing.has(el);
  },
};
