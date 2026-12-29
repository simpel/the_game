// The first step of testflight.yml: is this commit fit for the App Store, and under which version and build. Stops on what
// can't be put right afterwards, and warns of what would simply be missing from the app.
import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const { version } = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')) as { version: string };
const problems: string[] = [];
const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : '';
if (tag !== `v${version}`) problems.push(`Run this on the release tag v${version}, not on ${process.env.GITHUB_REF_NAME ?? 'a branch'}: the app then has the website's rules`);

for (const p of problems) console.log(`::error::${p}`);
if (problems.length) process.exit(1);

// Apple takes a build number once: the run and its attempt make each one new. It starts with 3: builds from when the app
// updated itself began with 1 and 2
const build = `3.${process.env.GITHUB_RUN_NUMBER ?? 0}.${process.env.GITHUB_RUN_ATTEMPT ?? 0}`;
console.log(`Road ${version}, build ${build}`);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\nbuild=${build}\n`);
