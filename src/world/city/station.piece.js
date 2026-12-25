// The station behind the Dome: a platform with a glass roof on three branching posts, a bench, a heater, a board that knows roughly when the next train comes,
// and people. Those who get off stay and look at the Dome for a while. They are the ones who take the next train.
import { GROUND } from '../../core/layout.js';
import { READ, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { rng } from '../../core/random.js';
import { PLATFORM, RAIL, STOP, beside, sweep } from './train/line.js';
import { makeQueue } from './train/queue.js';

const { PI, atan2, abs } = Math,
  /** As on the real platform, with a small slash in the middle. */
  NAME = 'Victoria Park/Stampede',
  TOP = RAIL.floor - 0.008,
  [S0, S1] = PLATFORM,
  /** The edge toward the train, the edge toward the Dome. */
  IN = 0.152,
  OUT = 0.455,
  ROOF = { s0: STOP - 0.62, s1: STOP + 0.5, y: TOP + 0.33 },
  POSTS = [STOP - 0.48, STOP - 0.06, STOP + 0.36];
const p = {};
/** Do something at a place on the platform. Local +z looks along the way, local x to the left, away from the Dome. */
const on = (k, s, w, y, fn, turn = 0) => {
  beside(s, w, p);
  k.at([p.x, GROUND + y, p.z], [0, atan2(p.tx, p.tz) + turn, 0], fn);
};

function board(c, w, h, line) {
  c.fillStyle = css('ink');
  c.fillRect(0, 0, w, h);
  c.fillStyle = css('amber');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 ${h * 0.34}px ${READ}`;
  c.fillText('NEXT TRAIN', w / 2, h * 0.29);
  c.font = `700 ${h * 0.4}px ${READ}`;
  c.fillText(line, w / 2, h * 0.7);
}

function build(k, ctx) {
  const { d } = k,
    n = d === 2 ? 40 : d ? 22 : 10,
    slab = { kind: 'concrete', color: 'concrete', aux: 1, snow: 0.55 },
    steel = { kind: 'metal', color: 'slate', snow: 0.55 };
  // the platform: a slab on a set back foot, a yellow edge, snow that has been shovelled to the far side
  sweep(k, [[IN + 0.02, 0], [IN + 0.02, TOP - 0.03]], S0, S1, n, { kind: 'concrete', color: 'concreteDark', aux: 1 }); // prettier-ignore
  sweep(k, [[IN, TOP - 0.03], [IN, TOP]], S0, S1, n, { ...slab, snow: 0.2 }); // prettier-ignore
  sweep(k, [[IN, TOP], [IN + 0.026, TOP]], S0, S1, n, { kind: 'paint', color: 'amber', rough: 0.8, snow: 0.12 }); // prettier-ignore
  sweep(k, [[IN + 0.026, TOP], [OUT, TOP]], S0, S1, n, { ...slab, snow: 0.42 }); // prettier-ignore
  sweep(k, [[OUT, TOP], [OUT, 0]], S0, S1, n, { ...slab, color: 'concreteDark' }); // prettier-ignore
  for (const [s, f] of [
    [S0, -1],
    [S1, 1],
  ])
    on(k, s, (IN + OUT) / 2, TOP / 2, () => k.quad(OUT - IN, TOP, { rot: [0, f > 0 ? 0 : PI, 0], ...slab, color: 'concreteDark' }));
  // a ramp down at one end, three steps at the other
  k.sheet(
    (u, v) => {
      beside(S1 + u * 0.42, OUT - v * (OUT - IN - 0.06), p);
      return [p.x, GROUND + TOP * (1 - u) + 0.045 * u, p.z];
    },
    d ? 8 : 2,
    1,
    { ...slab, snow: 0.7, two: false },
  );
  if (d) {
    for (const w of [IN + 0.06, OUT])
      k.sheet((u, v) => { beside(S1 + u * 0.42, w, p); return [p.x, GROUND + (TOP * (1 - u) + 0.045 * u) * v, p.z]; }, 6, 1, { ...slab, color: 'concreteDark', two: true }); // prettier-ignore
    for (let i = 0; i < 3; i++)
      on(k, S0 - 0.03 - i * 0.055, (IN + OUT) / 2 + 0.03, 0, () => k.box(OUT - IN - 0.06, TOP * (0.76 - i * 0.24), 0.056, { base: true, bevel: d === 2 ? 0.004 : 0, ...slab, snow: 0.7 })); // prettier-ignore
    // shovelled snow along the back
    const r = rng('shovel');
    for (let s = S0 + 0.12; s < S1 - 0.1; s += 0.19 + 0.1 * r())
      if (abs(s - STOP) > 0.62 || r() < 0.3)
        on(k, s, OUT - 0.028, TOP, () => k.ball(0.036 + 0.016 * r(), { scale: [0.8, 0.55, 1.9], sub: d === 2 ? 3 : 2, lump: { amp: 0.25, freq: 26, seed: s }, kind: 'snow', color: 'snow' })); // prettier-ignore
  }
  // the roof: two wings of glass that lean toward each other, on posts that branch
  const wing = (w0, w1, y0, y1, o) =>
    k.sheet(
      (u, v) => {
        beside(ROOF.s0 + (ROOF.s1 - ROOF.s0) * u, w0 + (w1 - w0) * v, p);
        return [p.x, GROUND + y0 + (y1 - y0) * v, p.z];
      },
      d === 2 ? 14 : d ? 8 : 4,
      1,
      { thick: 0.007, kind: 'lacquer', color: 'glass', rough: 0.12, snow: 0.72, ...o },
    );
  wing(0.12, 0.3, ROOF.y + 0.058, ROOF.y);
  wing(0.3, 0.5, ROOF.y, ROOF.y + 0.066);
  if (d) {
    for (let i = 0; i <= 7; i++) {
      const s = ROOF.s0 + ((ROOF.s1 - ROOF.s0) * i) / 7;
      const q = (w, y) => { beside(s, w, p); return [p.x, GROUND + y, p.z]; }; // prettier-ignore
      k.tube([q(0.112, ROOF.y + 0.055), q(0.3, ROOF.y - 0.008), q(0.508, ROOF.y + 0.063)], 0.005, { straight: true, seg: d === 2 ? 8 : 5, ...steel }); // prettier-ignore
    }
    const along = (w, y, r, o) => k.tube(Array.from({ length: 9 }, (_, i) => { beside(ROOF.s0 + ((ROOF.s1 - ROOF.s0) * i) / 8, w, p); return [p.x, GROUND + y, p.z]; }), r, { straight: true, seg: d === 2 ? 8 : 5, ...steel, ...o }); // prettier-ignore
    along(0.3, ROOF.y - 0.012, 0.008);
    along(0.115, ROOF.y + 0.054, 0.005);
    along(0.505, ROOF.y + 0.062, 0.005);
    // the light under it
    along(0.3, ROOF.y - 0.024, 0.0045, { kind: 'neon', color: 'window', aux: 0 });
  }
  for (const s of POSTS)
    on(k, s, 0.33, TOP, () => {
      const H = ROOF.y - TOP;
      if (!d) return k.box(0.016, H, 0.016, { base: true, bevel: 0, ...steel });
      k.cyl(0.0115, 0.0095, H * 0.6, { base: true, seg: d === 2 ? 14 : 8, ...steel });
      for (const x of [1, -1]) k.tube([[0, H * 0.58, 0], [x * 0.03, H * 0.78, 0], [x * 0.125, H + (x > 0 ? 0.034 : 0.03), 0]], 0.0068, { seg: d === 2 ? 9 : 5, steps: 6, ...steel }); // prettier-ignore
      k.cyl(0.02, 0.018, 0.012, { base: true, seg: d === 2 ? 14 : 8, ...steel });
    });
  // the name, readable from the train and from the Dome
  const name = ctx.ink.region('station', 512, 72, (c, { w, h }) => {
    c.fillStyle = css('riverBlue');
    c.fillRect(0, 0, w, h);
    c.fillStyle = css('canvas');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, NAME, w * 0.94, h * 0.74, READ, 700);
    c.fillText(NAME, w / 2, h * 0.53);
  });
  const next = ctx.ink.region('station-next', 192, 72, (c, { w, h }) => board(c, w, h, 'SOON'));
  if (d) {
    for (const s of [S0 + 0.24, S1 - 0.2]) {
      on(k, s, 0.4, TOP, () => {
        for (const z of [-0.145, 0.145]) k.cyl(0.007, 0.006, 0.3, { at: [0, 0, z], base: true, seg: d === 2 ? 10 : 6, ...steel });
        k.box(0.32, 0.056, 0.012, {
          at: [0, 0.262, 0],
          rot: [0, PI / 2, 0],
          bevel: d === 2 ? 0.003 : 0,
          kind: 'paint',
          color: 'riverBlue',
          snow: 0.8,
          ink: name,
        });
        k.quad(0.31, 0.05, { at: [-0.0075, 0.262, 0], rot: [0, -PI / 2, 0], kind: 'paint', color: 'riverBlue', snow: 0, ink: name });
      });
    }
    on(k, STOP - 0.27, 0.3, ROOF.y - 0.075, () => {
      k.box(0.135, 0.052, 0.014, { bevel: d === 2 ? 0.003 : 0, kind: 'paint', color: 'ink', snow: 0 });
      for (const f of [0, PI])
        k.quad(0.127, 0.047, { at: [0, 0, f ? -0.0078 : 0.0078], rot: [0, f, 0], kind: 'window', color: 'amber', snow: 0, ink: next });
      for (const x of [-0.05, 0.05]) k.cyl(0.0022, 0.0022, 0.045, { at: [x, 0.048, 0], seg: 5, open: true, ...steel });
    });
    // a bench with a back, a heater one can warm one's hands at, a machine that sells tickets, a bin
    on(
      k,
      STOP + 0.13,
      0.405,
      TOP,
      () => {
        const wood = { kind: 'wood', color: 'cedarwood', snow: 0.1, bevel: d === 2 ? 0.0025 : 0 };
        for (let i = 0; i < 3; i++) k.box(0.022, 0.008, 0.34, { at: [0.012 - i * 0.025, 0.076, 0], ...wood, phase: i * 0.3 });
        for (let i = 0; i < 2; i++)
          k.box(0.007, 0.024, 0.34, { at: [-0.056, 0.105 + i * 0.031, 0], rot: [0, 0, 0.12], ...wood, phase: 0.2 + i * 0.4 });
        for (const z of [-0.14, 0.14]) k.box(0.07, 0.07, 0.01, { at: [-0.014, 0.036, z], bevel: 0, ...steel, snow: 0 });
      },
      0,
    );
    on(k, STOP - 0.42, 0.42, TOP, () => {
      k.box(0.05, 0.17, 0.075, { base: true, bevel: d === 2 ? 0.006 : 0, kind: 'metal', color: 'silver', snow: 0.3 });
      for (let i = 0; i < 4; i++)
        k.box(0.004, 0.007, 0.055, { at: [0.0262, 0.095 + i * 0.017, 0], bevel: 0, kind: 'neon', color: 'ember', aux: 0.1 });
      if (d === 2)
        k.cyl(0.008, 0.008, 0.005, { at: [0.027, 0.066, 0.012], rot: [0, 0, PI / 2], seg: 12, kind: 'paint', color: 'signal', snow: 0 });
    });
    on(k, STOP - 0.25, 0.415, TOP, () => {
      k.box(0.052, 0.165, 0.062, { base: true, bevel: d === 2 ? 0.005 : 0, kind: 'paint', color: 'riverBlue', snow: 0.8 });
      k.box(0.004, 0.05, 0.046, { at: [0.0265, 0.12, 0], bevel: 0, kind: 'window', color: 'canvas', snow: 0 });
      if (d === 2)
        for (let i = 0; i < 3; i++)
          k.box(0.004, 0.006, 0.02, { at: [0.0265, 0.08 - i * 0.014, 0], bevel: 0, kind: 'metal', color: 'silver', snow: 0 });
    });
    on(k, STOP + 0.62, 0.415, TOP, () =>
      k.cyl(0.021, 0.025, 0.08, { base: true, seg: d === 2 ? 16 : 9, kind: 'paint', color: 'pine', snow: 0.9 }),
    );
    // a rail along the back, where people lean and look at the Dome. It is open where the way in is
    for (const [a, b] of [
      [S0 + 0.08, STOP - 0.16],
      [STOP + 0.34, S1 - 0.04],
    ]) {
      const m = Math.round((b - a) / 0.13),
        line = (y, r) => k.tube(Array.from({ length: m + 1 }, (_, i) => { beside(a + ((b - a) * i) / m, OUT - 0.008, p); return [p.x, GROUND + TOP + y, p.z]; }), r, { straight: true, seg: d === 2 ? 8 : 5, ...steel }); // prettier-ignore
      line(0.105, 0.0055);
      line(0.055, 0.0032);
      for (let i = 0; i <= m; i++)
        on(k, a + ((b - a) * i) / m, OUT - 0.008, TOP, () =>
          k.cyl(0.0042, 0.0042, 0.105, { base: true, seg: d === 2 ? 8 : 5, open: true, ...steel }),
        );
    }
    // lamps at both ends
    for (const s of [S0 + 0.06, S1 - 0.02])
      on(k, s, 0.425, TOP, () => {
        k.cyl(0.0085, 0.006, 0.44, { base: true, seg: d === 2 ? 10 : 6, ...steel });
        k.tube([[0, 0.43, 0], [0.03, 0.455, 0], [0.085, 0.45, 0]], 0.0055, { seg: d === 2 ? 8 : 5, steps: 6, ...steel }); // prettier-ignore
        k.box(0.06, 0.008, 0.026, { at: [0.1, 0.449, 0], bevel: d === 2 ? 0.003 : 0, ...steel, snow: 0.9 });
        k.box(0.05, 0.004, 0.02, { at: [0.1, 0.4435, 0], bevel: 0, kind: 'neon', color: 'window', aux: 0 });
      });
  }
}

export default {
  id: 'station',
  anchor: { x: 0, z: 0, h: 0, y: 0 },
  lod: [1.9, 7.5],
  static: build,
  setup(ctx, h) {
    const place = (s, w, y) => {
      beside(s, w, p);
      return [p.x, GROUND + y, p.z];
    };
    for (const s of [S0 + 0.06, S1 - 0.02]) h.lamp({ at: place(s, 0.32, TOP + 0.44), color: 'window', power: 0.8, radius: 0.9 });
    h.lamp({ at: place(STOP - 0.05, 0.3, ROOF.y - 0.02), color: 'window', power: 0.7, radius: 0.8 });
    let says = 'SOON';
    const queue = makeQueue(ctx, TOP);
    h.api.queue = queue;
    /** What the board says about the next train. It does not promise anything it cannot keep. */
    h.api.say = (line) => {
      if (line === says) return;
      says = line;
      ctx.ink.region('station-next', 192, 72, (c, { w, h: H }) => board(c, w, H, says));
      ctx.ink.paint('station-next');
    };
    h.touch({
      id: 'station',
      name: `${NAME} station`,
      meaning: 'The CTrain stops right behind the Dome. Touch it, and you are aboard.',
      at: place(STOP, 0.3, TOP + 0.2),
      r: 0.55,
      order: 31,
      focus: { dist: 2.5, az: -2.35, el: 0.42 },
      act: () => ctx.train.ride?.(),
    });
    return {
      update: (dt) => queue.update(dt),
      dispose: () => queue.dispose(),
    };
  },
};
