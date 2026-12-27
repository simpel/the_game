// "Continue with Apple", with the way to the email form under it (children). On the website the browser goes to them and
// comes back signed in; in the apps the phone's own sheet hands over a token (platform/native.ts), and nobody leaves.
import { useState, type ReactNode } from 'react';
import { authClient } from '../auth/client';
import type { Provider } from '../auth/signInIds';
import { device } from '../platform/device';
import { PendingButton } from '../ui/Pending';
import { keepAppleCode } from './api';
import { refreshSession } from './client';

const NAME: Record<Provider, string> = { apple: 'Apple' };
const LOGO: Record<Provider, ReactNode> = {
  apple: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  ),
};

async function signInWith(provider: Provider): Promise<void> {
  if (device.app) {
    const got = await device.app.signIn(provider);
    if (!got) return; // closed the sheet
    const { code, ...idToken } = got;
    const { error } = await authClient.signIn.social({ provider, idToken });
    if (error) throw error;
    if (code) void keepAppleCode({ data: { code } }).catch(() => {});
    await refreshSession(); // the sheet turns into the profile
    return;
  }
  const { error } = await authClient.signIn.social({ provider, callbackURL: '/profile', errorCallbackURL: '/sign-in?failed=1' });
  if (error) throw error;
}

/** The ways this device can offer: the app only those its native side has. */
export const shownWays = (ways: Provider[]): Provider[] => ways.filter((p) => !device.app || device.app.signInWith.includes(p));

export function SignInWith({ ways, onError, children }: { ways: Provider[]; onError: (text: string) => void; children?: ReactNode }) {
  const [busy, setBusy] = useState(false);
  const shown = shownWays(ways);
  return (
    <div className="signInWith">
      {shown.map((p) => (
        <PendingButton
          key={p}
          className={`pill ${p}`}
          busyLabel="Signing in"
          disabled={busy}
          onClick={async () => {
            onError('');
            setBusy(true);
            try {
              await signInWith(p);
            } catch (e) {
              console.warn('[sign-in]', p, e);
              onError(`Signing in with ${NAME[p]} didn’t work. Try again, or use your email.`);
            }
            setBusy(false);
          }}
        >
          {LOGO[p]}
          Continue with {NAME[p]}
        </PendingButton>
      ))}
      {children}
    </div>
  );
}
