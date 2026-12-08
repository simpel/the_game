// The account sheet (sign in by email link / code, display name), opened from the start scene.
import { $, pending } from '../ui/dom';
import { Overlay } from '../ui/overlay';
import { showBoard } from './board';
import { OTP_CODE, online, onUserChange } from './client';

const msg = (t = ''): void => void ($('msg').textContent = t);
/** The start scene's account button: who you are, or an invitation to sign in. */
export function renderAccountButton(): void {
  const b = $('startAcct');
  if (!online.sb) return;
  const { user, profile } = online;
  b.textContent = user && profile ? `Signed in as ${profile.display_name || '…'}` : 'Sign in to save your road';
}

function renderAccount(): void {
  const { user, profile } = online;
  $('aOut').hidden = !!user;
  $('aIn').hidden = !user;
  if (user && profile) {
    $('nameIn').value = profile.display_name;
    $('aStats').textContent = 'best road ' + profile.best_road;
  }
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
  if (Overlay.isOpen('over')) showBoard();
}

export function bindAccount(): void {
  $('startAcct').hidden = false;
  $('startAcct').onclick = openAccount;
  renderAccountButton();
  $('postBtn').onclick = openAccount;
  $('closeBtn').onclick = () => Overlay.close('acct');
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
  };
  $('nameIn').addEventListener('change', saveName);
  $('nameIn').addEventListener('keydown', (e: KeyboardEvent) => e.key === 'Enter' && (e.target as HTMLElement).blur());
  onUserChange(() => {
    renderAccount();
    renderAccountButton();
    if (Overlay.isOpen('over')) showBoard();
  });
}
