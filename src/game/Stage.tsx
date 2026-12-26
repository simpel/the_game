// The game in the browser, loaded after the page has hydrated: starts the game on the canvas the server rendered,
// and draws everything over it that isn't a route's screen: HUD, the tower and build menus, the dev floater,
// and the game's own dialogs (pause, game over).
import { useNavigate, useLocation } from '@tanstack/react-router';
import { Share2, Swords } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ui } from '../app/bridge';
import { again, mode, newGame, start } from '../app/game';
import { emit } from '../core/events';
import { roadLength, S } from '../core/state';
import { record } from '../core/storage';
import { autoSignIn } from '../ui/devMenu';
import { useBack } from '../ui/back';
import { useGameTick } from '../ui/hooks';
import { Screen } from '../ui/Screen';
import { view } from '../ui/view';
import { DevMenu } from './DevMenu';
import { Hud } from './Hud';
import { Popover } from './Popover';
import { Onboarding } from './Onboarding';
import { ShareRun } from './ShareRun';
import { track } from '../online/analytics';
import { online } from '../online/client';
import { boardNow, live, place, playable } from '../online/live';
import { StandingsList } from '../ui/Standings';
import { maybeStartTutorial, tutorialActive } from '../ui/onboarding';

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
      <Hint />
      <DevMenu />
      {path === '/play' && <Onboarding />}
      {path === '/play' && ui.leave && <Leave />}
      {path === '/play' && S.phase === 'over' && <Over />}
    </>
  );
}

/** The line at the bottom: what to do now, or a moment's nudge. */
function Hint() {
  const last = useRef('');
  // the tutorial says it itself
  const text = tutorialActive() ? '' : view.flash ?? (S.paused ? 'paused · build freely' : !S.towers.length && S.phase === 'play' ? (view.edit ? 'tap a dot to build' : 'tap the map to build') : '');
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
  useBack(true, close);
  return (
    <Screen id="leave" modal sheet>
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
  const [sharing, setSharing] = useState<null | 'run' | 'duel'>(null);
  if (sharing) return <ShareRun duel={sharing === 'duel'} onClose={() => setSharing(null)} />;
  const p = place();
  const open = live.challenge && playable(live.challenge);
  return (
    <Screen id="over" back modal>
      <span className="lbl">road held</span>
      <div id="big">{roadLength()}</div>
      <span className="lbl" id="overBest">{p ? `${p.text}${p.gap ? ` · ${p.gap}` : ''}` : `your best ${record.best}`}</span>
      {p && <StandingsList rows={boardNow()} me={online.user?.id ?? 'me'} max={5} />}
      <button
        className="pill"
        id="again"
        onClick={() => {
          track('play-again', { mode: mode() });
          again();
        }}
      >
        {live.challenge ? (open ? 'Try again' : 'New map') : 'Again'}
      </button>
      {!S.devUsed && (open || !live.challenge) && (
        <button className="pill sec" id="duelBtn" onClick={() => setSharing('duel')}>
          <Swords />
          Challenge
        </button>
      )}
      <button className="pill sec" id="shareBtn" onClick={() => setSharing('run')}>
        <Share2 />
        Share
      </button>
    </Screen>
  );
}
