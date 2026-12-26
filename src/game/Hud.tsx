// The HUD: coins and the time button centred at the top, leave top left, the cog top right, and their drop menus
// (a column of round buttons under the button; one open at a time, a tap anywhere else closes it).
import { ChevronLeft, ChessRook, Map as MapIcon, Maximize, Settings, Volume2, VolumeX, Vibrate, VibrateOff } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { ui } from '../app/bridge';
import { isMuted } from '../audio';
import { emit } from '../core/events';
import { S } from '../core/state';
import { overview, toggleEdit } from '../input/modes';
import { view } from '../ui/view';
import { online } from '../online/client';
import { StandingsList } from '../ui/Standings';
import { nextWave } from '../sim/log';
import { sendPremium } from '../sim/waves';
import { boardNow, place } from '../online/live';
import { Count } from '../ui/Count';
import { useGameTick } from '../ui/hooks';
import { closeMenus, hapticsOn, menus, toggleHaptics, toggleMenu } from '../ui/hud';
import { isApp } from '../platform/env';
import * as motion from '../ui/motion';
import { toggleMute } from '../ui/settingsMenu';
import { setMode, TIME_ICONS, TIME_LABELS, timeMode, type TimeMode } from '../ui/timeMenu';

/** The wave the time button shows: during a break, the one the ring is counting down to. */
const shownWave = (): number => (S.waveState === 'break' && S.phase === 'play' ? S.wave + 1 : S.wave);

export function Hud() {
  useGameTick();
  const timeBtn = useRef<HTMLButtonElement>(null);
  const cogBtn = useRef<HTMLButtonElement>(null);
  const bonus = sendPremium();
  const wave = shownWave();
  return (
    <>
      <div id="hud">
        <div className="btns">
          <div id="coinBtn" className="ib" role="status" aria-label={`${S.coins} coins`}>
            {/* a ring round the coin fills toward the next coin the waves' damage will pay (ui/timeMenu tickCoin) */}
            <svg className="ring" viewBox="0 0 44 44" aria-hidden="true">
              <circle className="track" cx="22" cy="22" r="20" />
              <circle id="coinFill" cx="22" cy="22" r="20" pathLength={100} />
            </svg>
            <Count id="coinN" value={S.coins} />
            <span className="hudTag" aria-hidden="true">
              coins
            </span>
          </div>
          <button
            id="timeBtn"
            ref={timeBtn}
            className={'ib' + (S.paused ? ' on' : '')}
            aria-haspopup="true"
            aria-expanded={menus.open === 'time'}
            aria-label={`Wave ${wave}, ${TIME_LABELS[timeMode()].toLowerCase()}${bonus ? ` (send the next wave now for +${bonus} coins if you hold)` : ''}`}
            onClick={() => toggleMenu('time')}
          >
            {/* the same ring as the coin's: it fills round the edge toward the next wave (ui/timeMenu tickClock) */}
            <svg className="ring" viewBox="0 0 44 44" aria-hidden="true">
              <circle className="track" cx="22" cy="22" r="20" />
              <circle id="clockFill" cx="22" cy="22" r="20" pathLength={100} />
            </svg>
            <Count id="timeIcon" value={wave} />
            <span className="hudTag" aria-hidden="true">
              wave
            </span>
          </button>
          {/* the house's health: a quiet dial, its ring draining as the house is hit (not the wall) */}
          <div id="hpBtn" className="ib" role="status" aria-label={`House health ${Math.ceil(S.lives)} of ${S.maxLives}`}>
            <svg className="ring" viewBox="0 0 44 44" aria-hidden="true">
              <circle className="track" cx="22" cy="22" r="20" />
              <circle id="hpFill" cx="22" cy="22" r="20" pathLength={100} strokeDasharray={`${Math.max(0, (100 * S.lives) / S.maxLives)} 100`} />
            </svg>
            <Count id="hpN" value={Math.max(0, Math.ceil(S.lives))} />
            <span className="hudTag" aria-hidden="true">
              health
            </span>
          </div>
        </div>
        <button
          id="leaveBtn"
          className="ib"
          aria-label="Leave game"
          onClick={() => {
            ui.leave = true; // ask first (game/Stage shows the pause dialog)
            emit('changed');
          }}
        >
          <ChevronLeft />
        </button>
        <button id="cogBtn" ref={cogBtn} className="ib" aria-label="Settings" aria-haspopup="true" aria-expanded={menus.open === 'cog'} onClick={() => toggleMenu('cog')}>
          <Settings size={18} />
        </button>
      </div>
      {S.phase === 'play' && <PlaceButton />}
      {S.phase === 'play' && (
        // a two-way switch, map ⇄ build: the knob slides to the mode you're in; a tap flips it
        <button
          id="editBtn"
          className={view.edit ? 'on' : ''}
          role="switch"
          aria-checked={view.edit}
          aria-label="Edit mode: build towers"
          onClick={toggleEdit}
        >
          <span className="knob" aria-hidden="true" />
          <MapIcon size={18} className="map" aria-hidden="true" />
          <ChessRook size={18} className="build" aria-hidden="true" />
        </button>
      )}
      {menus.open === 'time' && <TimeMenu anchor={timeBtn} bonus={bonus} />}
      {menus.open === 'cog' && <CogMenu anchor={cogBtn} />}
    </>
  );
}

