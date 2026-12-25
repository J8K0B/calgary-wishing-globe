// The street lamps along Olympic Way and the river. Each of them wears a small saddle against the snow, and in December a wreath.
import { DOME, LAMPS } from '../../core/layout.js';
import { TAU } from '../../core/random.js';

const { sin, cos } = Math,
  IRON = 'iron',
  GLASS = 0.772; // height of the middle of the light

/** The hat: high at both ends, low in the middle, like the roof over there. */
const hat = (r, a, up = 0) => [sin(a) * r, 0.838 + up + 3.1 * r * r * (sin(a) ** 2 - 0.55 * cos(a) ** 2), cos(a) * r];

function lamp(k, i) {
  const { d } = k,
    iron = { kind: 'lacquer', color: IRON, snow: 0.5 },
    brass = { kind: 'metal', color: 'brass', snow: 0.3 };
  // foot and post
  k.lathe(
    d
      ? [
          [0.078, -0.03],
          [0.078, 0.022],
          [0.066, 0.034],
          [0.052, 0.042],
          [0.048, 0.105],
          [0.036, 0.122],
          [0.026, 0.165],
          [0.0185, 0.19],
        ]
      : [
          [0.07, -0.03],
          [0.055, 0.05],
          [0.03, 0.17],
        ],
    { seg: d ? (d === 2 ? 22 : 13) : 18, crease: 0.5, flat: d === 1, ...iron },
  );
  k.cyl(0.0185, 0.0145, 0.52, { at: [0, 0.44, 0], seg: d ? 16 : 18, open: true, rows: 1, ...iron });
  if (d) {
    for (const [y, r] of [
      [0.205, 0.024],
      [0.665, 0.0215],
    ])
      k.lathe([[0.016, y - 0.011], [r, y - 0.007], [r + 0.0015, y], [r, y + 0.007], [0.016, y + 0.011]].filter((_, j) => d === 2 || j !== 2), { seg: d === 2 ? 18 : 14, crease: 0.9, ...brass }); // prettier-ignore
    // the bar for whoever changes the bulb
    k.tube([[-0.062, 0.633, 0], [0.062, 0.633, 0]], 0.0052, { straight: true, seg: 8, ...iron }); // prettier-ignore
    for (const s of [-1, 1]) k.ball(0.0085, { at: [s * 0.064, 0.633, 0], sub: d === 2 ? 2 : 1, ...brass });
  }
  // a light of milk glass between four ribs
  if (d) k.lathe([[0.017, 0.685], [0.036, 0.697], [0.041, 0.71], [0.036, 0.716]].slice(d === 2 ? 0 : 1), { seg: d === 2 ? 20 : 15, crease: 0.9, ...iron }); // prettier-ignore
  k.lathe(
    d
      ? [
          [0.033, 0.71],
          [0.046, 0.735],
          [0.05, GLASS],
          [0.045, 0.81],
          [0.034, 0.833],
        ]
      : [
          [0.034, 0.708],
          [0.052, 0.765],
          [0.036, 0.835],
        ],
    { seg: d ? (d === 2 ? 22 : 18) : 18, crease: 3, kind: 'neon', color: 'lantern', phase: (i * 0.37) % 1, aux: i === 6 ? 0.35 : 0 },
  );
  if (d === 2)
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * TAU + TAU / 8;
      k.tube(
        [
          [0.036, 0.712],
          [0.0495, 0.738],
          [0.0535, GLASS],
          [0.0485, 0.81],
          [0.036, 0.838],
        ].map(([r, y]) => [sin(a) * r, y, cos(a) * r]),
        0.0028,
        { seg: 6, steps: 12, ...iron, snow: 0 },
      );
    }
  // the saddle, and the snow that rides in it
  const n = [7, 16, 40][d],
    m = [1, 2, 5][d],
    R = 0.108;
  k.sheet((u, v) => hat(v * R, -u * TAU), n, m, { exact: true, ...iron, snow: 0 });
  if (d) k.sheet((u, v) => hat(v * R, u * TAU, -0.007), n, d === 2 ? m : 1, { exact: true, kind: 'lacquer', color: 'canvas', snow: 0 });
  if (d)
    k.tube(
      Array.from({ length: n }, (_, j) => hat(R, (j / n) * TAU, -0.0035)),
      0.0052,
      { closed: true, seg: d === 2 ? 8 : 5, steps: d === 2 ? 44 : 26, kind: 'lacquer', color: IRON, snow: 0.6 },
    );
  k.sheet(
    (u, v) => {
      const a = -u * TAU,
        r = v * R * 0.93,
        p = hat(r, a),
        thick = 0.03 * (1 - v ** 3) + 0.006 * sin(a * 3 + i * 2.1) * v * (1 - v);
      return [p[0], p[1] + thick - (v > 0.99 ? 0.002 : 0), p[2]];
    },
    n,
    [1, 2, 6][d],
    { exact: true, kind: 'snow', color: 'snow', aux: 0.12 },
  );
  if (d) {
    k.cyl(0.004, 0.004, 0.05, { at: [0, 0.872, 0], seg: 8, open: true, ...brass });
    k.ball(0.0115, { at: [0, 0.902, 0], sub: d === 2 ? 2 : 1, ...brass, snow: 0.6 });
  }
  // what the plough has left round its foot
  k.lathe(
    d
      ? [
          [0.2, -0.035],
          [0.165, 0.004],
          [0.115, 0.03],
          [0.079, 0.038],
          [0.05, 0.036],
        ]
      : [
          [0.18, -0.03],
          [0.07, 0.036],
        ],
    {
      at: [0.012 * sin(i * 4), 0, 0.012 * cos(i * 4)],
      scale: [1, 1, 0.86 + 0.2 * ((i * 0.618) % 1)],
      rot: [0, i, 0],
      seg: d ? (d === 2 ? 26 : 18) : 21,
      crease: 3,
      kind: 'snow',
      color: 'snow',
      aux: 0.14,
      wob: 0.006,
    },
  );
}

