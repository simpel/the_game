// A column of round buttons dropping from a HUD button (the time and settings menus).
// One open at a time; a tap anywhere else closes it.
import { $ } from './dom';
import * as motion from './motion';

const menus: { btn: string; menu: string }[] = [];

export const isMenuOpen = (menu: string): boolean => !$(menu).hidden;

export function closeMenu(menu: string): void {
  const m = menus.find((x) => x.menu === menu);
  $(menu).hidden = true;
  if (m) $(m.btn).setAttribute('aria-expanded', 'false');
}

export const closeMenus = (): void => menus.forEach((m) => closeMenu(m.menu));

/** Wires `btn` to toggle `menu`; `render` fills the menu's buttons before it shows. */
export function bindDropMenu(btn: string, menu: string, render: () => void): void {
  menus.push({ btn, menu });
  $(btn).onclick = () => {
    if (isMenuOpen(menu)) return closeMenu(menu);
    closeMenus();
    const r = $(btn).getBoundingClientRect();
    const m = $(menu);
    m.style.left = `${r.left}px`;
    m.style.top = `${r.bottom + 8}px`;
    m.hidden = false;
    $(btn).setAttribute('aria-expanded', 'true');
    render();
    motion.menuIn(Array.from(m.querySelectorAll('button')), 0);
  };
}

addEventListener('pointerdown', (e) => {
  const t = e.target as Node;
  for (const m of menus) if (isMenuOpen(m.menu) && !$(m.menu).contains(t) && !$(m.btn).contains(t)) closeMenu(m.menu);
});
