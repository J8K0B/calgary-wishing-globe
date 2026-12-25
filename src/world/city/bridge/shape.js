// The Peace Bridge: a tube woven of red bands that wind both ways round it, white inside, with a roof of glass. Its long side lies along x, the Dome is at -z.
import { mixColor } from '../../../core/kit.js';
import { READ } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU, clamp } from '../../../core/random.js';
import { bar } from '../lib/bar.js';

const { sin, cos, PI, max, min, abs } = Math;
/** Half its length; the middle of the tube above the ground, half its width and height; the deck. */
export const B = { half: 1.4, y: 0.5, a: 0.345, b: 0.312, deck: 0.262, lane: 0.158 };
const RED = 'signal',
  MILK = mixColor('glass', 'snow', 0.62),
  LEAD = 1.12, //  so far along does a band go in one turn
  STEP = 0.28, //  from one band to the next
  LOW = 0.5; //    the angle, from the bottom, at which a band springs from the girder

/** It rises a little toward the middle. */
export const camber = (x) => 0.045 * (1 - clamp(abs(x) / B.half) ** 2);
/** A point of the tube: th 0 at the bottom, growing toward +z, half a turn at the top. */
const on = (x, th, out = 0) => ({
  p: [x, B.y + camber(x) - cos(th) * (B.b + out), sin(th) * (B.a + out)],
  n: [0, (-cos(th) * B.a) / Math.hypot(cos(th) * B.a, sin(th) * B.b), (sin(th) * B.b) / Math.hypot(cos(th) * B.a, sin(th) * B.b)],
});
/** Height of what one walks on, along the bridge and down its ramps to the trails. */
export function deckAt(x) {
  if (abs(x) <= B.half) return B.deck + camber(x);
  const [len, foot] = x < 0 ? [0.42, 0.2] : [0.62, 0.07],
    u = clamp((abs(x) - B.half) / len);
  return B.deck + (foot - B.deck) * u * u * (3 - 2 * u);
}

function bands(k) {
  const { d } = k,
    span = TAU - 2 * LOW,
    reach = (LEAD * span) / TAU,
    steps = [6, 15, 44][d];
  for (const way of [1, -1])
    for (let x0 = -B.half - reach + STEP * (way > 0 ? 0.5 : 0.5); x0 < B.half; x0 += STEP) {
      // where it is cut off by the ends of the tube
      const t0 = max(0, (-B.half - x0) / reach),
        t1 = min(1, (B.half - x0) / reach),
        n = max(1, Math.round(steps * (t1 - t0)));
      if (t1 - t0 < 0.04) continue;
      const frames = Array.from({ length: n + 1 }, (_, i) => {
        const t = t0 + (t1 - t0) * (i / n);
        return on(x0 + reach * t, way > 0 ? LOW + span * t : TAU - LOW - span * t, way > 0 ? 0 : -0.005);
      });
      bar(
        k,
        frames,
        { w: 0.058, t: d ? 0.02 : 0, bevel: d === 2 ? 0.005 : 0 },
        { kind: 'lacquer', color: RED, snow: 0.75 },
        { kind: 'tent', color: 'canvas', snow: 0, aux: 0.1, phase: 0.5 },
      );
    }
}

/** What the bands spring from, and what closes the tube. */
function frame(k) {
  const { d } = k,
    n = [4, 14, 30][d],
    red = { kind: 'lacquer', color: RED, snow: 0.6 };
  // the belly
  k.sheet((u, v) => on(-B.half + 2 * B.half * u, -LOW - 0.07 + (2 * LOW + 0.14) * (1 - v), 0.002).p, n, [2, 4, 8][d], {
    exact: true,
    ...red,
    snow: 0,
  });
  for (const s of [-1, 1])
    bar(
      k,
      Array.from({ length: n + 1 }, (_, i) => on(-B.half + (2 * B.half * i) / n, s * (LOW + 0.03), -0.004)),
      { w: 0.05, t: d ? 0.034 : 0.02, bevel: d === 2 ? 0.008 : 0 },
      { ...red, snow: 1 },
    );
  // a ring at each end
  const m = [14, 28, 64][d];
  for (const x of [-B.half, B.half])
    bar(
      k,
      Array.from({ length: m }, (_, i) => on(x, (i / m) * TAU, -0.008)),
      { w: 0.06, t: d ? 0.036 : 0.03, bevel: d === 2 ? 0.008 : 0, closed: true },
      { ...red, snow: 0.9 },
      { kind: 'tent', color: 'canvas', snow: 0, aux: 0.2 },
    );
  // the roof of glass, lit from below at night
  k.sheet((u, v) => on(-B.half + 0.01 + (2 * B.half - 0.02) * u, PI + 1.02 * (1 - 2 * v), -0.012).p.map((q) => q), n, [4, 8, 16][d], {
    exact: true,
    kind: 'window',
    color: MILK,
    snow: 0.8,
    two: d > 0,
    phase: 0.3,
  });
}

