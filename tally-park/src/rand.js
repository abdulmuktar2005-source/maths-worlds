// Small seeded random helpers, so tests (and replays) are repeatable.
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export function shuffle(r, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Two different whole numbers in [lo, hi], larger first. */
export function twoDifferent(r, lo, hi) {
  const a = int(r, lo, hi);
  let b = int(r, lo, hi - 1);
  if (b >= a) b++;
  return a > b ? [a, b] : [b, a];
}
/** Stars for a level: 3 for every round right first time, 2 for most, 1 for finishing. */
export const starsFor = (firstTry, rounds) => (firstTry >= rounds ? 3 : firstTry >= rounds - 2 ? 2 : 1);
