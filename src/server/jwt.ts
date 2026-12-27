// Tokens we sign ourselves, for Apple to know the server by.
import { createPrivateKey, sign } from 'node:crypto';

const b64 = (o: object): string => Buffer.from(JSON.stringify(o)).toString('base64url');

/** `key`: a PKCS#8 key's text (.p8), with or without its first and last line. */
export function signJwt(header: object, claims: object, key: string): string {
  const der = Buffer.from(key.replace(/-----[^-]+-----|\\n|\s/g, ''), 'base64');
  const body = `${b64({ alg: 'ES256', ...header })}.${b64(claims)}`;
  const signature = sign('sha256', Buffer.from(body), { key: createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }), dsaEncoding: 'ieee-p1363' });
  return `${body}.${signature.toString('base64url')}`;
}