function deck(k) {
  const { d } = k,
    n = [4, 12, 28][d],
    H = 0.222,
    walk = (z0, z1, up, o) =>
      k.sheet((u, v) => { const x = -B.half - 0.02 + (2 * B.half + 0.04) * u; return [x, B.deck + camber(x) + up, z1 + (z0 - z1) * v]; }, n, 1, { exact: true, snow: 0, ...o }); // prettier-ignore
  if (!d) walk(-H, H, 0, { kind: 'stone', color: 'concrete' });
  else {
    walk(-H, -0.095, 0, { kind: 'concrete', color: 'concrete', aux: 1 });
    walk(0.095, H, 0, { kind: 'concrete', color: 'concrete', aux: 1 });
    walk(-0.095, 0.095, -0.012, { kind: 'stone', color: 'slate' });
    for (const s of [-1, 1])
      k.sheet((u, v) => { const x = -B.half - 0.02 + (2 * B.half + 0.04) * u; return [x, B.deck + camber(x) - 0.012 * (s > 0 ? 1 - v : v), s * 0.095]; }, n, 1, { exact: true, kind: 'concrete', color: 'concreteDark', aux: 1, snow: 0, two: true }); // prettier-ignore
  }
  // lines of light at the foot of the tube
  for (const s of [-1, 1])
    k.tube(
      Array.from({ length: n + 1 }, (_, i) => {
        const x = -B.half + 0.02 + ((2 * B.half - 0.04) * i) / n;
        return [x, B.deck + camber(x) + 0.03, s * 0.236];
      }),
      d ? 0.006 : 0.012,
      { straight: true, seg: d === 2 ? 8 : d ? 5 : 11, kind: 'neon', color: 'lantern' },
    );
  if (!d) return;
  // a rail for a mitten to lie on
  for (const s of [-1, 1]) {
    k.tube(
      Array.from({ length: 9 }, (_, i) => {
        const x = -B.half + 0.03 + ((2 * B.half - 0.06) * i) / 8;
        return [x, B.deck + camber(x) + 0.155, s * 0.268];
      }),
      0.0065,
      { seg: 7, steps: d === 2 ? 40 : 16, kind: 'metal', color: 'silver', snow: 0 },
    );
    if (d === 2)
      for (let i = 0; i <= 20; i++) {
        const x = -B.half + 0.05 + ((2 * B.half - 0.1) * i) / 20;
        k.cyl(0.0032, 0.0032, 0.15, { at: [x, B.deck + camber(x), s * 0.255], rot: [s * 0.09, 0, 0], base: true, seg: 6, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
      }
  }
  if (d < 2) return;
  // the middle belongs to the wheels: a dashed line, and tyre marks in the slush
  for (let i = 0; i < 13; i++) {
    const x = -1.26 + i * 0.21;
    k.box(0.08, 0.001, 0.007, { at: [x, B.deck + camber(x) - 0.0112, 0], kind: 'paint', color: 'canvas', snow: 0 });
  }
  const q = k.rng;
  for (let i = 0; i < 34; i++) {
    // what boots carry in
    const x = q.range(-1, 1) * B.half,
      s = q() < 0.5 ? -1 : 1,
      e = abs(x) / B.half;
    if (q() > 0.35 + 0.65 * e * e) continue;
    k.ball(0.014 + 0.02 * q(), { at: [x, B.deck + camber(x) - 0.004, s * q.range(0.12, 0.21)], scale: [1.6, 0.28, 1], sub: 2, lump: { amp: 0.22, freq: 2.2, seed: i }, kind: 'snow', color: 'snow' }); // prettier-ignore
  }
}

/** Where it lies on the banks, and the ways down to the trails. */
function ends(k, ctx) {
  const { d } = k,
    stone = { kind: 'concrete', color: 'concrete', aux: 1 };
  for (const s of [-1, 1]) {
    const foot = s < 0 ? -0.05 : -0.55,
      len = s < 0 ? 0.42 : 0.62,
      top = B.deck - 0.014;
    k.box(0.2, top - foot, 0.66, { at: [s * (B.half - 0.02), foot, 0], base: true, bevel: 0.012, ...stone });
    // the ramp, trodden
    const n = d ? 8 : 3;
    k.sheet((u, v) => { const x = s * (B.half + len * (s > 0 ? u : 1 - u)); return [x, deckAt(x) - 0.004, 0.25 - 0.5 * v]; }, n, 1, { exact: true, ...stone, snow: 0.55 }); // prettier-ignore
    for (const z of [-0.25, 0.25]) {
      // its cheeks go down into the snow
      k.sheet(
        (u, v) => {
          const x = s * (B.half + len * u),
            y1 = deckAt(x) - 0.004,
            y0 = min(y1 - 0.02, s < 0 ? 0.02 : -0.3);
          return [x, y0 + (y1 - y0) * v, z];
        },
        n,
        1,
        { exact: true, two: true, ...stone, snow: 0 },
      );
      if (!d) continue;
      // and posts with a rail lead one in
      const at = (u) => [s * (B.half + 0.06 + (len - 0.06) * u), deckAt(s * (B.half + 0.06 + (len - 0.06) * u)), z];
      for (const u of [0.5, 1]) {
        const p = at(u);
        k.cyl(0.0085, 0.0075, 0.17, { at: [p[0], p[1] - 0.02, p[2]], base: true, seg: 10, kind: 'lacquer', color: RED, snow: 0.5 });
        k.ball(0.0125, { at: [p[0], p[1] + 0.155, p[2]], scale: [1, 0.75, 1], sub: 2, kind: 'snow', color: 'snow', aux: 0.2 });
      }
      k.tube(
        [0, 0.5, 1].map((u) => {
          const p = at(u);
          return [p[0], p[1] + 0.13, p[2]];
        }),
        0.006,
        { seg: 7, steps: 10, kind: 'metal', color: 'silver', snow: 0.3 },
      );
    }
  }
  if (!d) return;
  const plaque = ctx.ink.region('peace-bridge', 224, 44, (c, { w, h }) => {
    c.fillStyle = css('ink');
    c.font = `600 ${h * 0.6}px ${READ}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('PEACE BRIDGE', w / 2, h * 0.54, w * 0.9);
  });
  k.box(0.2, 0.04, 0.008, { at: [B.half - 0.02, 0.14, 0.334], bevel: 0.003, kind: 'metal', color: 'brass', ink: plaque, engrave: true });
  if (d < 2) return;
  // somebody lost a mitten here, and somebody else put it where it can be seen
  k.at([B.half + 0.33, deckAt(B.half + 0.33) + 0.16, 0.25], [0, 0.5, 0.1], () => {
    k.ball(0.016, { at: [0, 0.018, 0], scale: [0.85, 1.35, 0.55], sub: 3, kind: 'wool', color: 'turquoise', snow: 0.4 });
    k.ball(0.007, {
      at: [0.0135, 0.014, 0],
      scale: [0.9, 1.5, 0.8],
      rot: [0, 0, -0.5],
      sub: 2,
      kind: 'wool',
      color: 'turquoise',
      snow: 0.4,
    });
    k.cyl(0.0125, 0.0125, 0.012, { at: [0, -0.003, 0], scale: [1, 1, 0.7], seg: 12, kind: 'wool', color: 'canvas', snow: 0.2 });
  });
  // icicles along the girder
  const q = k.rng;
  for (let i = 0; i < 54; i++) {
    const x = q.range(-0.97, 0.97) * B.half,
      s = q() < 0.72 ? 1 : -1,
      l = 0.02 + 0.075 * q() ** 2,
      p = on(x, s * (LOW + 0.03 - 0.06), 0.026).p;
    k.cyl(0.0004, 0.0042, l, { at: [p[0], p[1] - l / 2 + 0.006, p[2]], seg: 6, open: true, kind: 'ice', color: 'ice', snow: 0 });
  }
}

export function build(k, ctx) {
  frame(k);
  bands(k);
  deck(k);
  ends(k, ctx);
}
