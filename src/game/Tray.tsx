// The tray of towers at the bottom: every type with its price. Drag one onto the map to buy it there. The gate's
// slot shows only once a digger has dug a cell a gate can stand on, sliding in from the right (and out again with
// the last tunnel).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { S } from '../core/state';
import type { TowerType } from '../core/types';
import { startTrayDrag } from '../input/drag';
import { TOWER_ORDER, TOWERS } from '../towers';
import { gateAvailable } from '../towers/gate';
import { canAfford } from '../towers/placement';
import { tutorial, tutorialActive } from '../ui/onboarding';
import { useGameTick } from '../ui/hooks';
import * as motion from '../ui/motion';
import { towerIcon } from '../ui/tray';

export function Tray() {
  useGameTick();
  return (
    <div id="bar">
      <div id="tray" style={{ display: 'flex', gap: 12 }}>
        {TOWER_ORDER.map((type) => (type === 'gate' ? <GateSlot key={type} /> : <Slot key={type} type={type} />))}
      </div>
    </div>
  );
}

function GateSlot() {
  const want = gateAvailable();
  const [shown, setShown] = useState(want);
  const ref = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) return void (first.current = false);
    if (want) {
      setShown(true);
      motion.slideIn(ref.current!);
    } else motion.slideOut(ref.current!, () => setShown(gateAvailable()));
  }, [want]);
  return <Slot type="gate" slotRef={ref} hidden={!shown && !want} />;
}

/** A tower's numbers as a player reads them. */
/** The tray's tooltip: the tower's name, what it does in plain words, and its price. */
function Specs({ type }: { type: TowerType }) {
  const def = TOWERS[type];
  return (
    <div className="ttip" role="tooltip" id={`spec-${type}`}>
      <b>{def.name}</b>
      <div className="d">{def.desc}</div>
      <div className="c">{def.cost} coins</div>
    </div>
  );
}

function Slot({ type, slotRef, hidden }: { type: TowerType; slotRef?: React.Ref<HTMLDivElement>; hidden?: boolean }) {
  const def = TOWERS[type];
  // the specs on hover (mouse) or keyboard focus; touch drags straight away, so it gets none
  const [tip, setTip] = useState(false);
  // the tutorial offers only the Dot, and only while it asks for one
  const locked = tutorialActive() && (type !== 'gun' || tutorial.step !== 'place');
  const ok = S.phase === 'play' && canAfford(type) && !locked;
  const icon = useRef<HTMLSpanElement>(null);
  // the tower as it looks on the map, drawn by the map's own code
  useEffect(() => icon.current!.replaceChildren(towerIcon(type)), [type]);
  return (
    <div className="slot" data-t={type} ref={slotRef} hidden={hidden}>
      <button
        className={'tb' + (ok ? '' : ' poor')}
        data-t={type}
        aria-label={`${def.name}, ${def.cost} coins${ok ? '' : ' (not enough coins)'}`}
        aria-describedby={tip ? `spec-${type}` : undefined}
        onPointerEnter={(e) => e.pointerType === 'mouse' && !tutorialActive() && setTip(true)}
        onPointerLeave={() => setTip(false)}
        onFocus={() => !tutorialActive() && setTip(true)}
        onBlur={() => setTip(false)}
        onPointerDown={(e) => {
          setTip(false);
          if (locked) return void e.preventDefault();
          startTrayDrag(e.nativeEvent, type, e.currentTarget);
        }}
      >
        <span ref={icon} style={{ display: 'contents' }} />
        <em>{def.cost}</em>
      </button>
      {tip && !tutorialActive() && <Specs type={type} />}
    </div>
  );
}
