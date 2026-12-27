// Who Road is to Apple. These names are public; the secrets that go with them are the server's
// (socialProviders.server.ts). docs/sign-in.md says where each one is made.

/** Apple knows the app by its ID, and the website by a Services ID. */
export const APPLE_APP = 'se.joelsanden.road';
export const APPLE_WEB = 'se.joelsanden.road.web';

/** Email and Apple only: no Google, by choice. */
export type Provider = 'apple';
