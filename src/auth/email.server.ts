// Sign-in emails, sent with Resend. One email carries both the link and a 6-digit code: the link signs you in
// where you tap it, the code works when the link opens in another browser (a phone's mail app, say).
// Without RESEND_API_KEY (local dev) the email is printed to the server's console instead.
import { Resend } from 'resend';

const FROM = process.env.EMAIL_FROM || 'Road <road@joelsanden.se>';
let resend: Resend | null = null;

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Tells whoever looks after the board (REPORTS_EMAIL) that a name was reported; without it the console says so. */
export async function sendReportEmail(name: string): Promise<void> {
  const to = process.env.REPORTS_EMAIL;
  const text = `A player reported the name “${name}”. Keep or reset it at the bottom of the leaderboard, signed in as a dev.`;
  if (!to || !process.env.RESEND_API_KEY) return console.log(`[report] ${text}`);
  try {
    resend ??= new Resend(process.env.RESEND_API_KEY);
    const { error } = await resend.emails.send({ from: FROM, to, subject: 'Road: a name was reported', text });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error('[email] report not sent:', (e as Error).message);
  }
}

export async function sendSignInEmail(to: string, parts: { url?: string; otp?: string }): Promise<void> {
  const { url, otp } = parts;
  const text = [
    'Sign in to Road',
    url ? `Tap to sign in: ${url}` : '',
    otp ? `Or enter this code in the game: ${otp}` : '',
    'The link and code work for 10 minutes. If you didn’t ask to sign in, ignore this email.',
  ]
    .filter(Boolean)
    .join('\n\n');
  const html = `<!doctype html><html><body style="margin:0;background:#efe9df;font-family:ui-rounded,'SF Pro Rounded',system-ui,-apple-system,'Segoe UI',sans-serif;color:#3a3a40">
<div style="max-width:420px;margin:0 auto;padding:40px 24px;text-align:center">
<div style="font-size:40px;font-weight:600;letter-spacing:-.04em">Road</div>
<p style="font-size:16px;margin:18px 0 26px">Sign in to keep your runs and reach the leaderboard.</p>
${url ? `<a href="${esc(url)}" style="display:inline-block;background:#3a3a40;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 34px;border-radius:999px">Sign in</a>` : ''}
${otp ? `<p style="font-size:14px;color:#6b645b;margin:30px 0 8px">${url ? 'Or enter this code in the game' : 'Enter this code in the game'}</p>
<div style="font-size:32px;font-weight:600;letter-spacing:.3em;font-variant-numeric:tabular-nums">${esc(otp)}</div>` : ''}
<p style="font-size:13px;color:#a39a8f;margin-top:34px">The link and code work for 10 minutes. If you didn’t ask to sign in, ignore this email.</p>
</div></body></html>`;
  if (!process.env.RESEND_API_KEY) {
    console.log(`\n[email] to ${to}\n${text}\n`);
    return;
  }
  resend ??= new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({ from: FROM, to, subject: otp ? `Your Road sign-in code: ${otp}` : 'Sign in to Road', html, text });
  if (error) console.error('[email] Resend failed:', error.message);
}
