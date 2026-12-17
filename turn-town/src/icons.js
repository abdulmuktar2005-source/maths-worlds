// SVG pictures for the answer cards: turns, move cards, angle kinds and the level covers.
// Drawn in code so every card shows the idea, not just words.
const CW = '#ff8a1f', ACW = '#2d9bff', INK = '#22305a';

const pt = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];

/**
 * A turn as a slice of a circle: a quarter, half or whole, with an arrow showing which way.
 * SVG angles grow clockwise on screen, so clockwise is +, starting from 12 o'clock (-90°).
 */
export function turnIcon(quarters, { size = 100, mini = false } = {}) {
  const cw = quarters > 0, col = cw ? CW : ACW, sweep = Math.abs(quarters) * 90;
  const cx = 50, cy = 40, r = mini ? 26 : 30, a0 = -90, a1 = a0 + (cw ? sweep : -sweep);
  const id = `a${Math.random().toString(36).slice(2, 8)}`;
  let fill;
  if (sweep >= 360) fill = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}" fill-opacity="0.28"/>`;
  else {
    const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1);
    fill = `<path d="M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} ${cw ? 1 : 0} ${x1} ${y1}Z" fill="${col}" fill-opacity="0.28"/>`;
  }
  // Arrow arc just outside the slice; stop short so the head sits on the end.
  const ra = r + 6, e = a1 - (cw ? 14 : -14), s = a0 + (cw ? 4 : -4);
  const [sx, sy] = pt(cx, cy, ra, s), [ex, ey] = pt(cx, cy, ra, sweep >= 360 ? a0 + 330 : e);
  const big = Math.abs((sweep >= 360 ? 330 : sweep - 14) - 4) > 180 ? 1 : 0;
  const arc = `<path d="M${sx} ${sy}A${ra} ${ra} 0 ${big} ${cw ? 1 : 0} ${ex} ${ey}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round" marker-end="url(#${id})"/>`;
  const [ax, ay] = pt(cx, cy, r, a0), [bx, by] = sweep >= 360 ? [ax, ay] : pt(cx, cy, r, a1);
  return `<svg viewBox="0 0 100 80" width="${size}" xmlns="http://www.w3.org/2000/svg">
    <defs><marker id="${id}" viewBox="0 0 10 10" refX="4" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${col}"/></marker></defs>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#d5dcf0" stroke-width="2"/>
    ${fill}
    <line x1="${cx}" y1="${cy}" x2="${ax}" y2="${ay}" stroke="${INK}" stroke-width="4" stroke-linecap="round" opacity="0.35"/>
    <line x1="${cx}" y1="${cy}" x2="${bx}" y2="${by}" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="${cx}" cy="${cy}" r="5" fill="${INK}"/>
    ${arc}
  </svg>`;
}

/** A turn icon for the half/whole cards: clockwise by default (either way is the same turn). */
export const halfIcon = (o) => turnIcon(2, o);
export const wholeIcon = (o) => turnIcon(4, o);

export function forwardIcon() {
  return `<svg viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg">
    <path d="M50 10L76 40H60V70H40V40H24Z" fill="#1fb5a3" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>
  </svg>`;
}

/** An angle with its arms and the little corner mark: the three Corner Check answers. */
export function angleIcon(kind) {
  const deg = kind === 'right' ? 90 : kind === 'smaller' ? 45 : 135;
  const vx = kind === 'bigger' ? 62 : 30, vy = 66, L = 52;
  const [x1, y1] = [vx + L, vy], [x2, y2] = pt(vx, vy, L, -deg);
  const col = kind === 'right' ? '#7a5cff' : kind === 'smaller' ? '#1fb5a3' : '#ff6b4a';
  const mark = kind === 'right'
    ? `<path d="M${vx + 14} ${vy}V${vy - 14}H${vx}" fill="none" stroke="${col}" stroke-width="4"/>`
    : (() => { const [mx, my] = pt(vx, vy, 16, -deg); return `<path d="M${vx + 16} ${vy}A16 16 0 0 0 ${mx} ${my}" fill="none" stroke="${col}" stroke-width="4"/>`; })();
  return `<svg viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg">
    ${mark}
    <path d="M${x2} ${y2}L${vx} ${vy}L${x1} ${y1}" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${vx}" cy="${vy}" r="5" fill="${INK}"/>
  </svg>`;
}

/** Small icons for the program slots. */
export function slotIcon(card) {
  if (card === 'F') return `<svg viewBox="0 0 40 40"><path d="M20 5L33 20H25V35H15V20H7Z" fill="#1fb5a3" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/></svg>`;
  // A thick curved arrow: a quarter (or half) of a circle, coloured by direction.
  const half = card === 'U', cw = card !== 'L', col = cw ? CW : ACW;
  const d = half ? 'M9 26A11 11 0 0 1 31 26' : 'M10 30A15 15 0 0 1 25 15';
  return `<svg viewBox="0 0 40 40"><g transform="${cw ? '' : 'translate(40 0) scale(-1 1)'}">
    <path d="${d}" fill="none" stroke="${col}" stroke-width="5" stroke-linecap="round"/>
    ${half ? `<path d="M24 25L31 33L37 24Z" fill="${col}"/>` : `<path d="M23 8L33 15L23 22Z" fill="${col}"/>`}
  </g></svg>`;
}

/** Level cover pictures for the title screen. */
export const levelPics = {
  lab: () => turnIcon(1),
  path: () => `<svg viewBox="0 0 100 80" xmlns="http://www.w3.org/2000/svg">
    ${[0, 1, 2, 3].map((i) => [0, 1, 2].map((j) => `<rect x="${10 + i * 20}" y="${10 + j * 20}" width="18" height="18" rx="4" fill="${(i + j) % 2 ? '#fff' : '#eaf7f4'}"/>`).join('')).join('')}
    <path d="M19 59V39H59V19H79" fill="none" stroke="${INK}" stroke-width="4" stroke-dasharray="2 7" stroke-linecap="round"/>
    <circle cx="19" cy="59" r="6" fill="#ff8a1f"/>
    <rect x="70" y="11" width="18" height="16" rx="3" fill="#ffc93c" stroke="${INK}" stroke-width="3"/>
  </svg>`,
  corner: () => angleIcon('right'),
};
