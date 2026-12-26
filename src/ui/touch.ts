// The touches each phone's own apps answer to. iOS: a screen follows a swipe from the left edge and goes back; a sheet
// is pulled down to close. Android: a ripple from the finger. The map itself never takes part: panning from its edge
// stays panning.
import { device } from '../platform/device';

const EDGE = 24; // px from the left edge where a swipe back may start
const FLICK = 0.5; // px per ms: let go this fast and it goes, however short

export function bindTouch(back: () => void): void {
  if (device.platform === 'ios') bindDrags(back);
  else bindRipple();
  // beside a sheet or a dialog: it closes
  addEventListener('click', (e) => (e.target as HTMLElement).matches?.('.ov[data-sheet]') && back());
}

function bindDrags(back: () => void): void {
  let drag: { el: HTMLElement; axis: 'x' | 'y'; x: number; y: number; by: number; at: number; speed: number; live: boolean } | null = null;

  const place = (d: NonNullable<typeof drag>, px: number, ease = ''): void => {
    d.el.style.transition = ease;
    d.el.style.transform = px ? (d.axis === 'x' ? `translateX(${px}px)` : `translateY(${px}px)`) : '';
  };

  addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 1) {
        if (drag?.live) place(drag, 0, 'transform .2s');
        drag = null;
        return;
      }
      const t = e.touches[0];
      const sheet = (e.target as HTMLElement).closest<HTMLElement>('.ov[data-sheet] .ov-body');
      const screen = t.clientX < EDGE ? (e.target as HTMLElement).closest<HTMLElement>('.ov:not(#start):not([data-sheet])') : null;
      const el = sheet ?? screen;
      drag = el && { el, axis: sheet ? 'y' : 'x', x: t.clientX, y: t.clientY, by: 0, at: e.timeStamp, speed: 0, live: false };
    },
    { passive: true },
  );

  addEventListener(
    'touchmove',
    (e) => {
      if (!drag) return;
      const t = e.touches[0];
      const dx = t.clientX - drag.x;
      const dy = t.clientY - drag.y;
      const [along, across] = drag.axis === 'x' ? [dx, dy] : [dy, dx];
      if (!drag.live) {
        if (Math.hypot(dx, dy) < 8) return;
        if (along < Math.abs(across)) return void (drag = null); // a scroll, or the wrong way
        drag.live = true;
      }
      e.preventDefault(); // it moves the screen, not what is on it
      const by = Math.max(0, along);
      drag.speed = (by - drag.by) / Math.max(1, e.timeStamp - drag.at);
      drag.by = by;
      drag.at = e.timeStamp;
      place(drag, by);
    },
    { passive: false },
  );

  const end = (gone: boolean): void => {
    const d = drag;
    drag = null;
    if (!d?.live) return;
    const size = d.axis === 'x' ? innerWidth : d.el.offsetHeight;
    if (!gone || (d.by < size * 0.4 && d.speed < FLICK)) return place(d, 0, 'transform .25s ease-out');
    place(d, size, 'transform .2s ease-out');
    setTimeout(() => {
      back();
      requestAnimationFrame(() => place(d, 0)); // still there if back only closed something on it
    }, 200);
  };
  addEventListener('touchend', () => end(true));
  addEventListener('touchcancel', () => end(false));
}

function bindRipple(): void {
  addEventListener(
    'pointerdown',
    (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button, a.pill, #userDrop a, #lbTabs a');
      if (!b || (b as HTMLButtonElement).disabled) return;
      const r = b.getBoundingClientRect();
      // laid over the button, not put in it: what is in there is React's
      const box = document.createElement('div');
      box.className = 'ripple';
      box.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:${getComputedStyle(b).borderRadius}`;
      const size = 2 * Math.hypot(Math.max(e.clientX - r.left, r.right - e.clientX), Math.max(e.clientY - r.top, r.bottom - e.clientY));
      const drop = document.createElement('i');
      drop.style.cssText = `left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px;width:${size}px;height:${size}px`;
      box.append(drop);
      document.body.append(box);
      drop.addEventListener('animationend', () => box.remove());
      // a button that is gone after the tap takes its ripple along
      addEventListener('click', () => setTimeout(() => b.isConnected || box.remove()), { once: true });
    },
    { passive: true },
  );
}
