// Olympic Plaza: a little rink, a row of arches, and thousands of names underfoot.
import { build } from './plaza/build.js';

export default {
  id: 'plaza88',
  anchor: 'plaza88',
  lod: [2.6, 10],
  static: build,
  setup(ctx, h) {
    h.lamp({ at: [0, 0.55, -0.55], color: 'lantern', power: 0.9, radius: 1.25 });
    h.lamp({ at: [0.72, 0.3, 0.2], color: 'window', power: 0.5, radius: 0.7 });
  },
};
