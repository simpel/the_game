// The app's lasting storage. The system may clear a web view's localStorage when space runs low, so everything in it is
// also kept in the device's own preferences, and put back when the app starts.
import { Preferences } from '@capacitor/preferences';

/** Fills localStorage with what is missing from it, then keeps the copy up to date. */
export async function restore(): Promise<void> {
  const { keys } = await Preferences.keys();
  for (const key of keys) {
    if (localStorage.getItem(key) != null) continue;
    const { value } = await Preferences.get({ key });
    if (value != null) localStorage.setItem(key, value);
  }
  const { mirror } = await import('../core/storage');
  mirror.set = (key, value) => void Preferences.set({ key, value });
  mirror.remove = (key) => void Preferences.remove({ key });
}
