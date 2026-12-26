// Where the app's bundle starts (vite.app.config.ts): what the device kept is put back first, since the game reads
// it as its modules load.
import { restore } from './platform/deviceStore';

void restore().finally(() => import('./platform/main'));
