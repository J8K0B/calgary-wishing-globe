// The last bend of the bobsled run and its finish. At the start four men warm their hands and wait until somebody gives their sled a push.
import { FIRE, build } from './sled/build.js';
import { LINE, OUT, way } from './sled/shape.js';
import { Run } from './sled/show.js';

export default {
  id: 'sled',
  anchor: 'sled',
  lod: [2.8, 11],
  static: build,
  setup(ctx, h) {
    const run = new Run(ctx, h);
    h.api.run = run;
    const fire = run.from(FIRE.x, FIRE.z).toArray(),
      line = way(LINE, {});
    h.lamp({ at: [fire[0], fire[1] + 0.2, fire[2]], color: 'ember', power: 0.55, radius: 0.8 });
    h.lamp({ at: [line.x, run.track.floor(LINE) + 0.5, line.z], color: 'lantern', power: 0.6, radius: 1.0 });
    const w = way(OUT - 0.85, {});
    h.lamp({ at: [w.x * 0.7, run.track.floor(OUT) + 0.55, w.z * 0.7], color: 'window', power: 0.6, radius: 1.1 });

    const sled = h.touch({
      id: 'bobsled',
      name: 'A bobsled',
      meaning: 'It is ready, and so are the four at the fire. It only needs a push.',
      at: [0, 0, 0],
      r: 0.2,
      order: 35,
      focus: { dist: 1.35, az: -0.95, el: 0.34 },
      act: () => void push(),
    });
    const push = () => (run.busy || run.gone ? null : run.go());
    run.onLine = (at) => ctx.discover('four-from-jamaica', { at });
    ctx.eggs.define('four-from-jamaica', async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('four-from-jamaica', 60);
      if (run.gone) run.rest();
      await ctx.rig.focusOn(sled);
      if (ctx.walk.leg === leg && !run.busy) await run.go();
      ctx.ceremony.end('four-from-jamaica');
    });
    return {
      update(dt, t) {
        run.update(dt, t);
        const p = run.where(0.1);
        sled.at[0] = p[0];
        sled.at[1] = p[1];
        sled.at[2] = p[2];
      },
      dispose: () => run.dispose(),
    };
  },
};
