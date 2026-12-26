// Which build this is: the website, or the bundle inside the iOS and Android apps (vite.app.config.ts). The app's
// pages are its own files, so everything it asks the server for goes to the live address.
declare const __APP__: boolean;
declare const __API_ORIGIN__: string;

export const isApp: boolean = typeof __APP__ !== 'undefined' && __APP__;

/** Where the server is: '' on the website (the same address). */
const API = isApp ? __API_ORIGIN__ : '';
export const apiUrl = (path: string): string => API + path;
