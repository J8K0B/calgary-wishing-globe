// The ledge in the foothills, to the left of the wheel: three stones that stuck in the slope when it slid. It catches the evening sun, looks out over the whole
// plaza and has a very good echo, and on the night that is theirs three coyotes sit on it and sing (singers.system.js).
import { rock } from '../land/ground/rocks.js';
import { prairie } from '../land/ground/grasses.js';

const { min } = Math;
/** Its middle, and how high its top lies. */
export const LEDGE = { x: -8.62, z: -1.86, y: -2.45 };

export default {
  id: 'ledge',
  anchor: { x: LEDGE.x, z: LEDGE.z, h: 0 },
  y: LEDGE.y,
  lod: [1.7, 9],
  static(k, ctx) {
    const ground = (x, z) => ctx.terrain.heightAt(LEDGE.x + x, LEDGE.z + z) - LEDGE.y,
      bed = (x, z) => min(ground(x, z), ground(x + 0.04, z), ground(x - 0.04, z), ground(x, z + 0.04), ground(x, z - 0.04)) - 0.01,
      /** A stone whose flat top lies at y. */
      slab = (x, y, z, r, seed, o) => {
        const foot = y - 1.3 * r[1];
        rock(k, [x, foot, z], r, { seed, sunk: 0.11, flat: 1, snow: 1, tone: 0.7, worn: 0.12, glazed: 0, bed, ...o });
      };
    slab(-0.16, 0, 0, [0.54, 0.4, 0.33], 7, { turn: 0.12, cuts: [1, 4, 8] });
    slab(0.45, -0.08, 0.14, [0.31, 0.36, 0.27], 12, { turn: -0.35, cuts: [1, 3, 7] }); // for whoever comes late
    slab(-0.6, -0.16, 0.11, [0.2, 0.24, 0.18], 5, { turn: 0.9, cuts: [0, 2, 5] });
    for (const [x, z, s, seed] of [
      [0.12, 0.42, 0.075, 21],
      [-0.33, 0.45, 0.05, 22],
      [0.7, 0.32, 0.06, 23],
    ])
      rock(k, [x, ground(x, z), z], [s * 1.25, s * 0.75, s], { seed, turn: seed, cuts: [-1, 1, 3], tone: 0.6, worn: 0.3, glazed: 0, bed });
    prairie(k, 'ledge-1', 0.24, ground(0.24, 0.37), 0.37, { n: 7, height: 0.24 });
    prairie(k, 'ledge-2', -0.52, ground(-0.52, 0.4), 0.4, { n: 6, height: 0.2 });
  },
};
