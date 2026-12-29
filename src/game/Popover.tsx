// The ring menus: icon buttons on an arc round what was picked, each with its label and price badge. A tower or the
// house gets its upgrades; an empty build spot gets every tower that can stand there.
// Laid out and placed per frame by ui/popover.ts (it moves with the camera); this renders the buttons. Mounted
// afresh on every open (popKey), so each open gets its own arc and entrance.
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { emit } from "../core/events";
import { rule, towerNum } from "../core/numbers";
import { S } from "../core/state";
import type { TowerBranch, TowerType, Upgradable } from "../core/types";
import * as act from "../sim/log";
import { canSonic, sonicCost } from "../sim/sonic";
import { canLaunch, canRebuildHeli } from "../sim/heli";
import { TOWER_ORDER, TOWERS } from "../towers";
import {
  BRANCH_TEXT,
  DEPOT_BRANCHES,
  GATE_BRANCHES,
  TOWER_BRANCHES,
} from "../towers/branches";
import { canAfford, refund } from "../towers/placement";
import { canUnlock, unlocked } from "../towers/unlocks";
import {
  canHeal,
  canRepair,
  gateTorn,
  healCost,
  repairCost,
  upgradeCost,
  wallTorn,
} from "../towers/upgrades";
import { Count } from "../ui/Count";
import { useGameTick } from "../ui/hooks";
import { CircleDot, Heart, Lock, Radio, X } from "lucide-react";
import { BRANCH_ICONS } from "../ui/icons";
import { tutorial, tutorialActive } from "../ui/onboarding";
import { towerIcon } from "../ui/tray";
import {
  buildPicked,
  closePopover,
  healPicked,
  heliPicked,
  popKey,
  popoverOpened,
  removePicked,
  sonicPicked,
  unlockPicked,
} from "../ui/popover";
import { view, type Spot } from "../ui/view";

const HEART = <Heart size={18} fill="currentColor" />;

const branchIcon = (b: keyof typeof BRANCH_ICONS): ReactNode => {
  const [, Icon, filled] = BRANCH_ICONS[b];
  return <Icon size={18} fill={filled ? "currentColor" : "none"} />;
};

interface Price {
  n: number;
  prefix?: string;
  cls: string;
}

/** A button's parts: icon, price badge (a changing price rolls to its new value), label. */
function Parts({
  icon,
  price,
  name,
}: {
  icon: ReactNode;
  price: Price | null;
  name: string;
}) {
  return (
    <>
      {icon}
      {price && (
        <em className={"price" + (price.cls ? " " + price.cls : "")}>
          <Count value={price.n} prefix={price.prefix} />
        </em>
      )}
      <span className="tag">{name}</span>
    </>
  );
}

const priceOf = (cost: number): Price => ({
  n: cost,
  cls: S.coins < cost ? "poor" : "",
}); // grey when you can't afford it

export function Popover() {
  useGameTick();
  if (view.pick) return <Menu key={popKey} t={view.pick} />;
  if (view.spot) return <BuildMenu key={popKey} spot={view.spot} />;
  return null;
}

/** The build menu on an empty spot: every tower that can stand there (only a gate on a tunnel), with its
 * price. One not bought yet this run shows a lock and its unlock price. */
function BuildMenu({ spot }: { spot: Spot }) {
  useLayoutEffect(() => popoverOpened(true), []); // at once: no waiting for the camera
  const types = TOWER_ORDER.filter((type) => (type === "gate") === spot.gate);
  return (
    <div id="pop">
      {types.map((type) => (
        <Build key={type} type={type} />
      ))}
    </div>
  );
}

function Build({ type }: { type: TowerType }) {
  const def = TOWERS[type];
  const icon = useRef<HTMLSpanElement>(null);
  // the tower as it looks on the map, drawn by the map's own code (before the menu lays out and flies in)
  // (again once unlocked: the lock's button gives way to one with a fresh icon slot)
  const open = unlocked(type);
  useLayoutEffect(() => icon.current!.replaceChildren(towerIcon(type)), [type, open]);
  // the tutorial offers only the Dot, and only while it asks for one
  const held = tutorialActive() && (type !== "gun" || tutorial.step !== "place");
  if (!open) {
    const cost = towerNum(type, "unlock");
    return (
      <button
        className="pb bt locked"
        data-t={type}
        disabled={!canUnlock(type) || held}
        aria-label={`Unlock ${def.name}: ${def.desc}, ${cost} coins`}
        title={def.desc}
        onClick={() => unlockPicked(type)}
      >
        <Parts
          icon={
            <>
              <span ref={icon} style={{ display: "contents" }} />
              <Lock className="lock" size={18} />
            </>
          }
          price={priceOf(cost)}
          name={def.name}
        />
      </button>
    );
  }
  return (
    <button
      className="pb bt"
      data-t={type}
      disabled={!canAfford(type) || held}
      aria-label={`Build ${def.name}: ${def.desc} ${towerNum(type, "cost")} coin${towerNum(type, "cost") === 1 ? "" : "s"}`}
      title={def.desc}
      onClick={() => buildPicked(type)}
    >
      <Parts
        icon={<span ref={icon} style={{ display: "contents" }} />}
        price={priceOf(towerNum(type, "cost"))}
        name={def.name}
      />
    </button>
  );
}

