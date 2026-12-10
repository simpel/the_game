// The account sheet: guests sign in by email (one email with a link and a 6-digit code: the link signs you in
// where you tap it, the code works anywhere); signed-in players see their profile, just their name on the board.
// Signing out is in the user menu.
import { Link, useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { authClient } from '../auth/client';
import { Count } from '../ui/Count';
import { toast } from '../ui/Toast';
import { useOnline } from '../ui/hooks';
import { PendingButton } from '../ui/Pending';
import { Screen } from '../ui/Screen';
import { requestSignIn, saveName } from './api';
import { profileChanged, refreshSession, signOut } from './client';

export function AccountScreen({ want }: { want: 'profile' | 'sign-in' }) {
  const acct = useOnline();
  const navigate = useNavigate();
  const signedIn = !!acct.user;
  // the URL follows the session: /sign-in ⇄ /profile as it comes and goes
  useEffect(() => {
    if ((want === 'profile') !== signedIn) void navigate({ to: signedIn ? '/profile' : '/sign-in', replace: true });
  }, [signedIn, want, navigate]);
  return (
    <Screen id="acct" back>
      <div className="sheet">{signedIn ? <Profile /> : <SignIn />}</div>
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
      await saveName({ data: { name: trimmed } });
    } catch (e) {
      return setState({ kind: 'error', text: (e as Error).message });
    }
    profile.display_name = trimmed;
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
      <div className="profileBest">
        <b>
          <Count value={profile?.best_road ?? 0} />
        </b>
        <span className="lbl">best verified road</span>
      </div>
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
      <div className="inboxMore">
        <Link className="pill ghost" to="/stats">
          Your stats
        </Link>
        <button className="pill ghost" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  );
}

const ENVELOPE = (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="3" />
    <path d="m4 7 8 6 8-6" />
  </svg>
);

/** Seconds before "Send again" works (the server allows one email a minute per address). */
const RESEND_AFTER = 60;

function SignIn() {
  const expired = useSearch({ strict: false, select: (s: Record<string, unknown>) => !!s.expired });
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState(expired ? 'That link has expired or was used already. Send a new one.' : '');
  const [sentAt, setSentAt] = useState(0);
  const send = async (to = email.trim()): Promise<void> => {
    if (!/^\S+@\S+\.\S+$/.test(to)) return setError('Enter a valid email');
    setError('');
    try {
      const res = await requestSignIn({ data: { email: to } });
      if ('error' in res) return setError(res.error);
    } catch (err) {
      return setError((err as Error).message);
    }
    setSentTo(to);
    setSentAt(Date.now());
  };
  if (sentTo)
    return (
      <CheckInbox
        email={sentTo}
        sentAt={sentAt}
        resend={() => send(sentTo)}
        back={() => {
          setSentTo(null);
          setError('');
        }}
      />
    );
  return (
    <>
      <h2>Sign in</h2>
      <p style={{ marginBottom: 14 }}>You are playing as a guest: runs stay on this device. Sign in by email to keep them on an account and reach the leaderboard.</p>
      <form
        className="sheet"
        style={{ width: '100%' }}
        onSubmit={(e) => {
          e.preventDefault();
          (e.currentTarget.querySelector('button') as HTMLButtonElement).click();
        }}
      >
        <input id="email" className="in" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        <PendingButton className="pill" busyLabel="Sending" onClick={() => send()}>
          Send sign-in email
        </PendingButton>
      </form>
      <div id="msg" className={error ? 'err' : ''} role="alert">
        {error}
      </div>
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
    await refreshSession(); // the sheet turns into the profile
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
      <p>
        We sent a sign-in link and a code to <b>{email}</b>. Tap the link, or type the code here.
      </p>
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
