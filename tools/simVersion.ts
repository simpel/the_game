// The game rules' version: a hash of every file the simulation runs (src/sim/version.ts explains why).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SIM_DIRS = ['core', 'config', 'geometry', 'world', 'towers', 'enemies', 'sim'];
const NOT_SIM = new Set(['core/storage.ts', 'core/history.ts']); // device storage, not rules

export function simVersion(root = join(import.meta.dirname, '..', 'src')): string {
  const files: string[] = [];
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts')) files.push(p);
    }
  };
  for (const d of SIM_DIRS) walk(join(root, d));
  const h = createHash('sha256');
  for (const f of files) {
    const rel = relative(root, f).replaceAll('\\', '/');
    if (NOT_SIM.has(rel)) continue;
    h.update(rel).update('\0').update(readFileSync(f)).update('\0');
  }
  return h.digest('hex').slice(0, 12);
}
