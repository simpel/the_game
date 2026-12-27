// Which installed apps this commit's bundle runs on (over-the-air updates, update.ts). A bundle calls the native code
// of the app it lands in, so after a change there (a plugin added, removed or moved a major version, or ios/ and
// android/ code the game relies on) older apps need the store's version first.
// tools/appBundle.ts stops the build when package.json and PLUGINS differ: raise MIN_NATIVE if the old native code
// would no longer do, then bring PLUGINS up to date.

/** The oldest store build that will do: Android's versionCode and iOS's CFBundleVersion, one number for both. */
export const MIN_NATIVE = 1;

/** The build the next upload to the stores gets (apps-release.yml): one higher every time, since a store takes a number
 *  once. When native code changes, raise MIN_NATIVE to it in the same pull request, if older apps no longer do. */
export const STORE_BUILD = 1;

export const PLUGINS = [
  '@capacitor-community/keep-awake@^9.0.0',
  '@capacitor/android@^9.2.1',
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
