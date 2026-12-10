// The player's runs: this device's for a guest, the account's when signed in.
import { Link, createFileRoute } from '@tanstack/react-router';
import { YouView } from '../../online/You';
import { useOnline } from '../../ui/hooks';
import { Screen } from '../../ui/Screen';

export const Route = createFileRoute('/_game/stats')({
  head: () => ({ meta: [{ title: 'Stats · Road' }] }),
  component: Stats,
});

function Stats() {
  const signedIn = !!useOnline().user;
  return (
    <Screen id="stats" back>
      <div className="sheet">
        {!signedIn && (
          <span className="lbl" id="statsWho">
            guest · this device
          </span>
        )}
        <YouView />
        {!signedIn && (
          <div id="statsNudge">
            <p>These runs are only on this device.</p>
            <Link className="pill" id="statsSignIn" to="/sign-in">
              Sign in to save them
            </Link>
          </div>
        )}
      </div>
    </Screen>
  );
}
