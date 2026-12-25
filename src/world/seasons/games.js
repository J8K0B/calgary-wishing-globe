// The two weeks in February in which the winter games of 1988 were held here. Flags over Olympic Way, and a scarf for every lamp post.
import { LAMPS } from '../../core/layout.js';
import { WORLD, pennants, scarf } from './lib.js';

/** Family Day is the third Monday in February. */
const family = ({ day, weekday }) => weekday === 1 && day > 14 && day < 22;
export const words = (day) => ({
  name: family(day) ? 'Family Day' : 'The Games’ birthday',
  meaning: `${family(day) ? 'A day off in the middle of winter, for skating and hot chocolate. ' : ''}In February 1988 the winter games were in Calgary. The flags go up again, and every lamp post gets a scarf.`,
  seen: 'Lines of small flags hang from lamp to lamp along the way to the Dome, and every lamp post wears a knitted scarf.',
});

const LINES = [[6, 5], [5, 4], [4, 3], [3, 2], [2, 7], [7, 8], [0, 7], [1, 3]], // prettier-ignore
  BAR = 0.633, // the bar under the lantern, for whoever changes the bulb
  WOOL = [['signal', 'canvas'], ['turquoise', 'canvas'], ['amber', 'crimson'], ['pineLight', 'canvas'], ['riverBlue', 'amber'], ['wine', 'rawhide']]; // prettier-ignore

export const piece = () => ({
  ...WORLD,
  lod: [1.8, 9],
  static(k, ctx) {
    const at = (i, y) => [LAMPS[i].x, ctx.terrain.heightAt(LAMPS[i].x, LAMPS[i].z) + y, LAMPS[i].z];
    LINES.forEach(([a, b], i) =>
      pennants(k, at(a, BAR), at(b, BAR), {
        sag: 0.045 * Math.hypot(LAMPS[a].x - LAMPS[b].x, LAMPS[a].z - LAMPS[b].z) + 0.03,
        colors: ['signal', 'canvas', 'turquoise', 'canvas', 'amber', 'canvas'],
        phase: (i * 0.37) % 1,
      }),
    );
    LAMPS.forEach((l, i) => scarf(k, at(i, 0.43), 0.0165, -0.3 + ((i * 1.7) % 1.2), WOOL[i % WOOL.length], (i * 0.29) % 1));
  },
  setup(ctx, h) {
    const l = LAMPS[2],
      touch = h.touch({
        id: 'scarf',
        name: 'Scarf on a lamp post',
        meaning: 'If you are cold, take it. It hangs there for that',
        at: [l.x, ctx.terrain.heightAt(l.x, l.z) + 0.42, l.z],
        r: 0.13,
        order: 35.5,
        focus: { dist: 0.9, az: -0.1, el: 0.06 },
      });
    return { dispose: () => ctx.touch.remove(touch) };
  },
});
