// `pnpm app:key`, once: the key pair that signs over-the-air updates. The public half goes into
// src/platform/updateKey.ts (commit it); the private half into app-signing.local (gitignored), for you to hand to
// GitHub and then keep somewhere safe.
import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const pub = join(root, 'src', 'platform', 'updateKey.ts');
const priv = join(root, 'app-signing.local');
const source = readFileSync(pub, 'utf8');
if (!source.includes("UPDATE_KEY = ''") || existsSync(priv)) {
  console.error('There is a key already. Apps built with it only take updates signed with it: to replace it anyway, empty UPDATE_KEY in src/platform/updateKey.ts and move app-signing.local away.');
  process.exit(1);
}
const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 }); // 2048: what the iOS side reads
writeFileSync(priv, privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64'), { mode: 0o600 });
writeFileSync(pub, source.replace("UPDATE_KEY = ''", `UPDATE_KEY = '${publicKey.export({ type: 'spki', format: 'der' }).toString('base64')}'`));
console.log(`Public half: src/platform/updateKey.ts (commit it).
Private half: app-signing.local (never commit it). Now:
  gh secret set APP_SIGNING_KEY < app-signing.local
Then keep a copy in your password manager and delete the file.`);
