// The glass floor. Up the outside of the Tower as in a lift of glass, until the Dome lies below like a saddle on a fence, then back onto the pane, and then one
// makes the mistake everybody makes and looks down: two boots, nothing, and far below the street and the train.
// The deck is as low as it has to be for the Tower to look right from outside, so the pane one stands on is a stage of its own, just outside the brim. It is there
// only while somebody is on it.
import { Vector3 } from 'three';
import { READ } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { clamp, lerp, smoothstep } from '../../../core/random.js';
import { LEDGE, Y } from './shape.js';

const { sin, cos, PI, atan } = Math,
  D = 4,
  /** The pane: half its width, from where to where it reaches, and how high the frame round it is. */
  BAY = { half: 0.17, from: 0.47, to: 0.8, h: 0.29 },
  EYE = Y.deck + 0.222;
/** t, the eye (x, y, z on the Tower), how far one looks up, how wide, what is sharp, and the iris. */
const KEYS = [
  { t: 0, x: 0.05, y: 0.62, z: 1.02, up: 0.2, tan: 0.6, f: 1.4, iris: 0.5 },
  { t: 1, x: 0.05, y: 0.72, z: 1.02, up: 0.2, tan: 0.6, f: 1.6, iris: 0.5 },
  { t: 4.6, x: 0.02, y: 3.5, z: 1.04, up: -0.16, tan: 0.64, f: 4, iris: 0.5 },
  { t: 6, x: 0, y: EYE + 0.03, z: 1.0, up: -0.24, tan: 0.62, f: 6, iris: 0.4 },
  { t: 7.4, x: 0, y: EYE, z: 0.665, up: -0.26, tan: 0.62, f: 6, iris: 0.4 },
  { t: 8.6, x: 0, y: EYE, z: 0.665, up: -0.3, tan: 0.62, f: 6, iris: 0.4 },
  { t: 9.9, x: 0, y: EYE - 0.004, z: 0.668, up: -1.34, tan: 0.8, f: 0.17, iris: 0.8 },
  { t: 11.9, x: 0, y: EYE - 0.004, z: 0.668, up: -1.35, tan: 0.8, f: 0.17, iris: 0.8 },
  { t: 13, x: 0, y: EYE - 0.002, z: 0.672, up: -1.31, tan: 0.8, f: 4.1, iris: 0.6 },
  { t: 17, x: 0, y: EYE - 0.002, z: 0.672, up: -1.29, tan: 0.8, f: 4.1, iris: 0.6 },
  { t: 18.6, x: 0, y: EYE, z: 0.665, up: -0.42, tan: 0.62, f: 6, iris: 0.4 },
];
const LENGTH = KEYS.at(-1).t,
  STARE = 12.6; // by now one has seen it
const at = (t, out) => {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1].t) i++;
  const a = KEYS[i],
    b = KEYS[i + 1],
    k = smoothstep(a.t, b.t, t);
  for (const n in a) out[n] = lerp(a[n], b[n], k);
  return out;
};

/** How thick a boot is from heel to toe: it goes out in a point, as it should. */
const GIRTH = [0.0135, 0.0155, 0.0165, 0.0115, 0.0035],
  girth = (t) => {
    const u = clamp(t) * (GIRTH.length - 1),
      i = Math.min(GIRTH.length - 2, Math.floor(u));
    return lerp(GIRTH[i], GIRTH[i + 1], u - i);
  };
