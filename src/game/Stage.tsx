// The game in the browser, loaded after the page has hydrated: starts the game on the canvas the server rendered,
// and draws everything over it that isn't a route's screen: HUD, tray, the tower menu, banners, the dev floater,
// and the game's own dialogs (pause, game over).
import { useNavigate, useLocation } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { bridge, ui } from '../app/bridge';
import { newGame, start } from '../app/game';
import { emit } from '../core/events';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { autoSignIn } from '../ui/devMenu';
import { useGameTick } from '../ui/hooks';
import { Screen } from '../ui/Screen';
import { view } from '../ui/view';
import { DevMenu } from './DevMenu';
import { Hud } from './Hud';
import { Popover } from './Popover';
import { Tray } from './Tray';
import { Onboarding } from './Onboarding';
import { maybeStartTutorial, tutorialActive } from '../ui/onboarding';

// one key per run: the tray starts fresh with every new map
const runs = new WeakMap<object, number>();
let nextRun = 0;
const runKey = (): number => {
  if (!runs.has(S)) runs.set(S, ++nextRun);
  return runs.get(S)!;
};

export default function Stage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    start({ play: () => void navigate({ to: '/play' }) }); // once (start ignores a second call)
    setReady(true); // the HUD reads the game's state: drawn once there is one
  }, [navigate]);
  useEffect(() => void autoSignIn(), []);
  useGameTick();
  const path = useLocation({ select: (l) => l.pathname });
  // the first time the game itself shows, the tutorial (once per device)
  useEffect(() => {
    if (ready && path === '/play' && S.phase === 'play') maybeStartTutorial();
  }, [ready, path]);
  if (!ready) return null;
  return (
    <>
      <Hud />
      <Popover />
      <div id="banner">
        <b id="bannerT" />
        <span className="lbl" id="bannerS" />
      </div>
      <Hint />
      <DevMenu />
      <Tray key={runKey()} />
      {path === '/play' && <Onboarding />}
      {path === '/play' && ui.leave && <Leave />}
      {path === '/play' && S.phase === 'over' && <Over />}
    </>
  );
}

/** The line over the tray: what to do now, or a moment's nudge ("drag it onto the map"). */
function Hint() {
  const last = useRef('');
  // the tutorial says it itself
  const text = tutorialActive() ? '' : view.flash ?? (S.paused ? 'paused · build freely' : !S.towers.length && S.phase === 'play' ? 'drag a tower onto the map' : '');
  if (text) last.current = text; // kept while it fades out
  return (
    <div id="hint" className="lbl" style={{ opacity: text ? 1 : 0 }}>
      {last.current}
    </div>
  );
}

/** Leaving a run: ask first; then a fresh map waits behind the menu. */
function Leave() {
  const navigate = useNavigate();
  const close = (): void => {
    ui.leave = false;
    emit('changed');
  };
  return (
    <Screen id="leave" modal>
      <span className="lbl">game paused</span>
      <button className="pill" id="leaveNo" onClick={close}>
        Resume
      </button>
      <button
        className="pill ghost"
        id="leaveYes"
        onClick={() => {
          close();
          newGame();
          void navigate({ to: '/' });
        }}
      >
        End game
      </button>
      <p className="msg">Ending the game loses this run.</p>
    </Screen>
  );
}

function Over() {
  return (
    <Screen id="over" back modal>
      <span className="lbl">road held</span>
      <div id="big">{roadLength()}</div>
      <span className="lbl" id="overBest">{`your best ${record.best}`}</span>
      <button className="pill" id="again" onClick={() => bridge.newGame?.()}>
        Again
      </button>
    </Screen>
  );
}
