// SVG pictures: tally marks, the three chance words, and the level covers.
import { tallyMarks } from './tally.js';

const INK = '#1d3046';

/** Tally marks for n: gates of five (four lines and a slash), then single lines. */
export function tallySvg(n) {
  const { fives, ones } = tallyMarks(n);
  const gap = 8, gate = 4 * gap + 10;
  const w = Math.max(10, fives * gate + ones * gap + 6);
  let s = '';
  let x = 4;
  for (let f = 0; f < fives; f++) {
    for (let k = 0; k < 4; k++) s += `<line x1="${x + k * gap}" y1="5" x2="${x + k * gap}" y2="29"/>`;
    s += `<line x1="${x - 4}" y1="25" x2="${x + 3 * gap + 4}" y2="9" stroke="#ff4d6d"/>`;
    x += gate;
  }
  for (let k = 0; k < ones; k++) s += `<line x1="${x + k * gap}" y1="5" x2="${x + k * gap}" y2="29"/>`;
  return `<svg class="marks" viewBox="0 0 ${w} 34" width="${w}" xmlns="http://www.w3.org/2000/svg"><g stroke="${INK}" stroke-width="3.5" stroke-linecap="round">${s}</g></svg>`;
}

export const chanceIcon = {
  will: `<svg viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="32" r="28" fill="#2fbf71"/><path d="M26 33l10 10 19-21" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  might: `<svg viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="32" r="28" fill="#ffd23c"/><path d="M31 25a9 9 0 1 1 13 8c-3 2-4 3-4 7" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round"/><circle cx="40" cy="50" r="4.5" fill="${INK}"/></svg>`,
  wont: `<svg viewBox="0 0 80 64" xmlns="http://www.w3.org/2000/svg"><circle cx="40" cy="32" r="28" fill="#ff4d6d"/><path d="M29 21l22 22M51 21L29 43" stroke="#fff" stroke-width="8" stroke-linecap="round"/></svg>`,
};

export const levelPics = {
  count: () => `<svg viewBox="0 0 100 64" xmlns="http://www.w3.org/2000/svg"><g stroke="${INK}" stroke-width="5" stroke-linecap="round">
    <line x1="18" y1="12" x2="18" y2="52"/><line x1="30" y1="12" x2="30" y2="52"/><line x1="42" y1="12" x2="42" y2="52"/><line x1="54" y1="12" x2="54" y2="52"/>
    <line x1="10" y1="46" x2="62" y2="18" stroke="#ff4d6d"/><line x1="76" y1="12" x2="76" y2="52"/><line x1="88" y1="12" x2="88" y2="52"/></g></svg>`,
  graph: () => `<svg viewBox="0 0 100 64" xmlns="http://www.w3.org/2000/svg">
    <path d="M10 6V56H94" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    ${[[20, 3, '#2fbf71'], [40, 6, '#3d8bff'], [60, 2, '#ff8a1f'], [80, 5, '#ff4d6d']].map(([x, n, c]) => Array.from({ length: n }, (_, k) => `<rect x="${x - 7}" y="${48 - k * 8}" width="14" height="7" rx="2" fill="${c}"/>`).join('')).join('')}
  </svg>`,
  chance: () => `<svg viewBox="0 0 100 64" xmlns="http://www.w3.org/2000/svg">
    ${[0, 1, 2, 3].map((k) => { const a0 = (k * Math.PI) / 2 - Math.PI / 2, a1 = a0 + Math.PI / 2; const c = ['#ff4d6d', '#ffd23c', '#3d8bff', '#2fbf71'][k];
      return `<path d="M50 34L${50 + 26 * Math.cos(a0)} ${34 + 26 * Math.sin(a0)}A26 26 0 0 1 ${50 + 26 * Math.cos(a1)} ${34 + 26 * Math.sin(a1)}Z" fill="${c}" stroke="#fff" stroke-width="2"/>`; }).join('')}
    <circle cx="50" cy="34" r="5" fill="${INK}"/><path d="M44 2h12l-6 9z" fill="${INK}"/>
  </svg>`,
};
