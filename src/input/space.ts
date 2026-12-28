/**
 * Space held down over `area` (the map, the studio's picture): `change` hears when it starts and ends. On a button or
 * a link Space is that button's, unless the mouse is over `area`: a button clicked earlier still has the focus.
 * Returns the way to stop listening.
 */
export function watchSpace(area: HTMLElement, change: (held: boolean) => void, when = (): boolean => true): () => void {
  let held = false;
  const set = (on: boolean): void => {
    if (held !== on) change((held = on));
  };
  const down = (ev: KeyboardEvent): void => {
    if (ev.code !== 'Space' || ev.ctrlKey || ev.metaKey || ev.altKey || !when()) return;
    const el = ev.target as HTMLElement;
    if (el.matches('input:not([type=range],[type=checkbox])') || (!held && el !== document.body && !area.matches(':hover'))) return;
    ev.preventDefault(); // no scrolling, no pressing the button clicked last
    set(true);
  };
  const up = (ev: KeyboardEvent): void => {
    if (ev.code !== 'Space' || !held) return;
    ev.preventDefault(); // Firefox presses buttons as the key comes up
    set(false);
  };
  const away = (): void => set(false);
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  addEventListener('blur', away);
  return () => {
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
    removeEventListener('blur', away);
  };
}
