// Development only: everybody's wardrobe in the front row, every move behind it.  node tools/shot.mjs --pieces people --views "t=people az=0 el=8 d=3"
import { person } from '../people/people.js';
import { MOVES } from '../people/moves.js';
import { Folk } from '../people/folk.js';

const AS = ['winter', 'western', 'fan', 'skater', 'player', 'chef', 'band', 'crew', 'plain'];
export default {
  id: 'people',
  anchor: { x: 0, z: 4.3, h: 0 },
  lod: [3.2, 9],
  static(k) {
    k.box(4.4, 0.04, 2.6, { at: [0, 0.02, -0.2], kind: 'wood', color: 'weathered' });
    AS.forEach((as, i) => {
      for (let j = 0; j < 2; j++)
        person(k, { at: [(i - 4) * 0.24 + (j ? 0.1 : 0), 0.04, 0.7 - j * 0.26], seed: i * 7 + j * 31 + 2, as, t: i });
    });
    Object.keys(MOVES).forEach((move, i) => {
      const at = [(i - 9) * 0.22, 0.04, 0.05];
      if (move === 'sit') k.box(0.09, 0.11, 0.07, { at: [at[0], 0.055 + 0.04, at[2] - 0.02], kind: 'wood', color: 'board' });
      person(k, { at, seed: 100 + i, as: AS[i % AS.length], move, t: 0.2 });
    });
  },
  setup(ctx, h) {
    const { x, z } = h.at,
      y = ctx.terrain.heightAt(x, z) + 0.09;
    const folk = new Folk(ctx, {
      name: 'dev-folk',
      centre: [x, y, z - 0.9],
      radius: 2,
      people: Array.from({ length: 24 }, (_, i) => ({ seed: 300 + i, as: AS[i % 4] })),
    });
    const moves = ['walk', 'skate', 'cheer', 'dance'];
    return {
      update(dt, t) {
        for (let i = 0; i < folk.count; i++)
          folk.put(i, { x: x + ((i % 12) - 5.5) * 0.3, y, z: z - 0.6 - Math.floor(i / 12) * 0.35, move: moves[i % 4], t: t + i * 0.13 });
        folk.update();
      },
    };
  },
};
