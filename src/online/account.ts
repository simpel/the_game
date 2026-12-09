// The user menu (top right of the start scene: Stats · Profile · Sign out, or Stats · Sign in for a guest) and its
// two sheets: Stats (everyone: this device's runs, or the account's) and the account sheet (guests sign in by email
// link / code; signed-in players see their profile: just their name on the board; signing out is in the user menu).
import { $, pending } from '../ui/dom';
import { Overlay } from '../ui/overlay';
import { openBoard, showBoard } from './board';
import { OTP_CODE, online, onUserChange } from './client';
import { renderYou } from './you';

const who = (): string => online.profile?.display_name || online.user?.email?.split('@')[0] || 'Player';

const msg = (t = ''): void => void ($('msg').textContent = t);
/** The user menu says who is playing (initial and name, or Guest) and offers what fits: a guest signs in. */
export function renderAccountButton(): void {
  const name = online.user ? who() : 'Guest';
  $('userName').textContent = name;
  $('userAv').textContent = name.slice(0, 1).toUpperCase();
  $('uProfile').textContent = online.user ? 'Profile' : 'Sign in';
  $('uProfile').hidden = !online.sb;
  $('uOut').hidden = !online.user;
}

const closeUserMenu = (): void => {
  $('userDrop').hidden = true;
  $('userBtn').setAttribute('aria-expanded', 'false');
};

function renderStats(): void {
  $('statsWho').textContent = online.user ? '' : 'guest · this device';
  $('statsNudge').hidden = !!online.user || !online.sb;
  void renderYou();
}

function renderAccount(): void {
  const { user, profile } = online;
  $('aOut').hidden = !!user || !online.sb;
  $('aIn').hidden = !user;
  if (user && profile) $('nameIn').value = profile.display_name;
}

export function openStats(): void {
  renderStats();
  Overlay.open('stats');
}

export function openAccount(): void {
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
  $('userBtn').onclick = () => {
    const open = $('userDrop').hidden;
    $('userDrop').hidden = !open;
    $('userBtn').setAttribute('aria-expanded', String(open));
  };
  addEventListener('pointerdown', (e) => {
    if (!$('user').contains(e.target as Node)) closeUserMenu();
  });
  // a sheet from the user menu replaces the one showing, rather than stacking on it
  const swap = (keep: string): void => ['acct', 'stats', 'board', 'about'].forEach((id) => id !== keep && Overlay.close(id));
  $('uStats').onclick = () => (closeUserMenu(), openStats(), swap('stats'));
  $('uProfile').onclick = () => (closeUserMenu(), openAccount(), swap('acct'));
  $('uOut').onclick = async () => {
    closeUserMenu();
    await online.sb?.auth.signOut();
  };
  $('statsSignIn').onclick = () => {
    Overlay.close('stats');
    openAccount();
  };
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
  $('nameIn').addEventListener('change', saveName);
  $('nameIn').addEventListener('keydown', (e: KeyboardEvent) => e.key === 'Enter' && (e.target as HTMLElement).blur());
  onUserChange(() => {
    renderAccount();
    renderAccountButton();
    if (Overlay.isOpen('stats')) renderStats();
    if (Overlay.isOpen('board')) showBoard();
  });
}
