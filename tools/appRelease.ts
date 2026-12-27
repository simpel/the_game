// The first step of testflight.yml: is this commit fit for the App Store, and under which version and build. Stops on what
// can't be put right afterwards, and warns of what would simply be missing from the app.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOOGLE_IOS, GOOGLE_WEB } from '../src/auth/signInIds.ts';
import { NATIVE } from '../src/platform/minNative.ts';
import { UPDATE_KEY } from '../src/platform/updateKey.ts';

const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
const problems: string[] = [];
if (!UPDATE_KEY) problems.push('No update key: this app could never update over the air (pnpm app:key, docs/mobile.md)');
const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : '';
if (tag !== `v${version}`) problems.push(`Run this on the release tag v${version}, not on ${process.env.GITHUB_REF_NAME ?? 'a branch'}: the app then has the website's rules`);

if (!GOOGLE_WEB || !GOOGLE_IOS) console.log('::warning::No Google sign-in in this app (docs/sign-in.md)');
for (const p of problems) console.log(`::error::${p}`);
if (problems.length) process.exit(1);

// Apple takes a build number once: the run and its attempt make each one new
const build = `${NATIVE}.${process.env.GITHUB_RUN_NUMBER ?? 0}.${process.env.GITHUB_RUN_ATTEMPT ?? 0}`;
console.log(`Road ${version}, build ${build}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\nbuild=${build}\n`);
