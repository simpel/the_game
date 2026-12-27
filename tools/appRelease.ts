// The first step of apps-release.yml: is this commit fit for the stores, and under which version and build. Stops on what
// can't be put right afterwards, and warns of what would simply be missing from the app.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOOGLE_IOS, GOOGLE_WEB } from '../src/auth/signInIds.ts';
import { ANDROID_GAMES } from '../src/platform/gamesSetup.ts';
import { STORE_BUILD } from '../src/platform/minNative.ts';
import { ANDROID_PUSH } from '../src/platform/pushSetup.ts';
import { UPDATE_KEY } from '../src/platform/updateKey.ts';

const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
const problems: string[] = [];
if (!UPDATE_KEY) problems.push('No update key: this app could never update over the air (pnpm app:key, docs/mobile.md)');
const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : '';
if (tag !== `v${version}`) problems.push(`Run this on the release tag v${version}, not on ${process.env.GITHUB_REF_NAME ?? 'a branch'}: the app then has the website's rules`);

if (!GOOGLE_WEB) console.log('::warning::No Google sign-in in this app (docs/sign-in.md)');
else if (!GOOGLE_IOS) console.log('::warning::No Google sign-in in the iPhone app (docs/sign-in.md)');
if (!ANDROID_PUSH) console.log('::warning::No notifications in the Android app (docs/push.md)');
if (!ANDROID_GAMES.board) console.log('::warning::No Play Games in the Android app (docs/games.md)');
for (const p of problems) console.log(`::error::${p}`);
if (problems.length) process.exit(1);

console.log(`Road ${version}, build ${STORE_BUILD}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\nbuild=${STORE_BUILD}\n`);
