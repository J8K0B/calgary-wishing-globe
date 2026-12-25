import { noise3 } from '../../core/random.js';
import { lookOf } from '../people/looks.js';
import { BARREL, BOOTH, CHUTE, CLOWN, STAND } from './rodeo.js';

// Who is at the infield, in its own frame. From the desk they are pegs in the one still mesh (rodeo.piece.js), near by they are alive (rodeo-show.js).
//
//   { id, at: [x, z], up: above the ground there, h, sits: how high the bench is, ...look }
const { PI } = Math;
/** Where the roper works, and the way he faces. */
export const ROPER = { at: [-0.58, 0.29], h: 0.4 };
const SEATS = [ // row, along the bench, who
  [0, -0.27, { seed: 11, as: 'winter', hat: 'toque', scale: 0.7 }],
  [0, -0.14, { seed: 72, as: 'western', topColor: 'denim' }],
  [0, 0.17, { seed: 35, as: 'fan', hat: 'toque' }],
  [1, -0.22, { seed: 48, as: 'western', hatColor: 'felt', topColor: 'amber' }],
  [1, 0.02, { seed: 19, as: 'winter', hat: 'toque', topColor: 'pineLight' }],
  [1, 0.14, { seed: 66, as: 'winter', hat: 'toque', topColor: 'riverBlue' }],
  [2, -0.1, { seed: 27, as: 'western', hatColor: 'leather', topColor: 'canvasDark' }],
  [2, 0.24, { seed: 54, as: 'winter', hat: 'cap', hatColor: 'canvas', topColor: 'turquoise' }],
]; // prettier-ignore
export const PEOPLE = [
  { id: 'rider', at: [0, -1.02], h: 0, seed: 58, as: 'western', hat: 'cowboy', hatColor: 'canvasDark', top: 'vest', topColor: 'riverBlue', legColor: 'leather', scarf: 'amber', beard: '', locks: 'short', glasses: false, fine: true },
  { id: 'roper', ...ROPER, seed: 140, as: 'western', hat: 'cowboy', hatColor: 'felt', top: 'shirt', topColor: 'turquoise', legColor: 'ink', scarf: 'amber', beard: '', locks: 'braids', glasses: false, fine: true },
  { id: 'clown', at: BARREL, h: 0.4, ...CLOWN, fine: true },
  { id: 'announcer', at: [0.02, BOOTH.z + 0.03], stands: 'booth', up: BOOTH.floor + 0.01, h: 0, sits: 0.1, seed: 1912, as: 'western', hat: 'cowboy', hatColor: 'ink', top: 'coat', topColor: 'canvasDark', scarf: 'amber', beard: 'moustache' },
  { id: 'gateman', at: [0.27, CHUTE.z + 0.012], stands: 'booth', up: CHUTE.high - 0.105, h: -0.3, sits: 0.1, seed: 81, as: 'western', hat: 'cowboy', topColor: 'sage', hatColor: 'canvasDark' },
  { id: 'leaner', at: [0.678, 0.737], h: PI + 0.74, seed: 93, as: 'western', hat: 'cowboy', topColor: 'denim' },
  ...SEATS.map(([row, along, who], i) => ({
    id: `seat${i}`,
    at: [STAND.x - STAND.step * (row + 0.5), STAND.z + along],
    stands: 'stand',
    up: 0.075 + STAND.rise * row - 0.1 * (who.scale ?? 1) + 0.008,
    h: PI / 2 + (noise3(i, 3) - 0.5) * 0.5,
    sits: 0.1,
    crowd: true,
    ...who,
  })),
].map(({ id, at, up = 0, h, sits, stands, crowd = false, ...look }) => ({ id, at, up, h, sits, stands, crowd, look })); // prettier-ignore
export const NUMBER = Object.fromEntries(PEOPLE.map((p, i) => [p.id, i]));

/** The ground under somebody: a stand or a booth is level, whatever the snow does. */
export function floorOf(p, ground) {
  if (p.stands === 'booth') return ground(0, CHUTE.z - 0.2) + p.up;
  if (p.stands === 'stand') return ground(STAND.x - 0.15, STAND.z) + p.up;
  return ground(p.at[0], p.at[1]) + p.up;
}
/** Hats that come off are things of their own: here is who wears one, and what he looks like without. */
export function wardrobe() {
  const hats = [],
    cast = PEOPLE.map(({ look }, i) => {
      const { seed, as, scale, fine, ...own } = look,
        whole = lookOf(seed, as, own),
        loose = ['cowboy', 'toque', 'cap'].includes(whole.hat);
      if (loose) hats.push({ who: i, look: whole });
      return { seed, as, scale, fine, ...own, ...(loose ? { hat: '' } : {}) };
    });
  return { cast, hats };
}
