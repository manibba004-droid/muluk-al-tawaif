/** Mulberry32 PRNG. State lives inside GameState; never Math.random/Date.now. */
export interface RngHolder { rngState: number }
export function nextRandom(s: RngHolder): number {
  s.rngState = (s.rngState + 0x6d2b79f5) >>> 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function randInt(s: RngHolder, min: number, maxInclusive: number): number {
  return min + Math.floor(nextRandom(s) * (maxInclusive - min + 1));
}
export function seedFromString(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
