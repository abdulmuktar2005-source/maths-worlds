// Run with `npm test`. Checks the tally, graph and chance rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rng, starsFor } from '../src/rand.js';
import { makeTallyRound, tallyMarks, scatter } from '../src/tally.js';
import { makeGraphRounds, wrongColumns, MAX } from '../src/graphs.js';
import { makeChanceRounds, judge, outcome } from '../src/chance.js';

test('tally marks bundle in fives', () => {
  assert.deepEqual(tallyMarks(4), { fives: 0, ones: 4 });
  assert.deepEqual(tallyMarks(5), { fives: 1, ones: 0 });
  assert.deepEqual(tallyMarks(13), { fives: 2, ones: 3 });
});

test('tally rounds: answers are right and stay within 20', () => {
  for (let seed = 1; seed < 300; seed++) {
    const r = rng(seed);
    for (let i = 0; i < 6; i++) {
      const rd = makeTallyRound(i, r);
      const c = rd.targets.map((k) => rd.counts[k]);
      const expect = i <= 1 ? c[0] : i === 2 || i === 4 ? c.reduce((a, b) => a + b) : c[0] - c[1];
      assert.equal(rd.q.answer, expect, `round ${i}`);
      assert.ok(rd.q.answer >= 1 && rd.q.answer <= 20);
      for (const k of Object.keys(rd.distract)) assert.ok(!rd.targets.includes(k), 'distractors are not counted');
    }
  }
});

test('scatter keeps objects apart', () => {
  const pts = scatter(rng(3), { ball: 9, cone: 9, crate: 3 });
  assert.equal(pts.length, 21);
  let close = 0;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) if (Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z) < 0.8) close++;
  assert.equal(close, 0);
});

test('graph rounds: values fit the graph and answers add up', () => {
  for (let seed = 1; seed < 300; seed++) {
    const rounds = makeGraphRounds(rng(seed));
    assert.deepEqual(rounds.map((x) => x.kind), ['block', 'block', 'build', 'picto', 'picto', 'block']);
    for (const rd of rounds) {
      for (const v of rd.data) assert.ok(v >= 1 && v <= MAX);
      if (rd.q.answer !== null) assert.ok(rd.q.answer >= 1 && rd.q.answer <= 20, `${rd.q.text} = ${rd.q.answer}`);
    }
    const tot = rounds[4];
    assert.equal(tot.q.answer, tot.data.reduce((a, b) => a + b));
  }
  assert.deepEqual(wrongColumns([1, 2, 3, 4], [1, 2, 5, 4]), [2]);
});

test('chance words', () => {
  assert.equal(judge(4, 4), 'will');
  assert.equal(judge(0, 4), 'wont');
  assert.equal(judge(1, 4), 'might');
});

test('chance rounds: each word twice and the counting agrees', () => {
  for (let seed = 1; seed < 300; seed++) {
    const r = rng(seed);
    const rounds = makeChanceRounds(r);
    for (const w of ['will', 'might', 'wont']) assert.equal(rounds.filter((x) => x.answer === w).length, 2);
    for (const rd of rounds) {
      if (rd.kind === 'spinner') assert.equal(judge(rd.nums.filter(rd.test).length, rd.nums.length), rd.answer);
      else assert.equal(judge(rd.fav, rd.total), rd.answer);
      // A "will" outcome always fits; a "will not" never does.
      for (let k = 0; k < 10; k++) {
        const o = outcome(r, rd);
        const fits = rd.kind === 'spinner' ? rd.test(rd.nums[o]) : o === rd.colour;
        if (rd.answer === 'will') assert.ok(fits);
        if (rd.answer === 'wont') assert.ok(!fits);
      }
    }
    assert.ok(rounds[2].num && rounds[3].num, 'number questions in rounds 3 and 4');
    assert.equal(rounds[3].num.answer, rounds[3].total, 'balls in the box');
    assert.ok(rounds[2].num.answer >= 1);
  }
});

test('stars', () => {
  assert.equal(starsFor(6, 6), 3);
  assert.equal(starsFor(4, 6), 2);
  assert.equal(starsFor(2, 6), 1);
});
