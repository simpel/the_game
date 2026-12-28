// The player's runs, on their account (a guest's too); a guest is nudged to sign in to play on more devices.
import { Link, createFileRoute } from '@tanstack/react-router';
import { PRIVATE } from '../../app/seo';
import { YouView } from '../../online/You';
import { useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/stats')({
  head: () => PRIVATE('Stats · Road'),
  component: Stats,
});

function Stats() {
  const { user } = useOnline();
  const signedIn = !!user && !user.guest;
  return (
    <Screen id="stats" back>
      <div className="sheet">
        {!signedIn && (
          <span className="lbl" id="statsWho">
            guest
          </span>
        )}
        <YouView />
        {!signedIn && (
          <div id="statsNudge">
            <p>Playing on another device too? Sign in to take your name and runs with you.</p>
            <Link className="pill" id="statsSignIn" to="/sign-in">
              Sign in
            </Link>
          </div>
        )}
      </div>
    </Screen>
  );
}
