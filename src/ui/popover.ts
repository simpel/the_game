// The upgrade popover above a picked tower or the depot.
import { emit } from '../core/events';
import { S } from '../core/state';
import type { Upgradable } from '../core/types';
import { clamp } from '../core/util';
import { cam, toScreen } from '../render/camera';
import { screen } from '../render/canvas';
import { BRANCH_MAX, BRANCH_TEXT, DEPOT_BRANCHES, TOWER_BRANCHES, UPGRADE_COST } from '../towers/branches';
import { removeTower } from '../towers/placement';
import { startUpgrade } from '../towers/upgrades';
import { $ } from './dom';
import { BRANCH_ICONS } from './icons';
import * as motion from './motion';
import { view } from './view';

export function openPopover(t: Upgradable): void {
  view.pick = t;
  view.focus = null;
  renderPopover();
  emit('changed');
}

export function closePopover(): void {
  view.pick = null;
  $('pop').hidden = true;
}

export function renderPopover(): void {
  const t = view.pick;
  if (!t) return closePopover();
  const branches = t.kind === 'depot' ? DEPOT_BRANCHES : TOWER_BRANCHES;
  const box = $('brs');
  box.innerHTML = '';
  for (const b of branches) {
    const n = (t.upgrades as Record<string, number>)[b];
    const btn = document.createElement('button');
    btn.className = 'pb br';
    btn.setAttribute('aria-label', 'Upgrade ' + BRANCH_ICONS[b][0]);
    const next = BRANCH_TEXT[b].next;
    const label = Array.isArray(next) ? next[n ? 1 : 0] : next;
    btn.innerHTML = BRANCH_ICONS[b][1] + (n >= BRANCH_MAX ? '<b>max</b>' : `<b>${label}</b>`);
    const f = (n / BRANCH_MAX) * 100; // the border fills clockwise with this branch's level
    btn.style.cssText = `border:2.5px solid transparent;background:linear-gradient(var(--bg),var(--bg)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box`;
    btn.disabled = n >= BRANCH_MAX || S.coins < UPGRADE_COST || !!t.job;
    btn.onclick = () => {
      if (startUpgrade(t, b)) closePopover();
      emit('changed');
    };
    box.appendChild(btn);
  }
  $('pickBtn').hidden = t.kind === 'depot';
  const pop = $('pop');
  if (pop.hidden) {
    pop.hidden = false;
    positionPopover(); // before it is drawn, so it doesn't flash at its old spot
    motion.popIn(pop);
  }
}

/** Keeps the popover above its tower as the camera moves. */
export function positionPopover(): void {
  const t = view.pick;
  if (!t) return;
  const p = toScreen(t.x, t.y);
  const el = $('pop');
  const half = el.offsetWidth / 2;
  el.style.left = clamp(p.x, half + 8, screen.width - half - 8) + 'px';
  el.style.top = Math.max(el.offsetHeight + 20, p.y - 0.45 * cam.z) + 'px';
}

/** "remove": the picked tower goes back to the tray. */
export function removePicked(): void {
  const t = view.pick;
  if (!t || t.kind === 'depot') return;
  removeTower(t);
  closePopover();
}
