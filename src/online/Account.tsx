// The account sheet: guests sign in by email (one email with a link and a 6-digit code: the link signs you in
// where you tap it, the code works anywhere); signed-in players see their profile, just their name on the board.
// Signing out is in the user menu.
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { authClient } from '../auth/client';
import { useOnline } from '../ui/hooks';
import { PendingButton } from '../ui/Pending';
import { Screen } from '../ui/Screen';
import { requestSignIn, saveName } from './api';
import { profileChanged, refreshSession } from './client';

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
  const { profile } = useOnline();
  const router = useRouter();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [msg, setMsg] = useState('');
  useEffect(() => setName(profile?.display_name ?? ''), [profile?.display_name]);
  const save = async (): Promise<void> => {
    const n = name.trim().slice(0, 24);
    if (!profile || !n || n === profile.display_name) return;
    try {
      await saveName({ data: { name: n } });
    } catch (e) {
      return setMsg((e as Error).message);
    }
    profile.display_name = n;
    setMsg('Saved');
    profileChanged();
    void router.invalidate(); // the leaderboard shows the new name
  };
  return (
    <>
      <div>
        <span className="lbl" style={{ display: 'block' }}>
          your name on the board
        </span>
        <input
          id="nameIn"
          className="in"
          maxLength={24}
          autoComplete="nickname"
          style={{ marginTop: 8 }}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
      <div id="msg">{msg}</div>
    </>
  );
}

function SignIn() {
  const expired = useSearch({ strict: false, select: (s: Record<string, unknown>) => !!s.expired });
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState(expired ? 'That link has expired or was used already. Send a new one.' : '');
  const send = async (): Promise<void> => {
    const e = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(e)) return setMsg('Enter a valid email');
    setMsg('');
    try {
      const res = await requestSignIn({ data: { email: e } });
      if ('error' in res) return setMsg(res.error);
    } catch (err) {
      return setMsg((err as Error).message);
    }
    setSent(true);
    setMsg('Check your inbox: tap the link, or enter the code');
  };
  const verify = async (): Promise<void> => {
    setMsg('');
    const { error } = await authClient.signIn.emailOtp({ email: email.trim().toLowerCase(), otp: code.trim() });
    if (error) return setMsg(error.message ?? 'That code didn’t work');
    await refreshSession(); // the sheet turns into the profile
  };
  return (
    <>
      <h2>Sign in</h2>
      <p style={{ marginBottom: 14 }}>You are playing as a guest: runs stay on this device. Sign in by email to keep them on an account and reach the leaderboard.</p>
      {!sent ? (
        <div className="sheet" style={{ width: '100%' }}>
          <input id="email" className="in" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <PendingButton className="pill" busyLabel="Sending" onClick={send}>
            Send
          </PendingButton>
        </div>
      ) : (
        <div className="sheet" style={{ width: '100%' }}>
          <input
            id="code"
            className="in"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="code from email"
            style={{ letterSpacing: '.3em' }}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          />
          <PendingButton className="pill" busyLabel="Checking" onClick={verify} disabled={code.length !== 6}>
            Verify
          </PendingButton>
          <button
            className="pill ghost"
            onClick={() => {
              setSent(false);
              setCode('');
              setMsg('');
            }}
          >
            Use another email
          </button>
        </div>
      )}
      <div id="msg">{msg}</div>
    </>
  );
}
