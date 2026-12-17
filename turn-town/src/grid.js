// Treasure Path (Level 2): run a list of move cards on a grid.
//
// LESSON (turns give directions): the hero only knows "go forward" and "turn". To reach the
// chest the child has to plan which quarter turns to make, and each turn is relative to where
// the hero is facing now, not to the screen. A breadth-first search finds the shortest list of
// cards, which powers the hint and proves every puzzle can be solved.
import { turn } from './turns.js';

// Grid steps for N, E, S, W. Rows grow towards the camera (south).
const STEP = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export const CARDS = {
  F: { name: 'Forward', quarters: 0 },
  R: { name: 'Quarter turn', way: 'clockwise', quarters: 1 },
  L: { name: 'Quarter turn', way: 'anticlockwise', quarters: -1 },
  U: { name: 'Half turn', way: '', quarters: 2 },
};

/** Turn an ascii map into a puzzle. '.' floor, '#' blocked, 'S' start, 'G' chest. */
export function parse({ map, facing, cards, max }) {
  const rows = map.length, cols = map[0].length;
  const blocked = new Set();
  let start = null, goal = null;
  map.forEach((line, y) => [...line].forEach((ch, x) => {
    if (ch === '#') blocked.add(`${x},${y}`);
    if (ch === 'S') start = { x, y };
    if (ch === 'G') goal = { x, y };
  }));
  return { cols, rows, blocked, start: { ...start, f: facing }, goal, cards, max };
}

export const PUZZLES = [
  { map: ['.....', '..G..', '.....', '..S..', '.....'], facing: 0, cards: ['F', 'R', 'L'], max: 6 },
  { map: ['.....', '...G.', '.....', '.S...', '.....'], facing: 0, cards: ['F', 'R', 'L'], max: 6 },
  { map: ['..G..', '..#..', '..S..', '.....'], facing: 0, cards: ['F', 'R', 'L'], max: 8 },
  { map: ['#...G', '#.##.', 'S....'], facing: 2, cards: ['F', 'R', 'L'], max: 8 },
  { map: ['..G..', '.....', '..S..', '..#..'], facing: 2, cards: ['F', 'R', 'L', 'U'], max: 6 },
  { map: ['G..#.', '##.#.', 'S....'], facing: 0, cards: ['F', 'R', 'L', 'U'], max: 10 },
].map(parse);

const free = (p, x, y) => x >= 0 && y >= 0 && x < p.cols && y < p.rows && !p.blocked.has(`${x},${y}`);

/**
 * Play the cards. Returns every state the hero passes through and how it ended:
 * 'goal' (reached the chest; later cards are ignored), 'bump' (walked into something),
 * or 'short' (cards ran out before the chest).
 */
export function run(p, cmds) {
  let s = { ...p.start };
  const states = [{ ...s, cmd: null }];
  for (let i = 0; i < cmds.length; i++) {
    const c = cmds[i];
    if (c === 'F') {
      const [dx, dy] = STEP[s.f];
      const nx = s.x + dx, ny = s.y + dy;
      if (!free(p, nx, ny)) {
        states.push({ ...s, cmd: c, bump: { x: nx, y: ny } });
        return { states, result: 'bump', at: i };
      }
      s = { ...s, x: nx, y: ny };
    } else {
      s = { ...s, f: turn(s.f, CARDS[c].quarters) };
    }
    states.push({ ...s, cmd: c });
    if (s.x === p.goal.x && s.y === p.goal.y) return { states, result: 'goal', at: i };
  }
  return { states, result: 'short', at: cmds.length };
}

/** Shortest list of cards that reaches the chest (breadth-first search), or null. */
export function solve(p) {
  const key = (s) => `${s.x},${s.y},${s.f}`;
  const seen = new Set([key(p.start)]);
  let frontier = [{ s: p.start, path: [] }];
  while (frontier.length) {
    const next = [];
    for (const { s, path } of frontier) {
      for (const c of p.cards) {
        const r = run({ ...p, start: s }, [c]);
        if (r.result === 'bump') continue;
        const n = r.states.at(-1);
        if (r.result === 'goal') return [...path, c];
        const k = key(n);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push({ s: { x: n.x, y: n.y, f: n.f }, path: [...path, c] });
      }
    }
    frontier = next;
  }
  return null;
}
