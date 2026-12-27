// A challenge's own screen: the weekly one (/weekly) or a friend's (/c/<id>). What it is, Play, and its live board.
import { useNavigate } from '@tanstack/react-router';
import { Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SITE } from '../app/site';
import { bridge } from '../app/bridge';
import { S } from '../core/state';
import type { Challenge } from '../online/challenge';
import { follow, live, playable } from '../online/live';
import { PREVIEW } from '../online/share';
import { apiUrl } from '../platform/env';
import { SIM_VERSION } from '../sim/version';
import { device } from '../platform/device';
import { useOnline } from './hooks';
import { NotifyOffer } from './Notify';
import { Screen } from './Screen';
import { sendLink } from './sendLink';
import { StandingsList } from './Standings';
import { useUpdate } from './useUpdate';

export const challengeLink = (c: Pick<Challenge, 'id' | 'kind'>): string => (c.kind === 'weekly' ? `${SITE}/weekly` : `${SITE}/c/${c.id}`);

const left = (ends: string): string => {
  const min = Math.max(0, Math.ceil((Date.parse(ends) - Date.now()) / 60_000));
  if (min >= 48 * 60) return `${Math.floor(min / 1440)} days left`;
  return min >= 60 ? `${Math.floor(min / 60)} h left` : `${min} min left`;
};

export function ChallengeScreen({ c }: { c: Challenge }) {
  const navigate = useNavigate();
  const me = useOnline().user?.id;
  const [board, setBoard] = useState(c.standings);
  // the time left is the browser's to say: the page may have been rendered a while ago
  const [, tick] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    setBoard(c.standings);
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    const stop = follow(c.id, setBoard);
    return () => {
      clearInterval(timer);
      stop();
    };
  }, [c.id]);
  const weekly = c.kind === 'weekly';
  const open = playable(c);
  // in the apps: a map with newer rules than this bundle's opens once the update is in
  const update = useUpdate();
  const behind = c.sim !== SIM_VERSION && Date.now() < Date.parse(c.ends);
  useEffect(() => {
    if (behind) device.updates?.check(true);
  }, [behind, c.id]);
  const updatable = behind && update && update.sim === c.sim ? update.state : 'none';
  const mine = board.rows.find((r) => r.id === me);
  const playing = board.rows.filter((r) => r.playing).length;

  const play = (): void => {
    // back to a run already going on this map; otherwise a fresh one
    if (!(live.challenge?.id === c.id && S?.phase === 'play' && S.tick)) {
      bridge.challenge = c; // the game picks it up as it loads, if it hasn't yet
      bridge.newGame?.(c);
    }
    void navigate({ to: '/play' });
  };
  return (
    <Screen id="challenge" back>
      <span className="lbl">
        {weekly ? 'Weekly challenge' : 'Challenge'}
        {ready && open && ` · ${left(c.ends)}`}
      </span>
      {c.picture && <img src={apiUrl(`/api/share/${c.picture}.png`)} width={PREVIEW.width} height={PREVIEW.height} alt={`The map as ${c.by ?? 'they'} left it`} />}
      <h2>{weekly ? 'One map all week, the same for everyone' : c.score ? `Beat ${c.by ?? 'a'}${c.by ? '’s' : ''} road of ${c.score.road}` : `${c.by ?? 'A friend'}’s map`}</h2>
      {open || !ready ? (
        <>
          <p className="msg">Try as often as you like. Your best road counts.</p>
          <button className="pill" id="challengePlay" onClick={play}>
            {mine ? 'Try again' : 'Play'}
          </button>
          <button className="pill ghost" onClick={() => void sendLink(weekly ? 'The weekly challenge in Road. Can you keep a longer road than me?' : 'Can you keep a longer road on this map?', challengeLink(c))}>
            <Share2 />
            Invite friends
          </button>
          {mine && <NotifyOffer text="Tell me when I’m beaten" />}
        </>
      ) : updatable === 'ready' ? (
        <>
          <p className="msg">This map needs the latest version of Road. It is ready.</p>
          <button className="pill" id="challengeUpdate" onClick={() => update?.apply(location.pathname)}>
            Update
          </button>
        </>
      ) : updatable === 'store' ? (
        <p className="msg">This map needs a newer version of Road. Update it in {device.platform === 'ios' ? 'the App Store' : 'Google Play'} to play.</p>
      ) : (
        <>
          <p className="msg">{Date.now() >= Date.parse(c.ends) ? 'This one is over.' : c.sim !== SIM_VERSION ? 'The game’s rules changed since, so this one is closed.' : ''}</p>
          <button className="pill" onClick={() => (weekly ? location.reload() : void navigate({ to: '/weekly' }))}>
            Weekly challenge
          </button>
        </>
      )}
      {board.rows.length > 0 && (
        <>
          <span className="lbl boardLbl">
            {`${board.players} ${board.players === 1 ? 'player' : 'players'}`}
            {playing > 0 && <em>{`${playing} playing now`}</em>}
          </span>
          <StandingsList rows={board.rows} me={me} report />
        </>
      )}
    </Screen>
  );
}
