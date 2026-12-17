// Level 1, Count & Tally: count real things in the park, record them as tally marks, then
// answer a question with a number.
//
// LESSON (record, then answer): Cambridge Stage 2 asks children to record and organise data
// in lists and tables, then use it to answer questions. Tapping each object adds one tally
// mark, bundled in fives (four lines and a gate), so the final count is read from the chart,
// not guessed from the scene.
import { int, pick, shuffle, twoDifferent } from './rand.js';

export const KINDS = {
  ball: { one: 'ball', many: 'balls' },
  cone: { one: 'cone', many: 'cones' },
  skate: { one: 'skateboard', many: 'skateboards' },
  crate: { one: 'crate', many: 'crates' },
};
const ALL = Object.keys(KINDS);

/** Tally marks for n: how many full gates of five, and the lines left over. */
export const tallyMarks = (n) => ({ fives: Math.floor(n / 5), ones: n % 5 });

/**
 * Six rounds that get harder:
 *   0 count one kind (4–6)            1 count one kind (7–10, needs a gate of five)
 *   2 two kinds: how many altogether?  3 two kinds: how many more?
 *   4 three kinds: how many altogether? 5 two kinds (6–10): how many fewer?
 * Every round has some "distractor" objects that should not be counted.
 */
export function makeTallyRound(i, r) {
  const kinds = shuffle(r, ALL);
  const counts = {};
  let targets, q;
  const K = (k, n) => (n === 1 ? KINDS[k].one : KINDS[k].many);
  if (i <= 1) {
    targets = [kinds[0]];
    counts[kinds[0]] = i === 0 ? int(r, 4, 6) : int(r, 7, 10);
    q = { text: `How many ${K(kinds[0])}?`, answer: counts[kinds[0]] };
  } else if (i === 2) {
    targets = [kinds[0], kinds[1]];
    counts[kinds[0]] = int(r, 3, 7);
    counts[kinds[1]] = int(r, 3, 7);
    q = { text: `How many ${K(kinds[0])} and ${K(kinds[1])} altogether?`, answer: counts[kinds[0]] + counts[kinds[1]] };
  } else if (i === 3 || i === 5) {
    targets = [kinds[0], kinds[1]];
    const [hi, lo] = i === 3 ? twoDifferent(r, 3, 9) : twoDifferent(r, 6, 10);
    counts[kinds[0]] = hi;
    counts[kinds[1]] = lo;
    q = i === 3
      ? { text: `How many more ${K(kinds[0])} than ${K(kinds[1])}?`, answer: hi - lo }
      : { text: `How many fewer ${K(kinds[1])} than ${K(kinds[0])}?`, answer: hi - lo };
  } else {
    targets = [kinds[0], kinds[1], kinds[2]];
    for (const k of targets) counts[k] = int(r, 2, 6);
    q = { text: `How many ${K(kinds[0])}, ${K(kinds[1])} and ${K(kinds[2])} altogether?`, answer: targets.reduce((s, k) => s + counts[k], 0) };
  }
  // Distractors: a few objects of a kind we are not counting.
  const spare = kinds.filter((k) => !targets.includes(k));
  const distract = spare.length ? { [pick(r, spare)]: int(r, 2, 3) } : {};
  q.say = `${q.text.replace('?', '')}?`;
  return { targets, counts, distract, q };
}

/** Place objects on the grass without overlaps. Returns [{kind, x, z}]. */
export function scatter(r, groups, { w = 9, d = 4.6, minD = 1.05 } = {}) {
  const items = [];
  for (const [kind, n] of Object.entries(groups)) for (let k = 0; k < n; k++) items.push(kind);
  const out = [];
  for (const kind of shuffle(r, items)) {
    let best = null, bestD = -1;
    for (let t = 0; t < 60; t++) {
      const x = (r() - 0.5) * w, z = (r() - 0.5) * d;
      const dmin = Math.min(Infinity, ...out.map((o) => Math.hypot(o.x - x, o.z - z)));
      if (dmin >= minD) { best = { x, z }; break; }
      if (dmin > bestD) { bestD = dmin; best = { x, z }; }
    }
    out.push({ kind, ...best });
  }
  return out;
}
