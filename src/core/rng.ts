// Seeded randomness: the same seed gives the same road and the same waves, so runs are comparable.
// Cosmetic randomness (sparks, shards, sound) keeps Math.random: it never changes the game.

/** mulberry32: a small, fast PRNG; returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The run's seed: `?seed=` in the URL replays a run, otherwise a fresh one. */
export function pickSeed(): number {
  const fromUrl = typeof location === 'undefined' ? 0 : Number(new URLSearchParams(location.search).get('seed'));
  return Number.isInteger(fromUrl) && fromUrl > 0 ? fromUrl : 1 + ((Math.random() * 999_999) | 0);
}

/** Separate streams per concern, so growing the road doesn't shift which enemies come next. */
export const streams = (seed: number) => ({
  road: mulberry32(seed * 2654435761),
  waves: mulberry32(seed * 40503 + 17),
});
