// The footbridge over the Elbow, on the way from the Stampede grounds to the camp. It hangs from two cables, it has a string of bulbs, and it bounces: tap it.
//
// h.api.deck(x, z): how high the walk is there in the world, or null beside it. The land under it is the bed of the river, so whoever crosses asks here.
import { FOOTBRIDGE, GROUND, WATER } from '../../core/layout.js';
import { TOP, WIDE, banks, hanging, plan } from './bank/footbridge.js';

const [ax, az] = FOOTBRIDGE.from,
  [bx, bz] = FOOTBRIDGE.to,
  AT = { x: (ax + bx) / 2, z: (az + bz) / 2, h: Math.atan2(bx - ax, bz - az) },
  HALF = Math.hypot(bx - ax, bz - az) / 2,
  C = Math.cos(AT.h),
  S = Math.sin(AT.h);
let made = null;
const bridge = (ctx) =>
  (made ??= plan(HALF, (x, z) => ctx.terrain.heightAt(AT.x + x * C + z * S, AT.z - x * S + z * C) - GROUND, WATER - GROUND));

export default {
  id: 'footbridge',
  anchor: AT,
  y: GROUND,
  lod: [2.3, 12],
  static(k, ctx) {
    const b = bridge(ctx);
    banks(k, b, ctx);
    if (k.d < 2) hanging(k, b); // from near by it is a mesh of its own, and swings
  },
  setup(ctx, h) {
    const b = bridge(ctx),
      swing = h.mesh('swing', (k) => k.at([0, -TOP, 0], () => hanging(k, b)), { at: [0, TOP, 0] }), // it turns about the line between the saddles
      M = { a: 0, va: 0, y: 0, vy: 0 }, // sideways, and up and down
      at = h.world([0, b.deck(0), 0]).toArray();
    swing.visible = false;
    for (const z of [-HALF * 0.8, 0, HALF * 0.8]) h.lamp({ at: [0, b.cable(z), z], color: 'lantern', power: 0.62, radius: 1.15 });
    h.solid({ type: 'box', at: [0, b.deck(0), 0], size: [0.36, 0.05, HALF * 2] });
    for (const z of [-HALF, HALF]) h.solid({ type: 'box', at: [0, TOP - 0.03, z], size: [0.48, 0.14, 0.05] });
    h.api.deck = (x, z) => {
      const dx = x - AT.x,
        dz = z - AT.z,
        u = dx * C - dz * S,
        v = dx * S + dz * C;
      return Math.abs(u) < WIDE + 0.02 && Math.abs(v) < b.reach
        ? GROUND + b.deck(v) + (h.shown === 2 ? M.y * (1 - (v / HALF) ** 2) : 0)
        : null;
    };
    const nudge = (p) => {
        const q = ctx.calm ? 0.3 * p : p;
        M.va += 0.42 * q;
        M.vy -= 0.62 * q;
      },
      off = ctx.bus.on('shake', ({ strength = 1 } = {}) => nudge(strength));
    h.touch({
      id: 'footbridge',
      name: 'The footbridge',
      meaning: 'On foot over the Elbow, to the camp and the Peace Bridge. It bounces, and everybody tries it.',
      at: [0, 0.2, 0],
      r: 0.36,
      order: 43,
      focus: { dist: 2.35, az: 0.95, el: 0.2 },
      act() {
        nudge(1);
        ctx.audio.play('creak', { at, gain: 0.5, rate: 1.25, caption: 'the planks rattle' });
        for (let i = 0; i < 3; i++)
          ctx.audio.play('wood.knock', { at, gain: 0.3 - 0.07 * i, rate: 0.8 + 0.12 * i, delay: 0.16 + 0.42 * i, caption: '' });
        ctx.snow.burst({ at: h.world([0, b.deck(0) - 0.03, 0]).toArray(), power: 0.3, radius: 0.45 });
      },
    });
    return {
      update(dt, t) {
        swing.visible = h.shown === 2;
        if (!swing.visible) return;
        const s = Math.min(dt, 0.04),
          w = ctx.u.uWind.value,
          push = (w.x * C - w.z * S) * w.w * (0.5 + 0.5 * Math.sin(t * 0.43 + 2)) * (ctx.calm ? 0.02 : 0.07);
        M.va += (-11.5 * M.a + push - 0.75 * M.va) * s;
        M.a += M.va * s;
        M.vy += (-52 * M.y - 1.15 * M.vy) * s;
        M.y += M.vy * s;
        // the ends hang from the gateways and stay where they are, so it is drawn out rather than moved
        swing.rotation.z = M.a * 0.55;
        swing.scale.y = 1 - (M.y * 0.5) / (TOP - b.deck(0));
        swing.castShadow = Math.abs(M.y) > 0.003 || Math.abs(M.a) > 0.02; // the shadow of the bridge at rest is there already (core/casters.js)
      },
      dispose: () => off?.(),
    };
  },
};
