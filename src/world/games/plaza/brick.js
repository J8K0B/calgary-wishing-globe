import { clamp, noise3, smoothstep } from '../../../core/random.js';
import { READ } from '../../../core/ink.js';
import { FLOOR, YOURS } from './shape.js';
import { BESIDE, nameOf } from './ink.js';

// One brick among thousands. A little drift lies on it. When somebody bends down over it the wind takes the drift away, and there is their name.
const { max } = Math;

export function yourBrick(ctx, h) {
  const { audio, rig } = ctx,
    at = h.world([YOURS.x, FLOOR.y + 0.004, YOURS.z]).toArray(),
    s = { bare: 0, u: 0, seen: 0, found: false, by: 0, left: 0 };
  const drift = h.mesh(
    'drift',
    (k) =>
      k.sheet(
        (u, v) => {
          const x = u * 2 - 1,
            z = 1 - v * 2,
            r = Math.hypot(x, z),
            e = max(0, 1 - r * r * (0.9 + 0.35 * noise3(x * 2.2 + 4, 1, z * 2.2)));
          return [x * 0.086, 0.017 * e ** 0.7 * (0.75 + 0.5 * noise3(x * 3, 2, z * 3)) - 0.004, z * 0.056];
        },
        18,
        12,
        { exact: true, kind: 'snow', color: 'snow', aux: 0.25 },
      ),
    { at: [YOURS.x + 0.004, FLOOR.y, YOURS.z], cast: false },
  );
  const write = () => {
    ctx.ink.loadGlyphs(nameOf(ctx), READ).then((more) => more && ctx.ink.paint('plaza:yours'));
    ctx.ink.paint('plaza:yours');
  };
  const off = ctx.bus.on('owner', write);
  write();
  /** The wind takes the drift. */
  function sweep() {
    if (s.by) return;
    s.by = 1e-3;
    audio.play('gust', { at, gain: 0.35, caption: 'A gust sweeps the bricks' });
    ctx.vapour.puff({ at: [at[0], at[1] + 0.015, at[2]], count: 9, size: 0.022, spread: 0.1, color: 'snow', seconds: 1.1, opacity: 0.6 });
  }
  function found() {
    if (s.found) return;
    s.found = true;
    ctx.discover('your-brick', { at });
    ctx.say(`${nameOf(ctx)}, between ${BESIDE[0]} and ${BESIDE[1]}. Good company.`, { fresh: 12 }); // after the line of the brand
  }
  const touch = h.touch({
    id: 'your-brick',
    get name() {
      return `A brick that says ${nameOf(ctx)}`;
    },
    meaning: 'In 1988 a name in the plaza cost $19.88.',
    at: [YOURS.x, FLOOR.y + 0.01, YOURS.z],
    r: 0.07,
    hidden: true,
    focus: { dist: 0.62, az: h.at.h, el: 1.02, clear: 1.2, front: 0.05 },
    act() {
      sweep();
      ctx.vapour.puff({ at: [at[0], at[1] + 0.02, at[2]], count: 5, size: 0.02, spread: 0.08, color: 'snow', seconds: 0.8, opacity: 0.5 });
      if (s.bare) audio.play('chime', { at, gain: 0.25 });
    },
  });
  ctx.eggs.define('your-brick', async () => {
    ctx.ceremony.begin('your-brick', 20);
    s.found = false;
    s.by = s.bare = 0;
    s.left = 99; // the drift waits until somebody has bent down
    await rig.flyTo({ at: [at[0], at[1], at[2]], dist: 0.66, az: h.at.h, el: 1.02, r: 0.06 });
    sweep();
    s.left = 0;
    await new Promise((done) => (s.done = done));
    ctx.ceremony.end('your-brick');
  });
  return {
    touch,
    update(dt) {
      s.left = max(0, s.left - dt);
      const near = rig.distanceTo(at);
      if (!s.by && !s.left && near < 1.5 && rig.plain(at, 0.05)) sweep();
      if (s.by && s.bare < 1) {
        s.bare = clamp(s.bare + dt / 1.1);
        const u = smoothstep(0, 1, s.bare);
        drift.scale.set(1 + 0.5 * u, max(0.001, 1 - u), 1 + 0.2 * u);
        drift.position.x = YOURS.x + 0.004 + 0.05 * u;
        drift.position.y = FLOOR.y - 0.008 * u;
        drift.visible = u < 0.97;
      } else if (!s.by && !drift.visible) {
        drift.visible = true;
        drift.scale.set(1, 1, 1);
        drift.position.set(YOURS.x + 0.004, FLOOR.y, YOURS.z);
      }
      if (s.bare >= 1) {
        s.seen = near < 1.3 && rig.plain(at, 0.045) ? s.seen + dt : 0;
        if (s.seen > 1.1 && !s.found) {
          found();
          s.wait = 3.7;
        }
      }
      if (s.found && s.done && (s.wait -= dt) < 0) {
        s.done();
        s.done = null;
      }
    },
    dispose: off,
  };
}
