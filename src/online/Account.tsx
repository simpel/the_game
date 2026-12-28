// The account sheet. Every player has a profile, guests too: their name on the board (/profile). Signing in by
// email (/sign-in: one email with a link and a 6-digit code; the link signs you in where you tap it, the code
// works anywhere) or with Apple (SignInWith.tsx) only adds playing on several devices; the guest's runs and name join the account.
import { Mail } from 'lucide-react';
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '../auth/client';
import type { Provider } from '../auth/signInIds';
import { store } from '../core/storage';
import { isApp } from '../platform/env';
import { toast } from '../ui/Toast';
import { useOnline } from '../ui/hooks';
import { NotifySwitches } from '../ui/Notify';
import { PendingButton } from '../ui/Pending';
import { Screen } from '../ui/Screen';
import { requestSignIn, saveName } from './api';
import { profileChanged, refreshSession, signOut } from './client';
import { useBack } from '../ui/back';
import { SignInWith, shownWays } from './SignInWith';

export function AccountScreen({ want, ways = [] }: { want: 'profile' | 'sign-in'; ways?: Provider[] }) {
  const acct = useOnline();
  const navigate = useNavigate();
  const signedIn = !!acct.user && !acct.user.guest;
  // a guest has a profile and may sign in; signed in, /sign-in gives way to the menu, which says welcome; with no
  // account at all (still being made, or offline) the profile has nothing to show yet
  const show = want === 'profile' && acct.user ? 'profile' : 'sign-in';
  useEffect(() => {
    if (signedIn) store.removeItem(PENDING); // signed in by the link: no code to wait for
    if (want === 'sign-in' && signedIn) void navigate({ to: '/', replace: true });
    else if (show !== want) void navigate({ to: '/sign-in', replace: true });
  }, [signedIn, show, want, navigate]);
  return (
    <Screen id="acct" back>
      <div className="sheet">{show === 'profile' ? <Profile /> : <SignIn ways={ways} />}</div>
    </Screen>
  );
}

function Profile() {
  const { user, profile } = useOnline();
  const router = useRouter();
  const navigate = useNavigate();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [state, setState] = useState<{ kind: 'idle' | 'error'; text?: string }>({ kind: 'idle' });
  useEffect(() => setName(profile?.display_name ?? ''), [profile?.display_name]);
  const trimmed = name.trim().slice(0, 24);
  const changed = !!profile && !!trimmed && trimmed !== profile.display_name;
  const save = async (): Promise<void> => {
    if (!profile || !changed) return;
    try {
      const res = await saveName({ data: { name: trimmed } });
      if ('error' in res) return setState({ kind: 'error', text: res.error });
      profile.display_name = res.name;
    } catch (e) {
      return setState({ kind: 'error', text: (e as Error).message });
    }
    profileChanged();
    void router.invalidate(); // the leaderboard shows the new name
    toast('Name saved');
    void navigate({ to: '/' });
  };
  const shown = profile?.display_name || user?.email?.split('@')[0] || 'Player';
  return (
    <div className="profile">
      <div className="profileAv" aria-hidden="true">
        {shown.slice(0, 1).toUpperCase()}
      </div>
      <h2>{shown}</h2>
      {user?.email && <p className="profileMail">{user.email}</p>}
      <form
        className="profileName"
        onSubmit={(e) => {
          e.preventDefault();
          (e.currentTarget.querySelector('button') as HTMLButtonElement).click();
        }}
      >
        <label className="lbl" htmlFor="nameIn">
          your name on the board
        </label>
        <input
          id="nameIn"
          className="in"
          maxLength={24}
          autoComplete="nickname"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setState({ kind: 'idle' });
          }}
        />
        <PendingButton className="pill" busyLabel="Saving" onClick={save} disabled={!changed}>
          Save name
        </PendingButton>
      </form>
      <div id="msg" className={state.kind === 'error' ? 'err' : ''} role="alert">
        {state.kind === 'error' ? state.text : ''}
      </div>
      <NotifySwitches />
      {user?.guest ? (
        <div className="profileMore">
          <p>Playing on this device as a guest. Sign in to play on your other devices too, with the same name and runs.</p>
          <Link className="pill ghost" to="/sign-in">
            Sign in
          </Link>
        </div>
      ) : (
        <div className="inboxMore">
          <button className="pill ghost" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      )}
      <Link className="eraseLink" to="/delete-account">
        Delete account
      </Link>
    </div>
  );
}

const ENVELOPE = <Mail size={26} strokeWidth={1.8} />;

/** Seconds before "Send again" works (the server allows one email a minute per address). */
const RESEND_AFTER = 60;

/**
 * The email waiting for its code, kept on the device while the code is good (10 minutes): leaving for the mail app
 * often reloads the game (an iPhone home-screen app is relaunched from scratch), and the code screen must still be
 * there when the player comes back.
 */
const PENDING = 'signInPending';
const CODE_LIFE = 10 * 60_000;
function pendingSignIn(): { email: string; at: number } | null {
  try {
    const p = JSON.parse(store.getItem(PENDING) ?? 'null') as { email?: unknown; at?: unknown } | null;
    if (p && typeof p.email === 'string' && typeof p.at === 'number' && Date.now() - p.at < CODE_LIFE) return { email: p.email, at: p.at };
  } catch {}
  store.removeItem(PENDING);
  return null;
}

/**
 * Running as the iPhone or iPad app, or as a home-screen app. On an iPhone it keeps its own cookies, apart from Safari's, and a link in an email
 * always opens Safari: the link signs Safari in, never the app, so the app asks for the code.
 */
function useInstalledApp(): boolean {
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(
      isApp || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true,
    );
  }, []);
  return installed;
}

