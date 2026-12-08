// Two sheets off the start scene: Stats (everyone: this device's runs, or the account's) and the account sheet
// (guests sign in by email link / code; signed-in players see their profile: email, display name, sign out).
import { $, pending } from '../ui/dom';
import { Overlay } from '../ui/overlay';
import { openBoard, showBoard } from './board';
import { OTP_CODE, online, onUserChange } from './client';
import { renderYou } from './you';

const who = (): string => online.profile?.display_name || online.user?.email?.split('@')[0] || 'Player';

const msg = (t = ''): void => void ($('msg').textContent = t);
/** The start scene's account button says who is playing: "Sign in" for a guest, the player's name once signed in. */
export function renderAccountButton(): void {
  $('startAcct').hidden = !online.sb;
  $('startAcctLabel').textContent = online.user ? who() : 'Sign in';
}

function renderStats(): void {
  $('statsWho').textContent = online.user ? `signed in as ${who()}` : 'guest · this device';
  $('statsNudge').hidden = !!online.user || !online.sb;
  void renderYou();
}

function renderAccount(): void {
  const { user, profile } = online;
  $('aOut').hidden = !!user || !online.sb;
  $('aIn').hidden = !user;
  if (user) $('aEmailNow').textContent = user.email ?? '';
  if (user && profile) $('nameIn').value = profile.display_name;
}

function openStats(): void {
  renderStats();
  Overlay.open('stats');
}

function openAccount(): void {
  msg();
  renderAccount();
  Overlay.open('acct');
}

async function sendLink(): Promise<void> {
  const email = $('email').value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return msg('Enter a valid email');
  msg();
  const { error } = await pending($('sendBtn'), 'Sending', () =>
    online.sb!.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } }),
  );
  if (error) return msg(error.message);
  $('aEmail').hidden = true;
  $('aCode').hidden = false;
  $('code').hidden = $('verifyBtn').hidden = !OTP_CODE;
  msg(OTP_CODE ? 'Check your inbox — tap the link or enter the code' : 'Check your inbox and tap the link');
}

async function verifyCode(): Promise<void> {
  msg();
  const { error } = await pending($('verifyBtn'), 'Checking', () =>
    online.sb!.auth.verifyOtp({ email: $('email').value.trim(), token: $('code').value.trim(), type: 'email' }),
  );
  if (error) return msg(error.message);
  msg();
  $('aEmail').hidden = false;
  $('aCode').hidden = true;
  $('code').value = '';
}

async function saveName(): Promise<void> {
  const { sb, user, profile } = online;
  if (!sb || !user || !profile) return;
  const name = $('nameIn').value.trim().slice(0, 24);
  if (!name || name === profile.display_name) return;
  const { error } = await sb.from('profiles').update({ display_name: name }).eq('id', user.id);
  if (error) return msg(error.message);
  profile.display_name = name;
  msg('Saved');
  renderAccountButton();
  if (Overlay.isOpen('board')) showBoard();
}

export function bindAccount(): void {
  $('statsBtn').hidden = false;
  $('statsBtn').onclick = openStats;
  $('statsSignIn').onclick = () => {
    Overlay.close('stats');
    openAccount();
  };
  $('startAcct').onclick = openAccount;
  renderAccountButton();
  $('scoresBtn').hidden = !online.sb;
  $('scoresBtn').onclick = openBoard;
  $('sendBtn').onclick = sendLink;
  $('verifyBtn').onclick = verifyCode;
  $('backBtn').onclick = () => {
    $('aEmail').hidden = false;
    $('aCode').hidden = true;
    msg();
  };
  $('outBtn').onclick = async () => {
    await pending($('outBtn'), 'Signing out', () => online.sb!.auth.signOut());
    msg();
    Overlay.close('acct'); // back to the menu, where the button reads "Sign in" again
  };
  $('nameIn').addEventListener('change', saveName);
  $('nameIn').addEventListener('keydown', (e: KeyboardEvent) => e.key === 'Enter' && (e.target as HTMLElement).blur());
  onUserChange(() => {
    renderAccount();
    renderAccountButton();
    if (Overlay.isOpen('stats')) renderStats();
    if (Overlay.isOpen('board')) showBoard();
  });
}
