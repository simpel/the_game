// Signing in with Apple and Google (server only). Each is on once its secrets are set; without them only the email
// way shows. The website goes there and back; the apps hand over an ID token from the phone, which Better Auth checks
// against the provider's keys and these client IDs.
import { createPrivateKey, sign } from 'node:crypto';
import { APPLE_APP, APPLE_WEB, GOOGLE_IOS, GOOGLE_WEB, type Provider } from './signInIds';

const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_SIGN_IN_KEY, GOOGLE_CLIENT_SECRET } = process.env;

const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');
const DAY = 24 * 60 * 60;

let secret = { value: '', until: 0 };
/** Apple's client secret is a token we sign ourselves, good for at most six months: a new one every day. */
function appleSecret(): string {
  const now = Math.floor(Date.now() / 1000);
  if (now < secret.until) return secret.value;
  // the .p8 file's text, with or without its first and last line
  const der = Buffer.from(APPLE_SIGN_IN_KEY!.replace(/-----[^-]+-----|\\n|\s/g, ''), 'base64');
  const body = `${b64({ alg: 'ES256', kid: APPLE_KEY_ID })}.${b64({ iss: APPLE_TEAM_ID, iat: now, exp: now + 2 * DAY, aud: 'https://appleid.apple.com', sub: APPLE_WEB })}`;
  const signature = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }), dsaEncoding: 'ieee-p1363' });
  secret = { value: `${body}.${signature.toString('base64url')}`, until: now + DAY };
  return secret.value;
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
        return appleSecret();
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

export const signInWith = Object.keys(socialProviders) as Provider[];