/** In a challenge: this run's place on the live board and the gap that matters; a tap opens the board. */
function PlaceButton() {
  const p = place();
  const box = useRef<HTMLDivElement>(null);
  const open = menus.open === 'place';
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent): void => void (box.current?.contains(e.target as Node) || closeMenus());
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [open]);
  if (!p) return null;
  return (
    <div id="place" ref={box}>
      <button aria-haspopup="true" aria-expanded={open} aria-label={`${p.text}${p.gap ? `, ${p.gap}` : ''}`} onClick={() => toggleMenu('place')}>
        <b>{p.text}</b>
        {p.gap && <span>{p.gap}</span>}
      </button>
      {open && <StandingsList rows={boardNow()} me={online.user?.id ?? 'me'} max={8} />}
    </div>
  );
}

/** A drop menu under its button; the buttons come out one after another. */
function DropMenu({ id, anchor, children }: { id: string; anchor: RefObject<HTMLButtonElement | null>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const r = anchor.current!.getBoundingClientRect();
    const m = ref.current!;
    m.style.left = `${r.left}px`;
    m.style.top = `${r.bottom + 8}px`;
    motion.menuIn(Array.from(m.querySelectorAll('button')), 0);
  }, [anchor]);
  useEffect(() => {
    const close = (e: PointerEvent): void => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) closeMenus();
    };
    addEventListener('pointerdown', close);
    return () => removeEventListener('pointerdown', close);
  }, [anchor]);
  return (
    <div id={id} className="dropMenu" role="menu" ref={ref}>
      {children}
    </div>
  );
}

function TimeMenu({ anchor, bonus }: { anchor: RefObject<HTMLButtonElement | null>; bonus: number }) {
  const items: (TimeMode | 'next')[] = ['pause', 'play', 'fast', 'next'];
  const aria: Record<TimeMode | 'next', string> = { pause: 'Pause', play: 'Play', fast: 'Fast forward', next: 'Send next wave' };
  return (
    <DropMenu id="timeMenu" anchor={anchor}>
      {items.map((t) => (
        <button
          key={t}
          className={'ib' + (t === timeMode() ? ' on' : '')}
          role="menuitem"
          aria-label={aria[t]}
          disabled={S.phase !== 'play'}
          onClick={() => {
            if (t === 'next') nextWave();
            else setMode(t);
            closeMenus();
          }}
        >
          {(() => {
            const Icon = TIME_ICONS[t];
            return <Icon size={16} fill="currentColor" />;
          })()}
          {t === 'next' && bonus > 0 && (
            <em className="price">
              <Count value={bonus} prefix="+" />
            </em>
          )}
          <span className="tag">{TIME_LABELS[t]}</span>
        </button>
      ))}
    </DropMenu>
  );
}

function CogMenu({ anchor }: { anchor: RefObject<HTMLButtonElement | null> }) {
  const muted = isMuted();
  const still = !hapticsOn();
  return (
    <DropMenu id="cogMenu" anchor={anchor}>
      {/* stays open: you see it flip */}
      <button className={'ib' + (muted ? ' on' : '')} role="menuitem" aria-label={muted ? 'Sound off (tap to turn on)' : 'Sound on (tap to mute)'} onClick={toggleMute}>
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        <span className="tag">{muted ? 'Sound off' : 'Sound on'}</span>
      </button>
      {isApp && (
        <button className={'ib' + (still ? ' on' : '')} role="menuitem" aria-label={still ? 'Vibration off (tap to turn on)' : 'Vibration on (tap to turn off)'} onClick={toggleHaptics}>
          {still ? <VibrateOff size={18} /> : <Vibrate size={18} />}
          <span className="tag">{still ? 'Vibration off' : 'Vibration on'}</span>
        </button>
      )}
      <button
        className="ib"
        role="menuitem"
        aria-label="Fit map"
        onClick={() => {
          overview(true);
          closeMenus();
        }}
      >
        <Maximize size={18} />
        <span className="tag">Fit map</span>
      </button>
    </DropMenu>
  );
}
