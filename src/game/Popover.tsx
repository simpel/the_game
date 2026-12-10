// The tower and house menu: icon buttons on an arc round what was picked, each with its label and price badge.
// Laid out and placed per frame by ui/popover.ts (it moves with the camera); this renders the buttons. Mounted
// afresh on every open (popKey), so each open gets its own arc and entrance.
import { useLayoutEffect } from 'react';
import { HEALTH_UP, SONIC_COST } from '../config/tuning';
import { emit } from '../core/events';
import { S } from '../core/state';
import type { TowerBranch, Upgradable } from '../core/types';
import * as act from '../sim/log';
import { canSonic } from '../sim/sonic';
import { TOWERS } from '../towers';
import { BRANCH_TEXT, DEPOT_BRANCHES, GATE_BRANCHES, TOWER_BRANCHES } from '../towers/branches';
import { refund } from '../towers/placement';
import { canHeal, canRepair, gateTorn, healCost, repairCost, upgradeCost, wallTorn } from '../towers/upgrades';
import { Count } from '../ui/Count';
import { useGameTick } from '../ui/hooks';
import { BRANCH_ICONS } from '../ui/icons';
import { Svg } from '../ui/Glyphs';
import { closePopover, healPicked, popKey, popoverOpened, removePicked, sonicPicked } from '../ui/popover';
import { view } from '../ui/view';

const HEART = `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M9 15.5S2 11.3 2 6.4A3.4 3.4 0 0 1 9 4.6a3.4 3.4 0 0 1 7 1.8c0 4.9-7 9.1-7 9.1z" fill="currentColor"/></svg>`;
const SONIC = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="9" r="1.6" fill="currentColor" stroke="none"/><path d="M5.6 5.6a4.8 4.8 0 0 0 0 6.8M12.4 5.6a4.8 4.8 0 0 1 0 6.8M3.1 3.1a8.3 8.3 0 0 0 0 11.8M14.9 3.1a8.3 8.3 0 0 1 0 11.8"/></svg>`;
const SELL = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="#3a3a40" stroke-width="2" stroke-linecap="round"><path d="M3 3l8 8M11 3l-8 8"/></svg>`;

interface Price {
  n: number;
  prefix?: string;
  cls: string;
}

/** A button's parts: icon, price badge (a changing price rolls to its new value), label. */
function Parts({ icon, price, name }: { icon: string; price: Price | null; name: string }) {
  return (
    <>
      <Svg html={icon} />
      {price && (
        <em className={'price' + (price.cls ? ' ' + price.cls : '')}>
          <Count value={price.n} prefix={price.prefix} />
        </em>
      )}
      <span className="tag">{name}</span>
    </>
  );
}

const priceOf = (cost: number): Price => ({ n: cost, cls: S.coins < cost ? 'poor' : '' }); // grey when you can't afford it

export function Popover() {
  useGameTick();
  return view.pick ? <Menu key={popKey} t={view.pick} /> : null;
}

function Menu({ t }: { t: Upgradable }) {
  useLayoutEffect(popoverOpened, []);
  const branches = t.kind === 'depot' ? DEPOT_BRANCHES : t.type === 'gate' ? GATE_BRANCHES : TOWER_BRANCHES;
  return (
    <div id="pop">
      <span id="brs">
        {branches.map((b) => {
          const n = (t.upgrades as Record<string, number>)[b];
          const next = (t.kind === 'tower' && TOWERS[t.type].upgradeText?.[b as TowerBranch]) || BRANCH_TEXT[b].next;
          // a torn-down wall is bought again at its level: the button says Rebuild
          const rebuild = t.kind === 'depot' && b === 'walls' && wallTorn();
          const label = rebuild ? 'rebuild the wall' : Array.isArray(next) ? next[n ? 1 : 0] : next;
          const cost = upgradeCost(t, b);
          const f = (1 - 0.7 ** n) * 100; // the border fills clockwise with this branch's level, never quite full (no ceiling)
          return (
            <button
              key={b}
              className="pb br"
              style={{ border: '2.5px solid transparent', background: `linear-gradient(var(--card),var(--card)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box` }}
              aria-label={`${rebuild ? 'Walls' : 'Upgrade ' + BRANCH_ICONS[b][0]}: ${label}, ${cost} coin${cost === 1 ? '' : 's'}`}
              disabled={S.coins < cost || !!t.job}
              onClick={() => {
                if (act.upgrade(t, b)) closePopover();
                emit('changed');
              }}
            >
              <Parts icon={BRANCH_ICONS[b][1]} price={priceOf(cost)} name={rebuild ? 'Rebuild' : BRANCH_TEXT[b].name} />
            </button>
          );
        })}
      </span>
      <Heal t={t} />
      {t.kind === 'depot' && (
        // the house's sonic bomb: one shockwave that wipes every enemy on the map
        <button id="sonicBtn" className="pb" disabled={!canSonic()} aria-label={`Sonic bomb: wipe every enemy on the map for ${SONIC_COST} coins`} onClick={sonicPicked}>
          <Parts icon={SONIC} price={priceOf(SONIC_COST)} name="Sonic bomb" />
        </button>
      )}
      {t.kind !== 'depot' && (
        // the coins you get back, bottom left so it doesn't read as a price
        <button id="pickBtn" className="pb" aria-label={`Sell tower for ${refund(t)} coins`} onClick={removePicked}>
          <Parts icon={SELL} price={{ n: refund(t), prefix: '+', cls: 'refund' }} name="Sell" />
        </button>
      )}
    </div>
  );
}

/**
 * The house buys +HEALTH_UP health (no ceiling); a tower is healed back to full. A tower at full health shows no
 * price and nothing to buy (the button stays, greyed, so it's easy to find).
 */
function Heal({ t }: { t: Upgradable }) {
  if (t.kind === 'depot')
    return (
      <button id="healBtn" className="pb" disabled={!canHeal()} aria-label={`${HEALTH_UP} more health for ${healCost()} coins`} onClick={healPicked}>
        <Parts icon={HEART} price={priceOf(healCost())} name={`+${HEALTH_UP} health`} />
      </button>
    );
  const full = t.hp >= t.maxHp;
  const cost = repairCost(t);
  const rebuilding = !!t.job?.rebuild;
  // a torn-down gate is built up again (like the house wall): the button says Rebuild
  const label = rebuilding || gateTorn(t) ? 'Rebuild' : t.hp <= 0 ? 'Repair' : 'Heal';
  return (
    <button
      id="healBtn"
      className="pb"
      disabled={!canRepair(t)}
      aria-label={rebuilding ? 'Rebuilding' : full ? 'Heal (full health)' : `${label} to full health for ${cost} coin${cost === 1 ? '' : 's'}`}
      onClick={healPicked}
    >
      <Parts icon={HEART} price={full || rebuilding ? null : priceOf(cost)} name={label} />
    </button>
  );
}
