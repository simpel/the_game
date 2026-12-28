// The menu: title; Play, the weekly challenge and the board; then signing in and About. The new map waits blurred
// and frozen behind it.
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router';
import { Swords } from 'lucide-react';
import { useEffect } from 'react';
import { page } from '../../app/seo';
import { DESC, TITLE } from '../../app/site';
import { welcome } from '../../online/client';
import { useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/')({ head: () => page('/', TITLE, DESC), component: Start });

function Start() {
  const acct = useOnline();
  const navigate = useNavigate();
  useEffect(welcome, [acct.user]); // signing in ends here
  return (
    <Screen id="start" modal>
      <div id="title">Road</div>
      <div className="menu">
        <button className="pill" id="playBtn" onClick={() => void navigate({ to: '/play' })}>
          Play
        </button>
        <Link className="pill sec" to="/weekly">
          <Swords />
          Weekly challenge
        </Link>
        <Link className="pill sec" to="/leaderboard">Leaderboard</Link>
      </div>
      <div className="menu">
        {(!acct.user || acct.user.guest) && (
          <Link className="pill sec" to="/sign-in">
            Sign in
          </Link>
        )}
        <Link className="pill ghost" to="/about">About</Link>
      </div>
    </Screen>
  );
}
