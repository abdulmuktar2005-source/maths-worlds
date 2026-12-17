// Run with `npm test`. Checks the turn maths, the grid runner and the corner rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turn, turnsThatReach, phiOf, makeTurnRound, rng, starsFor, TURNS } from '../src/turns.js';
import { PUZZLES, run, solve, parse } from '../src/grid.js';
import { classify, makeCornerRounds, arms } from '../src/corners.js';

test('quarter, half and whole turns', () => {
  assert.equal(turn(0, 1), 1, 'N + quarter clockwise = E');
  assert.equal(turn(0, -1), 3, 'N + quarter anticlockwise = W');
  assert.equal(turn(1, 2), 3, 'E + half = W');
  assert.equal(turn(2, 4), 2, 'whole turn ends where it started');
  assert.equal(turn(3, 1), 0, 'W + quarter clockwise wraps to N');
});

test('clockwise makes the floor angle smaller (seen from above)', () => {
  for (let d = 0; d < 4; d++) {
    const diff = phiOf(turn(d, 1)) - phiOf(d);
    assert.ok(Math.abs(Math.sin(diff) + 1) < 1e-9, 'a clockwise quarter is -90°');
  }
});

test('exactly one card reaches each target', () => {
  for (let f = 0; f < 4; f++) for (let t = 0; t < 4; t++) assert.equal(turnsThatReach(f, t).length, 1);
});

test('turn rounds always have the answer among the options', () => {
  const r = rng(7);
  for (let n = 0; n < 200; n++) {
    let facing = n % 4;
    for (let i = 0; i < 6; i++) {
      const q = makeTurnRound(i, r, facing);
      if (q.kind === 'which') {
        assert.ok(q.options.includes(q.answer));
        assert.equal(turnsThatReach(q.from, q.target, q.options).length, 1, 'one right card');
      } else {
        assert.equal(turn(q.from, TURNS[q.turnId].quarters), q.target);
      }
      facing = q.target;
    }
  }
});

test('stars', () => {
  assert.equal(starsFor(6, 6), 3);
  assert.equal(starsFor(4, 6), 2);
  assert.equal(starsFor(1, 6), 1);
});

test('every treasure puzzle can be solved within its card limit', () => {
  for (const [i, p] of PUZZLES.entries()) {
    const s = solve(p);
    assert.ok(s, `puzzle ${i + 1} solvable`);
    assert.ok(s.length <= p.max, `puzzle ${i + 1}: ${s.join('')} fits in ${p.max}`);
    assert.equal(run(p, s).result, 'goal');
  }
});

test('the runner reports bumps and short programs', () => {
  const p = parse({ map: ['G#', '.S'], facing: 0, cards: ['F', 'R', 'L'], max: 4 });
  assert.equal(run(p, ['F']).result, 'bump');
  assert.equal(run(p, ['L']).result, 'short');
  assert.equal(run(p, ['L', 'F', 'R', 'F']).result, 'goal');
  assert.equal(run(p, ['R', 'F']).result, 'bump', 'off the edge');
});

test('corner rounds: each answer twice, angles match their answer', () => {
  for (let seed = 1; seed < 100; seed++) {
    const rounds = makeCornerRounds(rng(seed));
    assert.equal(rounds.length, 6);
    for (const k of ['right', 'smaller', 'bigger']) assert.equal(rounds.filter((q) => q.kind === k).length, 2);
    for (const q of rounds) {
      assert.equal(classify(q.deg), q.kind);
      assert.ok(q.deg >= 20 && q.deg <= 160, 'angle stays drawable');
    }
  }
});

test('arms of a right angle are perpendicular, whatever the tilt', () => {
  for (const tilt of [0, 20, 55, -35]) {
    const [a, b] = arms(90, tilt);
    assert.ok(Math.abs(a[0] * b[0] + a[1] * b[1]) < 1e-9);
  }
});