function Menu({ t }: { t: Upgradable }) {
  useLayoutEffect(popoverOpened, []);
  const branches =
    t.kind === "depot"
      ? DEPOT_BRANCHES
      : t.type === "gate"
        ? GATE_BRANCHES
        : TOWER_BRANCHES;
  return (
    <div id="pop">
      <span id="brs">
        {branches.map((b) => {
          const n = (t.upgrades as Record<string, number>)[b];
          const next =
            (t.kind === "tower" &&
              TOWERS[t.type].upgradeText?.[b as TowerBranch]) ||
            BRANCH_TEXT[b].next;
          // a torn-down wall is bought again at its level: the button says Rebuild
          const rebuild = t.kind === "depot" && b === "walls" && wallTorn();
          const label = rebuild
            ? "rebuild the wall"
            : Array.isArray(next)
              ? next[n ? 1 : 0]
              : next;
          const cost = upgradeCost(t, b);
          const f = (1 - 0.7 ** n) * 100; // the border fills clockwise with this branch's level, never quite full (no ceiling)
          return (
            <button
              key={b}
              className="pb br"
              style={{
                border: "2.5px solid transparent",
                background: `linear-gradient(var(--card),var(--card)) padding-box,conic-gradient(var(--ink) 0 ${f}%,var(--edge) ${f}% 100%) border-box`,
              }}
              aria-label={`${rebuild ? "Walls" : "Upgrade " + BRANCH_ICONS[b][0]}: ${label}, ${cost} coin${cost === 1 ? "" : "s"}`}
              disabled={S.coins < cost || !!t.job}
              onClick={() => {
                if (act.upgrade(t, b)) closePopover();
                emit("changed");
              }}
            >
              <Parts
                icon={branchIcon(b)}
                price={priceOf(cost)}
                name={rebuild ? "Rebuild" : BRANCH_TEXT[b].name}
              />
            </button>
          );
        })}
      </span>
      <Heal t={t} />
      {t.kind === "depot" && (
        // the house's sonic bomb: one shockwave that wipes every enemy on the map
        <button
          id="sonicBtn"
          className="pb"
          disabled={!canSonic()}
          aria-label={`Sonic bomb: wipe every enemy on the map for ${sonicCost()} coins`}
          onClick={sonicPicked}
        >
          <Parts
            icon={<Radio size={18} />}
            price={priceOf(sonicCost())}
            name="Sonic bomb"
          />
        </button>
      )}
      {t.kind === "depot" && S.heli && <Launch />}
      {t.kind !== "depot" && (
        // the coins you get back, bottom left so it doesn't read as a price
        <button
          id="pickBtn"
          className="pb"
          aria-label={`Sell tower for ${refund(t)} coins`}
          onClick={removePicked}
        >
          <Parts
            icon={<X size={16} color="#3a3a40" />}
            price={{ n: refund(t), prefix: "+", cls: "refund" }}
            name="Sell"
          />
        </button>
      )}
    </div>
  );
}

/**
 * The house buys more health (no ceiling); a tower is healed back to full. A tower at full health shows no
 * price and nothing to buy (the button stays, greyed, so it's easy to find).
 */
function Heal({ t }: { t: Upgradable }) {
  if (t.kind === "depot")
    return (
      <button
        id="healBtn"
        className="pb"
        disabled={!canHeal()}
        aria-label={`${rule("healthUp")} more health for ${healCost()} coins`}
        onClick={healPicked}
      >
        <Parts
          icon={HEART}
          price={priceOf(healCost())}
          name={`+${rule("healthUp")} health`}
        />
      </button>
    );
  const full = t.hp >= t.maxHp;
  const cost = repairCost(t);
  const rebuilding = !!t.job?.rebuild;
  // a torn-down gate is built up again (like the house wall): the button says Rebuild
  const label =
    rebuilding || gateTorn(t) ? "Rebuild" : t.hp <= 0 ? "Repair" : "Heal";
  return (
    <button
      id="healBtn"
      className="pb"
      disabled={!canRepair(t)}
      aria-label={
        rebuilding
          ? "Rebuilding"
          : full
            ? "Heal (full health)"
            : `${label} to full health for ${cost} coin${cost === 1 ? "" : "s"}`
      }
      onClick={healPicked}
    >
      <Parts
        icon={HEART}
        price={full || rebuilding ? null : priceOf(cost)}
        name={label}
      />
    </button>
  );
}

/** The helicopter on the house's pad: Launch when it is ready, Rebuild (for coins) once shot down. */
function Launch() {
  const h = S.heli!;
  const down = h.state === "down";
  const name = down
    ? "Rebuild"
    : h.state !== "home"
      ? "In the air"
      : h.rearm > 0
        ? "Rearming"
        : "Launch";
  return (
    <button
      id="heliBtn"
      className="pb"
      disabled={down ? !canRebuildHeli() : !canLaunch()}
      aria-label={
        down
          ? `Build a new helicopter for ${rule("heliRebuild")} coins`
          : h.state === "home"
            ? `Helicopter: ${name}, ${rule("heliLaunch")} coins a flight`
            : `Helicopter: ${name}`
      }
      onClick={heliPicked}
    >
      <Parts
        icon={<CircleDot size={18} />}
        price={
          down
            ? priceOf(rule("heliRebuild"))
            : h.state === "home"
              ? priceOf(rule("heliLaunch"))
              : null
        }
        name={name}
      />
    </button>
  );
}
