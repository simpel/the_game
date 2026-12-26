// Signing in with Apple and Google (server only). Each is on once its secrets are set; without them only the email
// way shows. The website goes there and back; the apps hand over an ID token from the phone, which Better Auth checks
// against the provider's keys and these client IDs.
import { createPrivateKey, sign } from 'node:crypto';
import { APPLE_APP, APPLE_WEB, GOOGLE_IOS, GOOGLE_WEB, type Provider } from './signInIds';

const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_SIGN_IN_KEY, GOOGLE_CLIENT_SECRET } = process.env;

const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');
const DAY = 24 * 60 * 60;

const secrets = new Map<string, { value: string; until: number }>();
/** Apple's client secret is a token we sign ourselves, good for at most six months: a new one every day. */
function appleSecret(client: string): string {
  const now = Math.floor(Date.now() / 1000);
  const known = secrets.get(client);
  if (known && now < known.until) return known.value;
  // the .p8 file's text, with or without its first and last line
  const der = Buffer.from(APPLE_SIGN_IN_KEY!.replace(/-----[^-]+-----|\\n|\s/g, ''), 'base64');
  const body = `${b64({ alg: 'ES256', kid: APPLE_KEY_ID })}.${b64({ iss: APPLE_TEAM_ID, iat: now, exp: now + 2 * DAY, aud: 'https://appleid.apple.com', sub: client })}`;
  const signature = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }), dsaEncoding: 'ieee-p1363' });
  const value = `${body}.${signature.toString('base64url')}`;
  secrets.set(client, { value, until: now + DAY });
  return value;
}

/** Only the email is asked for and kept: the name on the board is the player's own choice. */
const nameless = () => ({ name: '', image: undefined });

const apple = !!(APPLE_TEAM_ID && APPLE_KEY_ID && APPLE_SIGN_IN_KEY);
const google = !!(GOOGLE_WEB && GOOGLE_CLIENT_SECRET);

export const socialProviders = {
  ...(apple && {
    apple: {
      clientId: APPLE_WEB,
      audience: [APPLE_WEB, APPLE_APP],
      get clientSecret() {
        return appleSecret(APPLE_WEB);
      },
      disableDefaultScope: true,
      scope: ['email'],
      mapProfileToUser: nameless,
    },
  }),
  ...(google && {
    google: {
      clientId: [GOOGLE_WEB, GOOGLE_IOS].filter(Boolean),
      clientSecret: GOOGLE_CLIENT_SECRET!,
      disableDefaultScope: true,
      scope: ['openid', 'email'],
      prompt: 'select_account' as const,
      mapProfileToUser: nameless,
    },
  }),
};

const askApple = (path: 'token' | 'revoke', client: string, fields: Record<string, string>): Promise<Response> =>
  fetch(`https://appleid.apple.com/auth/${path}`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: client, client_secret: appleSecret(client), ...fields }),
    signal: AbortSignal.timeout(5000),
  });

/** The iPhone app's one-time code for the token that ends the sign-in later, and whose it is to Apple. */
export async function appleToken(code: string): Promise<{ sub: string; token: string } | null> {
  if (!apple) return null;
  const res = await askApple('token', APPLE_APP, { grant_type: 'authorization_code', code });
  const got = (await res.json()) as { refresh_token?: string; id_token?: string };
  if (!res.ok || !got.refresh_token || !got.id_token) return null;
  const { sub } = JSON.parse(Buffer.from(got.id_token.split('.')[1], 'base64url').toString()) as { sub: string };
  return { sub, token: got.refresh_token };
}

/** Ends the sign-in at Apple. The token is the website's or the iPhone app's: Apple ignores the one that doesn't fit. */
export async function revokeApple(token: string): Promise<void> {
  if (!apple) return;
  const said = await Promise.all(
    [APPLE_APP, APPLE_WEB].map((client) => askApple('revoke', client, { token, token_type_hint: 'refresh_token' }).then((r) => r.status, (e: Error) => e.message)),
  );
  if (!said.includes(200)) console.error('[account] Apple did not end the sign-in of a deleted account:', said);
}

export const signInWith = Object.keys(socialProviders) as Provider[];
