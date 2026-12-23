// The dev floater (ui/devMenu.ts): bottom right where dev access is allowed; D toggles it.
import { useEffect } from 'react';
import { S } from '../core/state';
import { ENEMIES } from '../enemies';
import { TOWER_ORDER } from '../towers';
import { useGameTick, useOnline } from '../ui/hooks';
import { cheat, dev, devAllowed, loadSeeded, seededEmail, signInAs, signOut, spawn, toggleDev, winWave } from '../ui/devMenu';
import { useNavigate } from '@tanstack/react-router';

export function DevMenu() {
  useGameTick();
  const acct = useOnline();
  const navigate = useNavigate();
  useEffect(() => {
    if (dev.open && import.meta.env.DEV) void loadSeeded();
  }, [dev.open]);
  if (!devAllowed()) return null;
  return (
    <div id="dev">
      {dev.open && (
        <div id="devPanel">
          <span className="lbl">game</span>
          <div className="devRow">
            <button type="button" onClick={() => cheat(() => (S.coins += 10))}>+10 coins</button>
            <button type="button" onClick={() => cheat(() => (S.coins += 100))}>+100 coins</button>
            <button type="button" onClick={() => cheat(() => (S.lives += 50))}>+50 health</button>
            <button type="button" onClick={winWave}>win wave</button>
            <button type="button" onClick={() => cheat(() => TOWER_ORDER.forEach((t) => S.unlocked.add(t)))}>all towers</button>
            <button type="button" onClick={() => cheat(() => S.enemies.forEach((e) => (e.hp = 0)))}>clear</button>
          </div>
          <span className="lbl">spawn</span>
          <div className="devRow">
            {Object.values(ENEMIES)
              .filter((d) => d.type !== 'mini')
              .map((d) => (
                <button type="button" key={d.type} onClick={() => spawn(d.type)}>
                  <i style={{ background: d.color }} />
                  {d.type}
                </button>
              ))}
          </div>
          <span className="lbl">account</span>
          <div className="devRow">
            {import.meta.env.DEV ? (
              // dev: every seeded player in one flat list; a tap signs in as them (or switches)
              <div className="devUsers">
                {!dev.seeded && <span className="devNote">Loading players…</span>}
                {dev.seeded?.map((p) => {
                  const me = acct.user?.id === p.id;
                  return (
                    <button type="button" key={p.id} className={me ? 'sel' : ''} title={seededEmail(p.id)} onClick={() => !me && void signInAs(p.id)}>
                      <span>
                        {p.display_name}
                        {p.role === 'dev' && <em>dev</em>}
                      </span>
                      <b>{p.best_road}</b>
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="devWho">{acct.user ? `${acct.profile?.display_name ?? acct.user.email}${acct.profile?.role === 'dev' ? ' · dev' : ''}` : 'guest'}</span>
            )}
            {import.meta.env.DEV && acct.user && !dev.seeded?.some((p) => p.id === acct.user!.id) && <span className="devWho">{acct.profile?.display_name ?? acct.user.email}</span>}
            {acct.user ? (
              <button type="button" onClick={() => void signOut()}>Sign out</button>
            ) : (
              !import.meta.env.DEV && (
                <button type="button" onClick={() => void navigate({ to: '/sign-in' })}>
                  Sign in…
                </button>
              )
            )}
          </div>
          {dev.note && <p className="devNote">{dev.note}</p>}
        </div>
      )}
      <button id="devFab" type="button" aria-label="Dev tools" className={dev.open ? 'on' : ''} onClick={toggleDev}>
        dev
      </button>
    </div>
  );
}
