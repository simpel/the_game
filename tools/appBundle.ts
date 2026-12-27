// The last step of `pnpm build:app`: names the bundle after its contents (dist-app/client/bundle.json), so an app can
// tell whether the website has another one (src/platform/update.ts), and checks that MIN_NATIVE was thought about.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOOGLE_IOS, iosUrlScheme } from '../src/auth/signInIds.ts';
import { ANDROID_GAMES } from '../src/platform/gamesSetup.ts';
import { MIN_NATIVE, PLUGINS, STORE_BUILD } from '../src/platform/minNative.ts';
import { ANDROID_PUSH } from '../src/platform/pushSetup.ts';
import { simVersion } from './simVersion.ts';

const dir = join(import.meta.dirname, '..', 'dist-app', 'client');

if (MIN_NATIVE > STORE_BUILD) {
  console.error(`MIN_NATIVE is ${MIN_NATIVE}, but the next store build is only ${STORE_BUILD}: raise STORE_BUILD too (src/platform/minNative.ts)`);
  process.exit(1);
}

const { dependencies } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { dependencies: Record<string, string> };
const installed = Object.keys(dependencies).filter((n) => /^@capacitor|\/capacitor-/.test(n)).map((n) => `${n}@${dependencies[n]}`).sort();
if (installed.join() !== [...PLUGINS].sort().join()) {
  console.error(`The native plugins changed: see src/platform/minNative.ts (MIN_NATIVE is ${MIN_NATIVE}). package.json has:\n${installed.map((p) => `  '${p}',`).join('\n')}`);
  process.exit(1);
}

// Google's SDK crashes the iPhone app when it can't come back to it (the image build has no ios/)
const plist = join(import.meta.dirname, '..', 'ios', 'App', 'App', 'Info.plist');
if (GOOGLE_IOS && existsSync(plist) && !readFileSync(plist, 'utf8').includes(iosUrlScheme(GOOGLE_IOS))) {
  console.error(`ios/App/App/Info.plist needs the URL scheme ${iosUrlScheme(GOOGLE_IOS)} (docs/sign-in.md)`);
  process.exit(1);
}

// Google's push SDK crashes the Android app without its file
const android = join(import.meta.dirname, '..', 'android', 'app');
if (existsSync(android) && ANDROID_PUSH !== existsSync(join(android, 'google-services.json'))) {
  console.error('ANDROID_PUSH (src/platform/pushSetup.ts) must say whether android/app/google-services.json is there (docs/push.md)');
  process.exit(1);
}

// so does Play Games' without the game's number, and half set up it would offer what doesn't work
const gamesXml = join(android, 'src/main/res/values/games.xml');
if (existsSync(gamesXml)) {
  const ids = [/_project_id"[^>]*>\s*(\d*)/.exec(readFileSync(gamesXml, 'utf8'))![1], ANDROID_GAMES.board, ...Object.values(ANDROID_GAMES.feats)];
  if (ids.some(Boolean) && !ids.every(Boolean)) {
    console.error('Play Games is half set up: ANDROID_GAMES (src/platform/gamesSetup.ts) and android/app/src/main/res/values/games.xml need every ID (docs/games.md)');
    process.exit(1);
  }
}

// what the website serves to the apps (tools/appUpdate.ts) is not part of them
rmSync(join(dir, 'app'), { recursive: true, force: true });
// the page says when it was made; without that, the same source gives the same bundle
const page = join(dir, 'index.html');
writeFileSync(page, readFileSync(page, 'utf8').replace(/\bu:\d{13}\b/g, 'u:1700000000000'));

const hash = createHash('sha256');
for (const f of (readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name)).sort())) {
  if (f.endsWith('bundle.json')) continue;
  hash.update(f.slice(dir.length).replaceAll('\\', '/')).update('\0').update(readFileSync(f)).update('\0');
}
const info = { bundle: hash.digest('hex').slice(0, 16), sim: simVersion(), minNative: MIN_NATIVE };
writeFileSync(join(dir, 'bundle.json'), JSON.stringify(info));
console.log(`app bundle ${info.bundle}, rules ${info.sim}, store build ${info.minNative} or newer`);
