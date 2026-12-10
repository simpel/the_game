// The first-run tutorial's bubbles (ui/onboarding.ts): one short line, pointing at what to do next. They follow
// what they point at every frame (the camera glides, the HUD moves on resize).
import { useEffect, useRef } from 'react';
import { S } from '../core/state';
import { toScreen } from '../render/camera';
import { useGameTick } from '../ui/hooks';
import { endTutorial, nextTutorialStep, tutorial, type Step } from '../ui/onboarding';

type Where =
  | { kind: 'below'; el: string } // under a HUD button, arrow up
  | { kind: 'above'; el: string } // over a tray slot, arrow down
  | { kind: 'world'; at: () => { x: number; y: number } | null } // over a point on the map, arrow down
  | { kind: 'top' }; // under the HUD, no arrow (a menu is open below it)

interface Card {
  title: string;
  sub: string;
  where: Where;
  /** Nothing to do but read: a Next button. */
  next?: string;
}

const lastTower = () => {
  const t = S.towers[S.towers.length - 1];
  return t ? { x: t.x, y: t.y - 0.6 } : null;
};
const house = () => ({ x: 0, y: -1.4 });

const CARDS: Record<Exclude<Step, 'done'>, Card> = {
  coins: {
    title: 'These are your coins',
    sub: 'Towers and upgrades cost coins. You earn more as each wave goes down.',
    where: { kind: 'below', el: 'coinBtn' },
    next: 'Next',
  },
  place: { title: 'Drag the Dot onto the map', sub: 'Put it close to the road: it shoots what walks past.', where: { kind: 'above', el: '.slot[data-t="gun"]' } },
  tower: { title: 'Tap your Dot', sub: 'Its menu is where you upgrade it.', where: { kind: 'world', at: lastTower } },
  upgrade: { title: 'Pick an upgrade', sub: 'Reach, power or velocity: tap one of the buttons round it.', where: { kind: 'top' } },
  watchTower: { title: 'Watch it build', sub: 'An upgrade takes a moment. The tower is stronger once it’s done.', where: { kind: 'world', at: lastTower } },
  house: { title: 'Now tap your house', sub: 'It upgrades too. Keep it standing: if it falls, the run ends.', where: { kind: 'world', at: house } },
  houseUpgrade: { title: 'Upgrade the house', sub: 'Walls, its own gun, a slow zone, or more health.', where: { kind: 'top' } },
  watchHouse: { title: 'There it goes', sub: 'Your house is stronger once it’s built.', where: { kind: 'world', at: house } },
  waves: {
    title: 'Enemies come in waves',
    sub: 'They walk the road to your house. This clock shows the wave; tap it to pause, speed up or send the next one early for extra coins.',
    where: { kind: 'below', el: 'timeBtn' },
    next: 'Got it',
  },
};

function place(el: HTMLElement, where: Where): void {
  let x = innerWidth / 2;
  let y = 0;
  if (where.kind === 'top') y = 76;
  else if (where.kind === 'world') {
    const at = where.at();
    if (!at) return;
    const p = toScreen(at.x, at.y);
    x = p.x;
    y = p.y;
  } else {
    const target = where.el.startsWith('.') ? document.querySelector<HTMLElement>(where.el) : document.getElementById(where.el);
    if (!target) return;
    const r = target.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = where.kind === 'below' ? r.bottom : r.top;
  }
  // the bubble stays on screen; its arrow keeps pointing at the target
  const half = el.offsetWidth / 2;
  const left = Math.min(Math.max(x, half + 12), innerWidth - half - 12);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(y)}px`;
  el.style.setProperty('--arrow', `${Math.round(x - left)}px`);
}

export function Onboarding() {
  useGameTick();
  const ref = useRef<HTMLDivElement>(null);
  const step = tutorial.step;
  const card = step && step !== 'done' ? CARDS[step] : null;
  useEffect(() => {
    if (!card) return;
    let raf = 0;
    const loop = (): void => {
      if (ref.current) place(ref.current, card.where);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [card]);
  if (!step) return null;
  if (step === 'done')
    return (
      <div className="coach done" role="dialog" aria-label="Ready">
        <b>You’re ready</b>
        <span>Hold the road as long as you can: your score is how long it grows. A fresh map is waiting.</span>
        <button className="pill" onClick={endTutorial}>
          Start
        </button>
      </div>
    );
  return (
    <div ref={ref} className={`coach ${card!.where.kind}`} role="status" key={step}>
      <b>{card!.title}</b>
      <span>{card!.sub}</span>
      <div className="coachRow">
        <button className="skip" onClick={endTutorial}>
          Skip tutorial
        </button>
        {card!.next && (
          <button className="coachNext" onClick={nextTutorialStep}>
            {card!.next}
          </button>
        )}
      </div>
    </div>
  );
}
