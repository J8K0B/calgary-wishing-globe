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
    const run = new Run(ctx, h),
      { rig } = ctx;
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
      focus: { dist: 1.45, az: -1.3, el: 0.34 },
      enabled: () => !run.gone,
      act: () => void push(ctx.view.inside && rig.distanceTo(sled.at) < 3.2),
    });
    // whoever pushes runs along: to the bend, to the finish, and beside them for the walk. Unless they turn to something else on the way
    let along = false;
    const track = (s, up) => {
        const q = way(s, {});
        return h.world([q.x, run.track.floor(s) + up, q.z]);
      },
      views = {
        off: () => ({ at: track(OUT - 0.95, 0.12), dist: 1.95, az: -0.12, el: 0.62, seconds: 2.3 }),
        down: () => ({ at: track(OUT + 0.3, 0.16), dist: 1.72, az: 0.03, el: 0.27, seconds: 2.2 }),
        walk: () => ({ at: track(LINE + 0.06, 0.24), dist: 1.42, az: -0.04, el: 0.17, seconds: 7.5 }),
      },
      push = (near) => {
        if (run.busy || run.gone) return null;
        along = near;
        return run.go();
      };
    run.on = async (what) => {
      if (what === 'home') ctx.discover('four-from-jamaica', { at: track(LINE + 0.3, 0.3) });
      if (along && views[what]) along = (await rig.flyTo(views[what]())) !== false;
    };
    h.touch({
      id: 'sled-fire',
      name: 'A fire at the start',
      meaning: 'It keeps four pairs of hands warm that are used to other weather.',
      at: [fire[0], fire[1] + 0.12, fire[2]],
      r: 0.1,
      order: 36,
      focus: { dist: 1.15, az: -1.35, el: 0.3 },
      act() {
        const at = h.world([fire[0], fire[1] + 0.2, fire[2]]).toArray();
        ctx.audio.play('fire', { at, gain: 0.3 });
        ctx.vapour.puff({ at, count: 5, size: 0.02, spread: 0.06, color: 'ember', seconds: 1.1, opacity: 0.5 });
      },
    });
    h.touch({
      id: 'sled-crowd',
      name: 'The people at the finish',
      meaning: 'They have come early to stand at the front, and they cheer for whoever comes.',
      at: [line.x + 0.3, run.track.floor(LINE) + 0.25, line.z - 0.14],
      r: 0.2,
      order: 37,
      focus: { dist: 1.6, az: -0.05, el: 0.2 },
      act() {
        run.joy = Math.max(run.joy, 3);
        ctx.audio.play('applause', { at: h.world([line.x, 0.2, line.z]).toArray(), gain: 0.4 });
      },
    });
    ctx.eggs.define('four-from-jamaica', async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('four-from-jamaica', 60);
      if (run.gone) run.rest();
      await rig.focusOn(sled);
      if (ctx.walk.leg === leg) await push(true);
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