/** One cowboy boot and the leg in it, at the origin, toe toward +z. */
function boot(k, s) {
  const hide = { kind: 'leather', color: 'leather', snow: 0 };
  k.at([0, 0, 0], [0, s * 0.13, 0], () => {
    k.tube([[0, 0.016, -0.03], [0, 0.018, -0.012], [0, 0.0155, 0.012], [0, 0.0105, 0.032], [0, 0.0085, 0.044]], girth, { seg: 16, steps: 22, ...hide }); // prettier-ignore
    // sole and heel
    k.extrude([[-0.0125, -0.03], [0.0125, -0.03], [0.015, 0.004], [0.0105, 0.028], [0.002, 0.0485], [-0.002, 0.0485], [-0.0105, 0.028], [-0.015, 0.004]], 0.004, { at: [0, 0.003, 0], rot: [PI / 2, 0, 0], scale: [1, 1, 1], kind: 'leather', color: 'leatherDark', snow: 0, two: true }); // prettier-ignore
    // stitches in two colours over the toes
    for (const [r, c] of [
      [0.6, 'amber'],
      [0.85, 'canvas'],
    ])
      k.tube([[-0.0115 * r, 0.026, 0.004], [-0.006 * r, 0.0265, 0.017 * r + 0.004], [0, 0.0252, 0.024 * r + 0.003], [0.006 * r, 0.0265, 0.017 * r + 0.004], [0.0115 * r, 0.026, 0.004]], 0.0009, { seg: 5, steps: 14, kind: 'cloth', color: c, snow: 0 }); // prettier-ignore
    k.ball(0.004, { at: [0, 0.0085, 0.044], scale: [1, 0.9, 1.3], sub: 2, kind: 'metal', color: 'silver', snow: 0 });
    // the jeans, worn over the boot
    k.lathe([[0.0225, 0.022], [0.0235, 0.026], [0.0205, 0.05], [0.0225, 0.1], [0.026, 0.15]], { at: [0, 0, -0.022], scale: [0.92, 1, 1.1], seg: 18, two: true, kind: 'cloth', color: 'denim', snow: 0 }); // prettier-ignore
    k.tube(Array.from({ length: 12 }, (_, i) => [sin((i / 12) * PI * 2) * 0.0214, 0.0255, -0.022 + cos((i / 12) * PI * 2) * 0.0254]), 0.0012, { closed: true, seg: 5, steps: 24, kind: 'cloth', color: 'amber', snow: 0 }); // prettier-ignore
  });
}

/** Beams and a door sill: the glass itself is not there, which is also what everybody feels who steps on it. */
function frame(k) {
  const { half, from, to, h } = BAY,
    beam = (a, b, r = 0.007) => k.tube([a, b], r, { straight: true, seg: 4, kind: 'lacquer', color: 'canvas', snow: 0.5 });
  for (const s of [-1, 1]) {
    beam([s * half, 0, from], [s * half, 0, to]);
    beam([s * half, h, from], [s * half, h, to]);
    beam([s * half, 0, to], [s * half, h, to], 0.006);
    beam([s * half, 0.1, from + 0.02], [s * half, 0.1, to], 0.0035);
  }
  beam([-half, 0, to], [half, 0, to]);
  beam([-half, h, to], [half, h, to]);
  beam([-half, 0, from + 0.02], [half, 0, from + 0.02]);
  beam([-half, 0.1, to], [half, 0.1, to], 0.0035);
}

