// Who Road is to Apple and Google. These names are public; the secrets that go with them are the server's
// (socialProviders.server.ts). docs/sign-in.md says where each one is made. Empty, that way of signing in is off.

/** The website's OAuth client; the apps ask for tokens meant for it too. */
export const GOOGLE_WEB: string = '';
/** The iPhone app's. Its reverse (iosUrlScheme) also goes into ios/App/App/Info.plist. */
export const GOOGLE_IOS: string = '';

/** Apple knows the app by its ID, and the website by a Services ID. */
export const APPLE_APP = 'se.joelsanden.road';
export const APPLE_WEB = 'se.joelsanden.road.web';

/** The address Google comes back to the iPhone app at. */
export const iosUrlScheme = (clientId: string): string => clientId.split('.').reverse().join('.');

export type Provider = 'apple' | 'google';
