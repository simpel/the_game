// Notifications to phones, straight to Apple (APNs, HTTP/2), once its keys are set (docs/push.md); without them nothing
// is sent. A message is tried once: late or twice is worse than not at all.
import { connect, type ClientHttp2Session } from 'node:http2';
import { APP_ID } from '../platform/links';
import { signJwt } from './jwt';

const { APPLE_TEAM_ID, APNS_KEY_ID, APNS_KEY } = process.env;

export type Phone = { token: string };
export interface Message {
  /** Which switch it belongs to (the phone groups them by it). */
  topic: 'season' | 'passed';
  title: string;
  body: string;
  /** The screen a tap opens. */
  path: string;
  /** A newer one with the same tag takes its place. */
  tag: string;
}

export const canSend = !!(APPLE_TEAM_ID && APNS_KEY_ID && APNS_KEY);

const DAY = 24 * 60 * 60;
const TIMEOUT_MS = 10_000;
const now = (): number => Math.floor(Date.now() / 1000);

export type Mail = Phone & { m: Message };

let apnsToken = { value: '', at: 0 };
/** Apple wants the same token for 20 to 60 minutes. */
function apnsAuth(): string {
  if (now() - apnsToken.at > 45 * 60) apnsToken = { value: signJwt({ kid: APNS_KEY_ID }, { iss: APPLE_TEAM_ID, iat: now() }, APNS_KEY!), at: now() };
  return `bearer ${apnsToken.value}`;
}

// apps run from Xcode have tokens of the second kind, and nothing says which one a token is
const APPLE = ['https://api.push.apple.com', 'https://api.sandbox.push.apple.com'];

/** Sends them all; returns the tokens that are no more (the app was removed). */
export async function send(mail: Mail[]): Promise<string[]> {
  if (!canSend) return [];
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

/** Runs `work` on each item, `max` at a time. */
async function each<T>(items: T[], max: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(max, queue.length) }, async () => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
  }));
}
