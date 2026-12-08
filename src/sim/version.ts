// Which game rules a run was played under: a hash of the simulation's source (vite.config.ts), so the
// verifier only replays runs from the same rules it has. Any change to sim code is a new version.
declare const __SIM_VERSION__: string;
export const SIM_VERSION: string = typeof __SIM_VERSION__ === 'string' ? __SIM_VERSION__ : 'dev';
