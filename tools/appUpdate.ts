// Puts the apps' bundle (`pnpm build:app`) where the website serves it: public/app/<bundle>.zip and update.json, signed
// so the apps can tell it is ours. Runs in the image build, before `pnpm build` (Dockerfile). The key is
// APP_SIGNING_KEY or the image build's secret (`pnpm app:key` makes one); without it nothing is served, and the apps
// stay as they are.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, type Zippable } from 'fflate';
import { UPDATE_KEY } from '../src/platform/updateKey.ts';

const root = join(import.meta.dirname, '..');
const from = join(root, 'dist-app', 'client');
const to = join(root, 'public', 'app');
const SECRET = '/run/secrets/app_signing_key';

rmSync(to, { recursive: true, force: true });
const secret = (process.env.APP_SIGNING_KEY ?? (existsSync(SECRET) ? readFileSync(SECRET, 'utf8') : '')).trim();
if (!secret || !UPDATE_KEY) {
  console.log(`no app update: ${secret ? 'src/platform/updateKey.ts is empty' : 'no signing key'}`);
  process.exit(0);
}

const files: Zippable = {};
for (const e of readdirSync(from, { recursive: true, withFileTypes: true })) {
  if (!e.isFile()) continue;
  const path = join(e.parentPath, e.name);
  files[path.slice(from.length + 1).replaceAll('\\', '/')] = readFileSync(path);
}
const zip = zipSync(files, { level: 9, mtime: new Date(1980, 0, 1) });

const signature = sign('sha256', zip, createPrivateKey({ key: Buffer.from(secret, 'base64'), format: 'der', type: 'pkcs8' }));
const known = createPublicKey({ key: Buffer.from(UPDATE_KEY, 'base64'), format: 'der', type: 'spki' });
if (!verify('sha256', zip, known, signature)) throw new Error('APP_SIGNING_KEY is not the other half of src/platform/updateKey.ts');

const info = JSON.parse(readFileSync(join(from, 'bundle.json'), 'utf8')) as { bundle: string };
mkdirSync(to, { recursive: true });
writeFileSync(join(to, `${info.bundle}.zip`), zip);
writeFileSync(join(to, 'update.json'), JSON.stringify({ ...info, checksum: createHash('sha256').update(zip).digest('hex'), signature: signature.toString('base64') }));
console.log(`app update ${info.bundle}: ${Math.round(zip.length / 1024)} KB, signed`);
