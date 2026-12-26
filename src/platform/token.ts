// The app's session. Its pages live at another address than the server, so it has no cookies there: Better Auth hands
// it a token instead (the bearer plugin), kept on the device and sent with every call. The website never has one.
import { store } from '../core/storage';

const KEY = 'authToken';

export const token = {
  get: (): string => store.getItem(KEY) ?? '',
  set: (t: string): void => store.setItem(KEY, t),
  clear: (): void => store.removeItem(KEY),
};
