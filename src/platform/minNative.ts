// Which installed apps this commit's bundle runs on (over-the-air updates, update.ts). A bundle calls the native code
// of the app it lands in, so after a change there (a plugin added, removed or moved a major version, or ios/ code
// the game relies on) older apps need the store's version first.
// tools/appBundle.ts stops the build when package.json and PLUGINS differ: raise NATIVE, and MIN_NATIVE too if
// the old native code would no longer do, then bring PLUGINS up to date.

/** The native code's version: raise it when that changes. It is the first part of an app's build number; the rest is
 *  the upload's own (tools/appRelease.ts), so TestFlight can get as many builds as it takes. */
export const NATIVE = 2;

/** The oldest NATIVE that will do. */
export const MIN_NATIVE = 1;

export const PLUGINS = [
  '@capacitor-community/keep-awake@^9.0.0',
  '@capacitor/app@^9.0.3',
  '@capacitor/clipboard@^9.0.3',
  '@capacitor/core@^9.2.1',
  '@capacitor/filesystem@^9.0.0',
  '@capacitor/haptics@^9.0.0',
  '@capacitor/ios@^9.2.1',
  '@capacitor/preferences@^9.0.3',
  '@capacitor/push-notifications@^9.0.3',
  '@capacitor/share@^9.0.3',
  '@capgo/capacitor-social-login@^9.0.3',
  '@capawesome/capacitor-live-update@^9.1.0',
];
