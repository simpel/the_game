// Notifications to phones, straight to Apple (APNs, HTTP/2) and Google (FCM). Each is on once its keys are set
// (docs/push.md); without them nothing is sent. A message is tried once: late or twice is worse than not at all.
import { connect, type ClientHttp2Session } from 'node:http2';
import { APP_ID } from '../platform/links';
import { signJwt } from './jwt';

const { APPLE_TEAM_ID, APNS_KEY_ID, APNS_KEY, FCM_PROJECT_ID, FCM_CLIENT_EMAIL, FCM_PRIVATE_KEY } = process.env;

export type Phone = { token: string; platform: 'ios' | 'android' };
export interface Message {
  /** Which switch it belongs to (Android's channel). */
  topic: 'season' | 'passed';
  title: string;
  body: string;
  /** The screen a tap opens. */
  path: string;
  /** A newer one with the same tag takes its place. */
  tag: string;
}

export const sendsTo: Phone['platform'][] = [
  ...(APPLE_TEAM_ID && APNS_KEY_ID && APNS_KEY ? (['ios'] as const) : []),
  ...(FCM_PROJECT_ID && FCM_CLIENT_EMAIL && FCM_PRIVATE_KEY ? (['android'] as const) : []),
];

const DAY = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const now = (): number => Math.floor(Date.now() / 1000);

export type Mail = Phone & { m: Message };

/** Sends them all; returns the tokens that are no more (the app was removed). */
export async function send(mail: Mail[]): Promise<string[]> {
  const to = (p: Phone['platform']): Mail[] => (sendsTo.includes(p) ? mail.filter((d) => d.platform === p) : []);
  return (await Promise.all([toApple(to('ios')), toGoogle(to('android'))])).flat();
}

// ---- Apple ----

let apnsToken = { value: '', at: 0 };
/** Apple wants the same token for 20 to 60 minutes. */
function apnsAuth(): string {
  if (now() - apnsToken.at > 45 * 60) apnsToken = { value: signJwt('ES256', { kid: APNS_KEY_ID }, { iss: APPLE_TEAM_ID, iat: now() }, APNS_KEY!), at: now() };
  return `bearer ${apnsToken.value}`;
}

// apps run from Xcode have tokens of the second kind, and nothing says which one a token is
const APPLE = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'];

async function toApple(mail: Mail[]): Promise<string[]> {
  let left = mail;
  for (const origin of APPLE) {
    if (!left.length) break;
    left = await appleBatch(origin, left);
  }
  return left.map((d) => d.token);
}

/** Returns those whose phone this address doesn't know. */
async function appleBatch(origin: string, mail: Mail[]): Promise<Mail[]> {
  const session = connect(origin);
  session.on('error', () => {}); // each request says so itself
  const unknown: Mail[] = [];
  try {
    await each(mail, 50, async (d) => {
      const { status, reason } = await appleOne(session, d);
      if (status === 410 || reason === 'BadDeviceToken' || reason === 'DeviceTokenNotForTopic') unknown.push(d);
      else if (status !== 200) console.error('[push] Apple:', status, reason);
    });
  } finally {
    session.close();
  }
  return unknown;
}

function appleOne(session: ClientHttp2Session, { token, m }: Mail): Promise<{ status: number; reason: string }> {
  return new Promise((done) => {
    if (session.closed || session.destroyed) return done({ status: 0, reason: 'no connection' });
    const req = session.request({
      ':method': 'POST', ':path': `/3/device/${token}`, authorization: apnsAuth(),
      'apns-topic': APP_ID, 'apns-push-type': 'alert', 'apns-expiration': String(now() + DAY), 'apns-collapse-id': m.tag,
    });
    let status = 0;
    let body = '';
    const over = (reason: string): void => done({ status, reason });
    req.setTimeout(TIMEOUT_MS, () => req.close());
    req.on('response', (h) => (status = Number(h[':status'])));
    req.setEncoding('utf8').on('data', (d: string) => (body += d));
    req.on('error', (e) => over(e.message));
    req.on('close', () => {
      try {
        over((JSON.parse(body || '{}') as { reason?: string }).reason ?? (status ? '' : 'no answer'));
      } catch {
        over(body.slice(0, 100));
      }
    });
    req.end(JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: 'default', 'thread-id': m.topic }, path: m.path }));
  });
}

// ---- Google ----

let google = { value: '', until: 0 };
async function googleAuth(): Promise<string> {
  if (now() < google.until) return google.value;
  const aud = 'https://oauth2.googleapis.com/token';
  const assertion = signJwt('RS256', { typ: 'JWT' }, { iss: FCM_CLIENT_EMAIL, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud, iat: now(), exp: now() + 3600 }, FCM_PRIVATE_KEY!);
  const res = await fetch(aud, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }), signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Google sign-in ${res.status}`);
  const got = (await res.json()) as { access_token: string; expires_in: number };
  google = { value: got.access_token, until: now() + got.expires_in - 300 };
  return google.value;
}

async function toGoogle(mail: Mail[]): Promise<string[]> {
  if (!mail.length) return [];
  const gone: string[] = [];
  try {
    const authorization = `Bearer ${await googleAuth()}`;
    await each(mail, 20, async ({ token, m }) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${FCM_PROJECT_ID}/messages:send`, {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/json' },
        body: JSON.stringify({
          message: {
            token, notification: { title: m.title, body: m.body }, data: { path: m.path },
            android: { ttl: `${DAY}s`, collapse_key: m.topic, notification: { channel_id: m.topic, tag: m.tag } },
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      }).catch((e: Error) => ({ ok: false, status: 0, text: async () => e.message }));
      if (res.status === 404) gone.push(token);
      else if (!res.ok) console.error('[push] Google:', res.status, (await res.text()).slice(0, 200));
      else await res.text();
    });
  } catch (e) {
    console.error('[push] Google:', (e as Error).message);
  }
  return gone;
}

/** Runs `work` on each item, `max` at a time. */
async function each<T>(items: T[], max: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(max, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}