/** For December: green, with a red bow and a few lights. */
function wreath(k) {
  const y = 0.545,
    z = 0.024,
    R = 0.05;
  k.tube(
    Array.from({ length: 12 }, (_, i) => [sin((i / 12) * TAU) * R, y + cos((i / 12) * TAU) * R, z]),
    0.0165,
    { closed: true, seg: 7, steps: 24, kind: 'leaf', color: 'pine', snow: 0.6, wob: 0.004 },
  );
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.2;
    k.ball(0.0052, { at: [sin(a) * R, y + cos(a) * R, z + 0.0155], sub: 1, kind: 'neon', color: i % 3 ? 'amber' : 'neonRed', aux: 0.2 });
  }
  for (const s of [-1, 1]) {
    k.ball(0.0115, {
      at: [s * 0.0125, y - R, z + 0.0165],
      scale: [1.25, 0.85, 0.5],
      rot: [0, 0, s * 0.35],
      sub: 2,
      kind: 'cloth',
      color: 'signal',
      snow: 0.2,
    });
    k.box(0.0085, 0.038, 0.003, {
      at: [s * 0.0085, y - R - 0.024, z + 0.0165],
      rot: [0, 0, s * 0.24],
      kind: 'cloth',
      color: 'signal',
      snow: 0,
    });
  }
  k.ball(0.0058, { at: [0, y - R, z + 0.021], sub: 1, kind: 'cloth', color: 'crimson', snow: 0 });
}

export default {
  id: 'lamps',
  anchor: { x: 0, z: 0, h: 0, y: 0 },
  lod: [2.2, 11],
  static(k, ctx) {
    LAMPS.forEach(({ x, z }, i) => k.at([x, ctx.terrain.heightAt(x, z), z], [0, DOME.h, 0], () => lamp(k, i)));
  },
  setup(ctx, h) {
    const at = LAMPS.map(({ x, z }) => [x, ctx.terrain.heightAt(x, z), z]);
    let glow = null,
      left = 0,
      wreaths = null,
      look = 0;
    at.forEach(([x, y, z], i) => {
      h.lamp({ at: [x, y + GLASS, z], color: 'amber', power: 1.05, radius: 1.55 });
      h.solid({ type: 'cyl', at: [x, y, z], r: 0.05, h0: 0, h1: 0.9 });
      h.touch({
        id: `lamp-${i}`,
        name: 'A street lamp',
        meaning: 'It wears a saddle, like everything of rank in this town.',
        at: [x, y + 0.72, z],
        r: 0.17,
        order: 70,
        hidden: true,
        focus: { dist: 0.9, el: 0.12 },
        act() {
          // the snow slides off, and it burns a little brighter for joy
          ctx.snow.burst({ at: [x, y + 0.9, z], power: 0.22, radius: 0.16 });
          ctx.audio.play('snow.slide', { at: [x, y + 0.8, z], gain: 0.35, rate: 1.3 });
          glow ??= ctx.lights.glow();
          left = 1;
          if (glow) glow.at = [x, y + GLASS, z];
        },
      });
    });
    return {
      update(dt) {
        if (glow) {
          left -= dt / 2.4;
          const e = 1.6 * Math.sin(Math.max(0, left) * Math.PI) ** 1.5,
            [x, y, z] = glow.at;
          glow.set(x, y, z, 1.5, e, e * 0.7, e * 0.36);
          if (left <= 0) {
            glow.off();
            glow = null;
          }
        }
        // wreaths hang from the first of December to the sixth of January
        if ((look -= dt) > 0) return;
        look = 20;
        const { month, day } = ctx.clock.monthDay(),
          on = month === 12 || (month === 1 && day <= 6);
        if (on && !wreaths) wreaths = h.mesh('wreaths', (k) => at.forEach((p) => k.at(p, [0, DOME.h, 0], () => wreath(k))), { detail: 1, cast: false }); // prettier-ignore
        if (wreaths) wreaths.visible = on;
      },
      dispose: () => glow?.off(),
    };
  },
};
