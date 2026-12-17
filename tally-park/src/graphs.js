// Level 2, Graph Garden: read and build block graphs and pictograms of a class vote.
//
// LESSON (one block, one child): at Stage 2 every block or picture stands for one child. A
// block graph is read against the number scale beside it; a pictogram is read by counting
// pictures. Questions ask for a value, a difference ("how many more") or a total.
import { int, pick, shuffle, twoDifferent } from './rand.js';

export const CATS = [
  { key: 'tramp', name: 'trampoline' },
  { key: 'hoop', name: 'basketball' },
  { key: 'skate', name: 'skateboard' },
  { key: 'horse', name: 'spring horse' },
];
export const MAX = 9;

/** Four vote counts. `lo..hi` each; `distinct` makes every column a different height. */
function votes(r, lo, hi, distinct = true) {
  if (!distinct) return CATS.map(() => int(r, lo, hi));
  const pool = shuffle(r, Array.from({ length: hi - lo + 1 }, (_, k) => lo + k));
  return pool.slice(0, CATS.length);
}

/**
 * Six rounds:
 *   0 block graph: read one value        1 block graph: how many more?
 *   2 build a block graph from a table   3 pictogram: read one value
 *   4 pictogram: how many altogether?    5 block graph: how many fewer?
 */
export function makeGraphRounds(r) {
  const rounds = [];
  const idx = () => shuffle(r, [0, 1, 2, 3]);
  {
    const data = votes(r, 1, MAX), [a] = idx();
    rounds.push({ kind: 'block', data, focus: [a], q: { text: `How many children chose ${CATS[a].name}?`, answer: data[a] } });
  }
  {
    const data = votes(r, 1, MAX), [a, b] = idx();
    const [hi, lo] = data[a] > data[b] ? [a, b] : [b, a];
    rounds.push({ kind: 'block', data, focus: [hi, lo], q: { text: `How many more chose ${CATS[hi].name} than ${CATS[lo].name}?`, answer: data[hi] - data[lo] } });
  }
  rounds.push({ kind: 'build', data: votes(r, 1, 7, false), q: { text: 'Build the block graph!', answer: null } });
  {
    const data = votes(r, 1, 7), [a] = idx();
    rounds.push({ kind: 'picto', data, focus: [a], q: { text: `How many children chose ${CATS[a].name}?`, answer: data[a] } });
  }
  {
    const data = votes(r, 1, 5, false);
    rounds.push({ kind: 'picto', data, focus: [0, 1, 2, 3], q: { text: 'How many children voted altogether?', answer: data.reduce((s, v) => s + v, 0) } });
  }
  {
    const data = votes(r, 1, MAX), [a, b] = idx();
    const [hi, lo] = data[a] > data[b] ? [a, b] : [b, a];
    rounds.push({ kind: 'block', data, focus: [lo, hi], q: { text: `How many fewer chose ${CATS[lo].name} than ${CATS[hi].name}?`, answer: data[hi] - data[lo] } });
  }
  for (const rd of rounds) rd.q.say = rd.q.text;
  return rounds;
}

/** Does a built graph match the table? Returns the indices of wrong columns. */
export const wrongColumns = (built, data) => data.flatMap((v, i) => (built[i] === v ? [] : [i]));

export { twoDifferent, pick };
