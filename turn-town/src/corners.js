// Corner Check (Level 3): is this angle a right angle, smaller, or bigger?
//
// LESSON (the right-angle checker): in class, children fold a scrap of paper twice to make a
// square corner and hold it against an angle. If the second arm lies along the paper's edge it
// is a right angle; if it hides under the paper the angle is smaller; if it sticks out past
// the paper it is bigger. The game's drone does exactly that after every answer.
import { shuffle, pick } from './turns.js';

export const KINDS = ['right', 'smaller', 'bigger'];
export const THEMES = ['clock', 'pencils', 'pizza', 'straws'];

export function classify(deg) {
  if (Math.abs(deg - 90) < 1) return 'right';
  return deg < 90 ? 'smaller' : 'bigger';
}

/**
 * Six rounds: each answer comes up twice, in a shuffled order. The angles move closer to 90°
 * as the level goes on, and from round 3 the whole angle is tilted so a right angle is not
 * always sitting square to the screen.
 */
export function makeCornerRounds(r) {
  const answers = shuffle(r, [...KINDS, ...KINDS]);
  const themes = shuffle(r, THEMES);
  return answers.map((kind, i) => {
    const gap = i < 2 ? 50 : i < 4 ? 35 : 22;          // how far from 90°
    const jitter = Math.round(r() * 10);
    const deg = kind === 'right' ? 90 : kind === 'smaller' ? 90 - gap - jitter : 90 + gap + jitter;
    const tilt = i < 3 ? 0 : pick(r, [-35, -20, 20, 35, 55]);
    return { kind, deg, tilt, theme: themes[i % themes.length] };
  });
}

/** Unit vectors of the two arms in the board's plane (x right, y up), degrees in. */
export function arms(deg, tilt) {
  const a = (tilt * Math.PI) / 180, b = ((tilt + deg) * Math.PI) / 180;
  return [[Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]];
}
