// A small seeded generator (mulberry32). The engine keeps its state in the match, so a battle replays exactly.

export function nextRandom(holder: { rng: number }): number {
  let t = (holder.rng += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A generator of its own, for building maps. */
export function makeRandom(seed: number): () => number {
  const holder = { rng: seed | 0 };
  return () => nextRandom(holder);
}
