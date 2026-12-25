import { s } from '../dom.js';

// The mark of the coyote: under a letter, and on the card with fourteen places (rites/rewards/slip.js). In a 32 x 32 box, toes up.
export const PAD = 'M16 15.4C20.4 15.4 23.8 19.4 23.6 23.2C23.4 26.8 19.8 27.4 16 26.4C12.2 27.4 8.6 26.8 8.4 23.2C8.2 19.4 11.6 15.4 16 15.4Z', // prettier-ignore
  TOES = [[6, 13.4, 2.7, 4, -24], [12, 7.4, 2.8, 4.4, -8], [20, 7.4, 2.8, 4.4, 8], [26, 13.4, 2.7, 4, 24]]; // prettier-ignore
/** The five shapes of it, for a drawing of one's own. */
export const print = () => [
  s('path', { d: PAD, fill: 'currentColor' }),
  ...TOES.map(([cx, cy, rx, ry, t]) => s('ellipse', { cx, cy, rx, ry, transform: `rotate(${t} ${cx} ${cy})`, fill: 'currentColor' })),
];
export const paw = (name = '') => s('svg', { class: name, viewBox: '0 0 32 32', 'aria-hidden': 'true', focusable: 'false' }, print());