export function makeFloor(ctx, h) {
  const bay = h.mesh('bay', frame, { at: [0, Y.deck, 0], cast: false });
  bay.visible = false;
  const boots = [-1, 1].map((s) => {
    const m = h.mesh(`boot${s}`, (k) => boot(k, s), { cast: false });
    m.visible = false;
    return m;
  });
  const plate = h.mesh(
    'plate',
    (k) => {
      const ink = ctx.ink.region('glass-floor', 192, 28, (c, { w, h: H }) => {
        c.fillStyle = css('canvas');
        c.fillRect(0, 0, w, H);
        c.fillStyle = css('ink');
        c.font = `700 ${H * 0.72}px ${READ}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText('YES. IT IS GLASS.', w / 2, H * 0.54);
      });
      k.box(0.12, 0.003, 0.0175, { bevel: 0.001, kind: 'metal', color: 'brass', snow: 0 });
      // read by somebody who stands inside and looks down
      k.quad(0.116, 0.0165, { at: [0, 0.0018, 0], rot: [-PI / 2, 0, PI], kind: 'paint', color: 'canvas', snow: 0, ink });
      // a little snow has blown onto the pane
      for (const [x, z, r] of [
        [-0.145, -0.035, 0.013],
        [-0.128, -0.022, 0.007],
        [0.15, -0.21, 0.012],
        [0.146, -0.03, 0.009],
        [-0.15, -0.16, 0.008],
      ])
        k.ball(r, {
          at: [x, -0.002, z],
          scale: [1.5, 0.28, 1],
          sub: 2,
          lump: { amp: 0.2, freq: 60, seed: x * 9 },
          kind: 'snow',
          color: 'snow',
        });
    },
    { at: [0, Y.deck + 0.008, BAY.to - 0.02], cast: false },
  );
  plate.visible = false;
  let now = null;
  const v = {},
    eye = new Vector3(),
    q = new Vector3(),
    fresh = () => ({ T: new Vector3(), az: 0, el: 0, d: D, tan: 0.6, near: 0, iris: 1, side: 'in' });

  function pose(t, out) {
    at(clamp(t, 0, LENGTH), v);
    // up there one never stands quite still
    const still = smoothstep(8.4, 10, t) * (1 - smoothstep(17, 18, t));
    h.world([v.x + 0.004 * sin(t * 1.1) * still, v.y, v.z + 0.003 * sin(t * 0.83 + 1) * still], eye);
    h.dir([0.006 * still * sin(t * 0.7), sin(v.up), cos(v.up)], q);
    out.T.copy(eye).addScaledVector(q, D);
    out.az = h.at.h + PI;
    out.el = -v.up;
    out.d = D;
    out.tan = v.tan * (ctx.camera.aspect < 0.8 ? 1.2 : 1);
    out.near = D - v.f;
    out.iris = v.iris;
    out.side = 'in';
    return out;
  }
  const show = (on) => {
    for (const b of boots) b.visible = on;
    plate.visible = bay.visible = on;
  };
  /** They come onto the pane the way everybody does: a little, and a little more. */
  function shuffle(t) {
    boots.forEach((b, i) => {
      const s = i ? 1 : -1,
        k = smoothstep(8.7 + i * 0.35, 9.2 + i * 0.35, t) * 0.55 + smoothstep(10.1 + i * 0.5, 10.5 + i * 0.5, t) * 0.45,
        nerves = 0.03 * sin(t * 2.3 + i * 2) * smoothstep(11, 12, t);
      b.position.set(s * 0.034, Y.deck + 0.009, 0.578 + 0.058 * k);
      b.rotation.set(0, nerves * s, 0);
    });
  }

  async function go() {
    if (now) return now.done;
    const me = (now = { t: 0, sent: false, seen: false });
    let settle;
    me.done = new Promise((r) => (settle = r));
    const end = (whole) => {
      if (now !== me) return;
      now = null;
      show(false);
      settle(whole);
    };
    if (ctx.calm) return calm(me, end);
    const p0 = pose(0, fresh());
    if (!(await ctx.rig.play([{ at: p0.T, dist: p0.d, az: p0.az, el: p0.el, seconds: 3.6, fov: (atan(p0.tan) * 360) / PI }]))) {
      end(false);
      return me.done;
    }
    ctx.audio.play('lift', { at: ctx.tower.at, gain: 0.6, caption: 'The lift goes up' });
    show(true);
    ctx.rig.pilot.take({
      length: LENGTH,
      side: 'in',
      snug: true,
      t: 0,
      end: pose(LENGTH, fresh()),
      at(t, out, quiet) {
        if (!quiet) me.t = t;
        return pose(t, out);
      },
      done: end,
    });
    const whole = await me.done;
    if (whole) await ctx.rig.flyTo({ at: h.world([0, 4.1, 0]).toArray(), dist: 3, az: h.at.h + 0.35, el: 0.16, seconds: 2.8 });
    return whole;
  }
  /** Whoever wants it calm is up there at once, stands still, and has time. */
  async function calm(me, end) {
    const p = pose(14, fresh());
    me.t = 14;
    show(true);
    shuffle(14);
    if (!(await ctx.rig.flyTo({ at: p.T, dist: p.d, az: p.az, el: p.el, fov: (atan(p.tan) * 360) / PI }))) {
      end(false);
      return me.done;
    }
    seen(me);
    // the flight stopped a step before the pane, where there is room: the last step is slow
    ctx.rig.pilot.take({ length: 10, side: 'in', snug: true, t: 0, end: p, at: (t, out) => pose(14, out), done: end });
    const whole = await me.done;
    if (whole) await ctx.rig.flyTo({ at: h.world([0, 4.1, 0]).toArray(), dist: 3, az: h.at.h + 0.35, el: 0.16 });
    return whole;
  }
  function seen(me) {
    me.seen = true;
    ctx.discover('glass-floor');
  }

  h.touch({
    id: 'glass-floor',
    name: 'The glass floor',
    meaning: 'Part of the deck has a floor of glass. It holds. Everybody still walks on it as if it were asleep.',
    at: [0, Y.deck + 0.05, LEDGE.to],
    r: 0.15,
    order: 10,
    hidden: true,
    focus: { dist: 1.3, el: 0.05 },
    act: go,
  });
  ctx.eggs.define('glass-floor', go);

  return {
    update() {
      const me = now;
      if (!me || ctx.calm) return;
      shuffle(me.t);
      // the train is to be there when one looks down
      if (!me.sent && me.t > 5.7) {
        me.sent = true;
        ctx.train.pass({ dir: -1, pace: 0.95 });
      }
      if (!me.seen && me.t > STARE) seen(me);
    },
    dispose() {
      now = null;
    },
  };
}
