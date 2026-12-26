// The apps' pages as the server sees them (the Origin header): Capacitor's own addresses, the same on every phone.
// They are strangers to the website's cookies: let in by token only (src/start.ts).
export const APP_ORIGINS: readonly string[] = [
  'capacitor://localhost', // iOS
  'https://localhost', // Android
  ...(typeof process !== 'undefined' && process.env?.APP_TEST_ORIGIN ? [process.env.APP_TEST_ORIGIN] : []), // the app's build in a desktop browser
];
