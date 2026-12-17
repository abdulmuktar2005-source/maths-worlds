// Turns: the maths behind Turn Lab (Level 1). No three.js here, so it is easy to test.
//
// LESSON (an angle is a turn): Cambridge Stage 2 introduces angles as "how much something
// turns". A quarter turn, a half turn and a whole turn are the first angles a child meets.
// We store directions as whole numbers 0..3 (N, E, S, W) and a turn as a number of quarters:
// +1 is a quarter turn clockwise, -1 a quarter turn anticlockwise, 2 a half turn, 4 a whole
// turn. Turning is then just adding, wrapped round with "mod 4".

export const DIRS = ['N', 'E', 'S', 'W'];

/** The turn cards a child can pick. `quarters` > 0 means clockwise. */
export const TURNS = {
  'q-cw': { quarters: 1, name: 'Quarter turn', way: 'clockwise', say: 'a quarter turn clockwise' },
  'q-acw': { quarters: -1, name: 'Quarter turn', way: 'anticlockwise', say: 'a quarter turn anticlockwise' },
  half: { quarters: 2, name: 'Half turn', way: '', say: 'a half turn' },
  whole: { quarters: 4, name: 'Whole turn', way: '', say: 'a whole turn' },
};

/** Which way you face after turning `quarters` from `facing`. */
export const turn = (facing, quarters) => (((facing + quarters) % 4) + 4) % 4;

/** Turn cards that take you from one direction to another. */
export const turnsThatReach = (from, to, ids = Object.keys(TURNS)) =>
  ids.filter((id) => turn(from, TURNS[id].quarters) === to);

/** Angle of a direction in the floor plane, radians, measured anticlockwise from +x (East).
 *  N = 90°, E = 0°, S = -90°, W = 180°. A clockwise turn makes this smaller. */
export const phiOf = (d) => Math.PI / 2 - (d * Math.PI) / 2;

/** Small seeded random generator, so tests (and replays) are repeatable. */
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
export const pick = (r, list) => list[Math.floor(r() * list.length)];
export function shuffle(r, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Six rounds that get harder:
 *   0 which turn? (quarters only)      1 where will you face? (quarter)
 *   2 which turn? (adds half)          3 where will you face? (half)
 *   4 which turn? (all four cards)     5 where will you face? (any turn)
 * "which": the child picks the turn that makes the hero face the target toy.
 * "where": the child is told the turn and picks the toy the hero will face.
 */
export function makeTurnRound(i, r, facing) {
  const pools = [
    ['q-cw', 'q-acw'],
    ['q-cw', 'q-acw'],
    ['q-cw', 'q-acw', 'half'],
    ['half'],
    ['q-cw', 'q-acw', 'half', 'whole'],
    ['q-cw', 'q-acw', 'half', 'whole'],
  ];
  const k = Math.min(i, pools.length - 1);
  const answer = pick(r, pools[k]);
  const target = turn(facing, TURNS[answer].quarters);
  if (k % 2 === 0) {
    const options = k === 0 ? ['q-cw', 'q-acw'] : k === 2 ? ['q-cw', 'q-acw', 'half'] : ['q-cw', 'q-acw', 'half', 'whole'];
    return { kind: 'which', from: facing, target, answer, options };
  }
  return { kind: 'where', from: facing, target, turnId: answer, options: [0, 1, 2, 3] };
}

/** Stars for a level: 3 for every round right first time, 2 for most, 1 for finishing. */
export const starsFor = (firstTry, rounds) => (firstTry >= rounds ? 3 : firstTry >= rounds - 2 ? 2 : 1);
