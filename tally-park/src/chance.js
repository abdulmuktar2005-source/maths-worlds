// Level 3, Chance Corner: will it happen, might it happen, or will it not happen?
//
// LESSON (count the chances): Cambridge Stage 2 uses the words "will happen", "might happen"
// and "will not happen". Here the answer comes from counting: if every section of the spinner
// (or every ball in the box) fits, it will happen; if none fits, it will not; if some do, it
// might. Then we really spin or draw, so children see a "might" go either way.
import { int, pick, shuffle } from './rand.js';

export const WORDS = { will: 'Will happen', might: 'Might happen', wont: 'Will not happen' };
export const COLOURS = { red: 0xff4d4d, yellow: 0xffd23c, blue: 0x3d8bff, green: 0x2fbf71 };

/** The chance word for `fav` ways out of `total`. */
export const judge = (fav, total) => (fav === total ? 'will' : fav === 0 ? 'wont' : 'might');

/** Spinner events: a description and a test for one section's number. */
const eventsFor = (nums) => {
  const min = Math.min(...nums), max = Math.max(...nums), out = [];
  for (let v = 1; v <= 9; v++) out.push({ text: `${v === 8 ? "an" : "a"} ${v}`, test: (n) => n === v });
  out.push({ text: `a number less than ${max + 1 + (max % 2)}`, test: (n) => n < max + 1 + (max % 2) });
  out.push({ text: `a number more than ${max}`, test: (n) => n > max });
  for (let k = min; k < max; k++) out.push({ text: `a number more than ${k}`, test: (n) => n > k });
  out.push({ text: 'an even number', test: (n) => n % 2 === 0 });
  out.push({ text: 'an odd number', test: (n) => n % 2 === 1 });
  return out;
};

function spinnerRound(r, want) {
  for (let t = 0; t < 200; t++) {
    const size = pick(r, [4, 4, 6]);
    const nums = want === 'will' && r() < 0.5
      ? Array.from({ length: size }, () => pick(r, [2, 4, 6, 8]))
      : Array.from({ length: size }, () => int(r, 1, 8));
    const ok = eventsFor(nums).filter((e) => judge(nums.filter(e.test).length, nums.length) === want);
    if (!ok.length) continue;
    const e = pick(r, ok);
    return { kind: 'spinner', nums, event: e.text, test: e.test, answer: want, fav: nums.filter(e.test).length };
  }
  throw new Error('no spinner round');
}

function dipRound(r, want) {
  const cols = shuffle(r, Object.keys(COLOURS));
  const box = {};
  if (want === 'will') box[cols[0]] = int(r, 3, 6);
  else { box[cols[0]] = int(r, 2, 5); box[cols[1]] = int(r, 1, 4); }
  const colour = want === 'wont' ? cols[2] : want === 'will' ? cols[0] : pick(r, [cols[0], cols[1]]);
  const total = Object.values(box).reduce((s, v) => s + v, 0);
  return { kind: 'dip', box, colour, event: `a ${colour} ball`, answer: want, fav: box[colour] ?? 0, total };
}

/**
 * Six rounds, each chance word twice, spinners and lucky dips mixed. Rounds 2 and 3 start
 * with a number question about the same spinner or box ("How many balls in the box?").
 */
export function makeChanceRounds(r) {
  const wants = shuffle(r, ['will', 'might', 'wont', 'will', 'might', 'wont']);
  return wants.map((want, i) => {
    const rd = i % 2 === 0 ? spinnerRound(r, want) : dipRound(r, want);
    if (i === 2 || i === 3) {
      if (rd.kind === 'dip') rd.num = { text: 'How many balls are in the box?', answer: rd.total };
      else {
        const v = pick(r, rd.nums);
        rd.num = { text: `How many parts show ${v === 8 ? "an" : "a"} ${v}?`, answer: rd.nums.filter((n) => n === v).length };
      }
    }
    return rd;
  });
}

/** One honest spin or draw: which section / ball comes out. */
export function outcome(r, rd) {
  if (rd.kind === 'spinner') return int(r, 0, rd.nums.length - 1);
  const balls = Object.entries(rd.box).flatMap(([c, n]) => Array(n).fill(c));
  return pick(r, balls);
}
