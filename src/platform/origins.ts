// The app's pages as the server sees them (the Origin header): Capacitor's own address, the same on every phone.
// They are strangers to the website's cookies: let in by token only (src/start.ts).
export const APP_ORIGINS: readonly string[] = [
  'capacitor://localhost',
  ...(typeof process !== 'undefined' && process.env?.APP_TEST_ORIGIN ? [process.env.APP_TEST_ORIGIN] : []), // the app's build in a desktop browser
];
