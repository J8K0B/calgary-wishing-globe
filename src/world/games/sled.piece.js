// The last bend of the bobsled run and its finish. At the start four men warm their hands and wait until somebody gives their sled a push.
import { vantage } from './lib/vantage.js';
import { FIRE, GATE, HUT, build, deckAt } from './sled/build.js';
import { LINE, OUT, TOP, slice, wall, way } from './sled/shape.js';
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

    const crackle = ctx.audio.loop('fire', { at: h.world([fire[0], fire[1] + 0.1, fire[2]]).toArray(), gain: 0.3 });
    solids(h, run);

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
        return h.world([q.x, run.track.floor(s) + up, q.z]).toArray();
      },
      who = (out) => run.heart(out),
      views = {
        off: [{ at: track(OUT - 0.95, 0.12), dist: 1.95, az: -0.12, el: 0.62, who }, 2.3],
        down: [{ at: track(OUT + 0.3, 0.16), dist: 1.72, room: 1.8, az: 0.03, el: 0.27, who }, 2.2],
        walk: [{ at: track(LINE + 0.06, 0.24), dist: 1.42, room: 1.3, az: -0.05, el: 0.17, who }, 7.5],
      },
      push = (near) => {
        if (run.busy || run.gone) return null;
        along = near;
        return run.go();
      };
    run.on = async (what) => {
      if (what === 'home') ctx.discover('four-from-jamaica', { at: track(LINE + 0.3, 0.3) });
      if (!along || !views[what]) return;
      const [view, seconds] = views[what];
      along = (await rig.focusOn(vantage(ctx, view), { seconds })) !== false;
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
      at: [line.x + 0.08, run.track.floor(LINE) + 0.24, line.z - 0.05],
      r: 0.24,
      order: 37,
      // from over the finish line, before the spruce that stands there. A narrow screen has room for one side of it
      focus() {
        const { aspect } = ctx.camera,
          { x, y, z } = run.crowd[3];
        return aspect < 0.8
          ? { aim: h.world([x, y + 0.24, z]).toArray(), dist: 1.05, az: 0.7, el: 0.24 }
          : { dist: Math.min(1.34, 1.26 * Math.sqrt(Math.min(1, aspect))), az: -0.09, el: 0.2 };
      },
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
      dispose() {
        crackle?.stop();
        run.dispose();
      },
    };
  },
};

/** What the camera has to fly round. */
function solids(h, run) {
  const { track } = run,
    [, [, turn]] = deckAt(track),
    box = (x, y, z, size) => {
      const [X, Y, Z] = run.from(x, z).toArray();
      h.solid({ type: 'box', at: [X, Y + y, Z], size, h: turn });
    },
    q = {};
  box(HUT.x, 0, HUT.z, [HUT.w + 0.05, HUT.high + 0.17, HUT.d + 0.05]);
  box(0.12, -0.62, 0.08, [0.86, 0.6, 0.78]); // the deck on its trestle
  h.solid({ type: 'cyl', at: run.from(FIRE.x, FIRE.z).toArray(), r: 0.15, h0: 0, h1: 0.4 });
  // the way down, and the tall wall of the bend
  for (let s = 1.0; s < OUT; s += 0.21) {
    way(s, q);
    const a = wall(slice(q, true), TOP),
      down = s < 1.5;
    h.solid({
      type: 'box',
      at: [q.x - Math.cos(q.h) * (down ? 0 : a[0]), track.floor(s) - (down ? 0.5 : 0.1), q.z + Math.sin(q.h) * (down ? 0 : a[0])],
      size: [down ? 0.34 : 0.05, (down ? 0.5 : 0.1) + a[1], 0.27],
      h: q.h,
    });
  }
  way(LINE, q);
  for (const s of [-1, 1])
    h.solid({
      type: 'cyl',
      at: [q.x + Math.cos(q.h) * s * GATE.half, track.floor(LINE), q.z - Math.sin(q.h) * s * GATE.half],
      r: 0.025,
      h0: 0,
      h1: GATE.high + 0.1,
    });
  for (const c of run.crowd) h.solid({ type: 'cyl', at: [c.x, c.y, c.z], r: 0.055, h0: 0, h1: 0.4 * c.scale });
}
