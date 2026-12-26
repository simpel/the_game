// Where the app's bundle starts (vite.app.config.ts): what the device kept is put back first, since the game reads
// it as its modules load, and the phone's own ways take over from the website's.
import { restore } from './platform/deviceStore';
import { installNative } from './platform/native';

installNative();
void restore().finally(() => import('./platform/main'));
