// The menu: title, best road, Play. The new map waits blurred and frozen behind it.
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { useContext, useEffect, useState } from 'react';
import { record } from '../../core/storage';
import { Count } from '../../ui/Count';
import { SessionContext, useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/')({ component: Start });

function Start() {
  const session = useContext(SessionContext);
  const acct = useOnline();
  const navigate = useNavigate();
  // the server knows the best from the cookie and the profile; the device's own record may be newer
  const served = Math.max(session.best, session.profile?.best_road ?? 0);
  const [best, setBest] = useState(served);
  useEffect(() => setBest(Math.max(served, record.best, acct.profile?.best_road ?? 0)), [served, acct.profile?.best_road]);
  return (
    <Screen id="start" modal>
      <div id="title">Road</div>
      <span className="lbl">
        hold the road · best <Count id="startBest" value={best} />
      </span>
      <button className="pill" id="playBtn" onClick={() => void navigate({ to: '/play' })}>
        Play
      </button>
      <div className="menu">
        <Link className="pill sec" to="/season">This week’s season</Link>
        <Link className="pill sec" to="/leaderboard">Leaderboard</Link>
        <Link className="pill sec" to="/about">About</Link>
        {(!acct.user || acct.user.guest) && (
          <Link className="pill sec" to="/sign-in">
            Sign in
          </Link>
        )}
      </div>
    </Screen>
  );
}