/** Back from an email link or Apple without being signed in: what to say about it. */
function comeback(s: Record<string, unknown>): string {
  if (s.expired) return 'That link has expired or was used already. Send a new one.';
  // Apple's word for closing its page
  if (s.failed && s.error !== 'user_cancelled_authorize') return 'That didn’t work. Try again, or use your email.';
  return '';
}

function SignIn({ ways }: { ways: Provider[] }) {
  const back = useSearch({ strict: false, select: comeback });
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState(back);
  const [sentAt, setSentAt] = useState(0);
  // two buttons first (Apple, email); the email one opens the form on a page of its own (?by=email)
  const navigate = useNavigate();
  const byEmail = useSearch({ strict: false, select: (s: { by?: string }) => s.by === 'email' });
  const choose = shownWays(ways).length > 0;
  useBack(choose && byEmail, () => history.back()); // the app's swipe: the browser's back does the same by itself
  const firstView = useRef(true);
  useEffect(() => {
    if (firstView.current) firstView.current = false; // keeps what an email link or Apple came back with
    else setError(''); // a step forward or back starts clean
  }, [byEmail]);
  // back from the mail app after a reload: the code screen again (after hydration: the server can't know)
  useEffect(() => {
    const p = pendingSignIn();
    if (!p) return;
    setEmail(p.email);
    setSentTo(p.email);
    setSentAt(p.at);
  }, []);
  const send = async (to = email.trim()): Promise<void> => {
    if (!/^\S+@\S+\.\S+$/.test(to)) return setError('Enter a valid email');
    setError('');
    try {
      const res = await requestSignIn({ data: { email: to } });
      if ('error' in res) return setError(res.error);
    } catch (err) {
      return setError((err as Error).message);
    }
    const at = Date.now();
    store.setItem(PENDING, JSON.stringify({ email: to, at }));
    setSentTo(to);
    setSentAt(at);
  };
  if (sentTo)
    return (
      <CheckInbox
        email={sentTo}
        sentAt={sentAt}
        resend={() => send(sentTo)}
        back={() => {
          store.removeItem(PENDING);
          setSentTo(null);
          setError('');
        }}
      />
    );
  const msg = (
    <div id="msg" className={error ? 'err' : ''} role="alert">
      {error}
    </div>
  );
  if (choose && !byEmail)
    return (
      <>
        <h2>Sign in</h2>
        <SignInWith ways={ways} onError={setError}>
          <button
            className="pill line"
            onClick={() => void navigate({ to: '/sign-in', search: { by: 'email' } })}
          >
            <Mail aria-hidden="true" />
            Continue with email
          </button>
        </SignInWith>
        {msg}
      </>
    );
  return (
    <>
      <form
        className="sheet"
        style={{ width: '100%' }}
        onSubmit={(e) => {
          e.preventDefault();
          (e.currentTarget.querySelector('button') as HTMLButtonElement).click();
        }}
      >
        <input
          id="email"
          className="in"
          type="email"
          inputMode="email"
          autoComplete="email"
          aria-label="Email"
          placeholder="you@example.com"
          autoFocus={byEmail}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <PendingButton className="pill" busyLabel="Sending" onClick={() => send()}>
          Send sign-in email
        </PendingButton>
      </form>
      {msg}
    </>
  );
}

/** After sending: the email went out with a link and a code. Typing the sixth digit signs in. */
function CheckInbox({ email, sentAt, resend, back }: { email: string; sentAt: number; resend: () => Promise<void>; back: () => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(Date.now());
  const input = useRef<HTMLInputElement>(null);
  const installed = useInstalledApp();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => input.current?.focus(), []);
  const wait = Math.max(0, RESEND_AFTER - Math.floor((now - sentAt) / 1000));
  const verify = async (otp: string): Promise<void> => {
    setChecking(true);
    setError('');
    const { error: err } = await authClient.signIn.emailOtp({ email: email.toLowerCase(), otp });
    setChecking(false);
    if (err) {
      setError(err.message ?? 'That code didn’t work');
      setCode('');
      input.current?.focus();
      return;
    }
    store.removeItem(PENDING);
    await refreshSession(); // on to the menu
  };
  const type = (v: string): void => {
    const digits = v.replace(/\D/g, '').slice(0, 6);
    setCode(digits);
    if (error) setError('');
    if (digits.length === 6 && !checking) void verify(digits);
  };
  return (
    <div className="inbox">
      <div className="inboxIcon">{ENVELOPE}</div>
      <h2>Check your inbox</h2>
      {installed ? (
        <p>
          We sent a code to <b>{email}</b>. Type it here: the link in the email opens your browser, which signs in there, not in this app.
        </p>
      ) : (
        <p>
          We sent a sign-in link and a code to <b>{email}</b>. Tap the link, or type the code here.
        </p>
      )}
      <label className={'codeCells' + (error ? ' bad' : '') + (checking ? ' busy' : '')}>
        <input
          ref={input}
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          aria-label="6-digit code from the email"
          value={code}
          disabled={checking}
          onChange={(e) => type(e.target.value)}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={'cell' + (i === code.length && !checking ? ' at' : '') + (code[i] ? ' on' : '')} aria-hidden="true">
            {code[i] ?? ''}
          </span>
        ))}
      </label>
      <div id="msg" className={error ? 'err' : ''} role="alert">
        {checking ? 'Checking…' : error}
      </div>
      <div className="inboxMore">
        {wait > 0 ? (
          <span>{`Didn’t get it? Send again in ${wait}s`}</span>
        ) : (
          <PendingButton className="pill ghost" busyLabel="Sending" onClick={resend}>
            Send again
          </PendingButton>
        )}
        <button className="pill ghost" onClick={back}>
          Use another email
        </button>
      </div>
    </div>
  );
}
