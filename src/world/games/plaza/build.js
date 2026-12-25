import { mixColor } from '../../../core/kit.js';
import { clamp, lerp, noise3, rng } from '../../../core/random.js';
import { person } from '../../people/people.js';
import { bar, block, cap, groundOf, heap, hoop, icicles, planks, post } from '../../stampede/lib/parts.js';
import { bead, bulb, lantern, lights } from '../../stampede/lib/lights.js';
import { ARCH, BRICK, FLOOR, PILLAR, RINK, YOURS, boards, inside, paved, row, unswept } from './shape.js';
import { beside, cell, ink, yours } from './ink.js';
import { peg } from '../lib/peg.js';

// Olympic Plaza as it stands: a floor of bricks with names in them, the ice with its stone edge, a row of open arches behind it with a bulb wherever there is
// room for one, the podium where the medals were handed out, a warm hut, two benches, and lights strung over everything.
const { sin, cos, PI, max, min, abs, floor } = Math;
const STONE = { kind: 'stone', color: mixColor('sandstone', 'canvas', 0.42), grain: 'x' },
  BANNERS = ['turquoise', 'amber', 'riverBlue', 'wine', 'turquoise', 'amber'];
/** Where the poles for the lights stand, and the hut. */
export const POLES = [
    [-0.98, 0.62],
    [0.72, 0.86],
  ],
  HUT = { x: 1.0, z: 0.03, h: -0.98, w: 0.46, d: 0.3, eaves: 0.27, ridge: 0.45 };

/** Where the smoke comes out of the hut. */
export const chimney = () => {
  const a = -HUT.w * 0.27,
    b = -0.05;
  return [HUT.x + a * cos(HUT.h) + b * sin(HUT.h), HUT.ridge + 0.17, HUT.z - a * sin(HUT.h) + b * cos(HUT.h)];
};

export function build(k, ctx, h) {
  const ground = groundOf(ctx, h);
  floorOf(k, ctx, ground);
  edge(k, ground);
  arches(k, ctx, ground);
  podium(k, ctx);
  hut(k, ctx, ground);
  seats(k, ground);
  overhead(k, ground);
}

// ---- the floor ------------------------------------------------------------------------------------
function floorOf(k, ctx, ground) {
  const { x: X, z0, z1, y } = FLOOR;
  if (!k.d) {
    // from afar a patch of warm red under the snow
    k.sheet((u, v) => [lerp(-X, X, u) * 0.9, y, lerp(z1, 0.33, v)], 6, 3, { kind: 'stone', color: 'brick', snow: 0.42 });
    k.sheet((u, v) => [lerp(-X, X, u) * 0.96, y, lerp(0.33, z0, v)], 4, 3, { kind: 'stone', color: 'brick', snow: 0.8 });
    return;
  }
  const r = rng('plaza:bricks'),
    { l, w, gap } = BRICK,
    names = ink(ctx, 'names'),
    mine = yours(ctx),
    rows = floor((z1 - z0) / w),
    cols = Math.ceil((2 * X) / l) + 1;
  let last = 0;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i <= cols; i++) {
      const cx = -X + (i + (j % 2) / 2) * l - 0.03,
        cz = z0 + (j + 0.5) * w,
        in0 = paved(cx, cz);
      if (in0 < 0.012 || inside(cx, cz) > -0.055) continue;
      const own = abs(cx - YOURS.x) < l * 0.5 && abs(cz - YOURS.z) < w * 0.5,
        hx = (l - gap) / 2,
        hz = (w - gap) / 2,
        sunk = own ? 0.0012 : (r() - 0.5) * 0.003,
        turn = (r() - 0.5) * 0.03,
        tone = r(),
        color = own ? mixColor('brick', 'sandstone', 0.34) : tone < 0.5 ? mixColor('brick', 'leatherDark', tone * 0.62) : mixColor('brick', 'sandstone', (tone - 0.5) * 0.44), // prettier-ignore
        c = cos(turn),
        s = sin(turn),
        // the names are where people can read them, and turned so that one reads them on the way in
        written = own || (cz > 0.36 && in0 > 0.05);
      let n = floor(r() * 48);
      if (n === last) n = (n + 7) % 48;
      last = n;
      if (!own && abs(cz - YOURS.z) < w * 0.5 && abs(cx - YOURS.x) < l * 1.5) n = beside(cx < YOURS.x ? 0 : 1);
      const [u0, v0, u1, v1] = own ? [0, 0, 1, 1] : cell(n),
        raw = { p: [], n: [], g: [], t: [], i: [0, 1, 2, 0, 2, 3] },
        put = (x, yy, z, nx, ny, nz, u, v) => {
          raw.p.push(cx + x * c + z * s, y + sunk + yy, cz - x * s + z * c);
          raw.n.push(nx, ny, nz);
          raw.g.push(cx + x, cz + z);
          raw.t.push(u, v);
        },
        e = k.d === 2 ? 0.0035 : 0; // the edge is worn round
      put(-hx + e, 0, hz - e, 0, 1, 0, u0, v0);
      put(hx - e, 0, hz - e, 0, 1, 0, u1, v0);
      put(hx - e, 0, -hz + e, 0, 1, 0, u1, v1);
      put(-hx + e, 0, -hz + e, 0, 1, 0, u0, v1);
      if (e) {
        const q = [[-1, 1], [1, 1], [1, -1], [-1, -1]]; // prettier-ignore
        for (let a = 0; a < 4; a++) {
          const [ax, az] = q[a],
            [bx, bz] = q[(a + 1) % 4],
            nx = (ax + bx) / 2,
            nz = (az + bz) / 2,
            o = raw.p.length / 3;
          put(ax * (hx - e), 0, az * (hz - e), nx * 0.5, 0.86, nz * 0.5, -1, -1);
          put(ax * hx, -0.007, az * hz, nx * 0.8, 0.6, nz * 0.8, -1, -1);
          put(bx * hx, -0.007, bz * hz, nx * 0.8, 0.6, nz * 0.8, -1, -1);
          put(bx * (hx - e), 0, bz * (hz - e), nx * 0.5, 0.86, nz * 0.5, -1, -1);
          raw.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
      if (!written) delete raw.t;
      const snow = own ? 0 : clamp(unswept(cx, cz) + (noise3(cx * 5, 3, cz * 5) - 0.5) * 0.5) * (0.85 + 0.3 * r());
      k.emit(raw, {
        kind: 'stone',
        color,
        snow: min(1, 0.1 + snow),
        rough: 0.8,
        phase: r(),
        ink: written ? (own ? mine : names) : undefined,
        engrave: written,
      });
    }
  // sand between them, and the bed they lie in
  k.sheet((u, v) => [lerp(-X, X, u) * 0.985, y - 0.0045, lerp(z1, z0, v) * 0.985], 2, 2, { kind: 'earth', color: mixColor('path', 'soil', 0.5), snow: 0.5, shade: () => 0.8, exact: true }); // prettier-ignore
  // what the shovels pushed aside
  for (const [x, z, rx, rz, high, seed, turn] of [
    [-1.12, 0.36, 0.2, 0.32, 0.085, 1, 0.1],
    [-1.02, -0.45, 0.17, 0.26, 0.07, 2, -0.3],
    [1.06, 0.7, 0.2, 0.24, 0.1, 3, 0.5],
    [0.18, 1.12, 0.3, 0.12, 0.055, 4, 0],
    [-0.72, 1.08, 0.22, 0.13, 0.06, 5, -0.2],
    [0.98, -0.62, 0.22, 0.17, 0.07, 6, 0.2],
  ])
    heap(k, x, z, rx, rz, high, ground, { seed, turn });
}

// ---- round the ice --------------------------------------------------------------------------------
/** A low wall of stone with a round top: one sits on it to lace up. */
function edge(k) {
  const n = [3, 5, 9][k.d],
    inn = boards(0.002, n),
    out = boards(0.062, n),
    prof = k.d === 2 ? [[0, 0], [0, 0.046], [0.12, 0.054], [0.88, 0.054], [1, 0.046], [1, 0]] : [[0, 0], [0, 0.054], [1, 0.054], [1, 0]], // prettier-ignore
    m = inn.length,
    raw = { p: [], n: [], g: [], i: [] };
  let run = 0;
  for (let i = 0; i <= m; i++) {
    const a = inn[i % m],
      b = out[i % m],
      before = inn[(i + m - 1) % m];
    if (i) run += Math.hypot(a[0] - before[0], a[1] - before[1]);
    for (let j = 0; j + 1 < prof.length; j++) {
      const [t0, y0] = prof[j],
        [t1, y1] = prof[j + 1],
        d = Math.hypot((t1 - t0) * 0.06, y1 - y0),
        o = -(y1 - y0) / d, // outward part of the normal
        up = ((t1 - t0) * 0.06) / d;
      for (const [t, y] of [prof[j], prof[j + 1]]) {
        raw.p.push(lerp(a[0], b[0], t), y, lerp(a[1], b[1], t));
        raw.n.push(a[2] * o, up, a[3] * o);
        raw.g.push(run, t * 0.06 + y);
      }
    }
  }
  const s = (prof.length - 1) * 2;
  for (let i = 0; i < m; i++)
    for (let j = 0; j < s; j += 2) {
      const a = i * s + j,
        b = a + s;
      raw.i.push(a, a + 1, b + 1, a, b + 1, b);
    }
  k.emit(raw, { ...STONE, snow: 0.55, bevel: 0 });
  // the ice for the desk; near by ice.js lies over it
  const pts = boards(0.01, n),
    disc = { p: [0, RINK.y - 0.004, RINK.mid], n: [0, 1, 0], g: [0, 0], i: [] };
  pts.forEach(([x, z], i) => {
    disc.p.push(x, RINK.y - 0.004, z);
    disc.n.push(0, 1, 0);
    disc.g.push(x, z);
    disc.i.push(0, ((i + 1) % pts.length) + 1, i + 1);
  });
  k.emit(disc, { kind: 'ice', color: mixColor('ice', 'sky', 0.55), snow: 0.12, rough: 0.1 });
}

// ---- the arches -----------------------------------------------------------------------------------
function arches(k, ctx, ground) {
  const { n, w, spring, r, top, deep } = ARCH,
    steps = [6, 9, 16][k.d],
    curve = (R, from = 0, to = PI) =>
      Array.from({ length: steps + 1 }, (_, i) => [cos(lerp(from, to, i / steps)) * R, spring + sin(lerp(from, to, i / steps)) * R]);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * w,
      { z, h } = row(x);
    k.at([x, 0, z], [0, h, 0], () => {
      k.extrude([...curve(r), [-w / 2 - 0.004, spring], [-w / 2 - 0.004, top], [w / 2 + 0.004, top], [w / 2 + 0.004, spring]], deep, {
        ...STONE,
        bevel: k.d === 2 ? 0.004 : 0,
      });
      if (k.d) {
        // round the arch a moulding, and a keystone
        hoop(k, r + 0.013, [0.011, deep / 2 + 0.008], {
          at: [0, spring, 0],
          arc: PI,
          around: [6, 12, 22],
          sides: [4, 4, 4],
          ...STONE,
          flat: true,
        });
        block(k, 0.034, 0.05, deep + 0.026, { at: [0, spring + r + 0.02, 0], ...STONE, bevel: 0.004 });
      }
      // the cornice and its snow
      block(k, w + 0.01, 0.024, deep + 0.04, { at: [0, top + 0.012, 0], ...STONE, bevel: 0.005 });
      cap(k, [0, top + 0.023, 0], w / 2 + 0.004, deep / 2 + 0.018, 0.022, { seed: i });
      if (k.d) icicles(k, [-w / 2, top, deep / 2 + 0.018], [w / 2, top, deep / 2 + 0.018], 8, 0.035, i + 3);
      // bulbs follow the curve, in front and, for whoever comes from the hill, behind
      const N = k.d ? 9 : 3;
      for (let j = 0; j < N; j++) {
        const a = lerp(0.06, PI - 0.06, j / (N - 1)),
          at = (s) => [cos(a) * (r + 0.013), spring + sin(a) * (r + 0.013), s * (deep / 2 + 0.017)];
        bulb(k, at(1), 0.0088, 'lantern', { phase: (j * 0.37 + i * 0.2) % 1 });
        if (k.d) bead(k, at(-1), 0.0088, { phase: (j * 0.37 + i * 0.2) % 1 });
      }
      // and in the middle of each a lamp
      if (k.d) bar(k, [0, spring + r, 0], [0, spring + 0.075, 0], 0.0022);
      lamp(k, [0, spring + 0.045, 0]);
    });
  }
  for (let i = 0; i <= n; i++) {
    const x = (i - n / 2) * w,
      { z, h } = row(x),
      y0 = ground(x, z) - 0.03;
    k.at([x, 0, z], [0, h, 0], () => {
      block(k, 0.108, 0.07 - y0, 0.108, { at: [0, (0.07 + y0) / 2, 0], ...STONE, bevel: 0.005 });
      if (k.d)
        k.lathe(k.d === 2 ? [[PILLAR + 0.012, 0.07], [PILLAR + 0.013, 0.079], [PILLAR + 0.004, 0.088], [PILLAR, 0.096], [PILLAR * 0.88, spring - 0.05], [PILLAR + 0.002, spring - 0.044], [PILLAR + 0.013, spring - 0.026], [PILLAR + 0.013, spring - 0.022]] : [[PILLAR + 0.013, 0.07], [PILLAR, 0.096], [PILLAR * 0.88, spring - 0.05], [PILLAR + 0.013, spring - 0.024]], { seg: 20, ...STONE, snow: 0.3 }); // prettier-ignore
      else k.cyl(PILLAR, PILLAR * 0.9, spring - 0.09, { at: [0, spring / 2 + 0.02, 0], seg: 16, open: true, ...STONE, snow: 0.3 });
      if (k.d) {
        block(k, 0.1, 0.026, 0.1, { at: [0, spring - 0.011, 0], ...STONE, bevel: 0.004 });
        heap(k, 0, 0.03, 0.12, 0.11, 0.05, (a, b) => ground(x + a, z + b), { seed: i + 9 });
      }
      // a banner in the colours of that winter
      const color = BANNERS[i];
      k.at([0, 0.43, 0.052], null, () => {
        k.sheet((u, v) => [(u - 0.5) * 0.066, (v - 0.5) * 0.25, 0.004 + 0.004 * sin(u * 5 + v * 7 + i)], [1, 2, 4][k.d], [1, 3, 6][k.d], {
          two: true,
          exact: true,
          kind: 'cloth',
          color,
          snow: 0,
          wind: (a, b) => clamp(0.16 - b * 0.9) * 0.5,
          phase: i * 0.17,
          tint: k.d ? (a, b) => (abs(b + 0.075) < 0.011 || abs(b + 0.048) < 0.006 ? 'felt' : null) : undefined,
        });
        if (k.d) for (const s of [-1, 1]) bar(k, [-0.04, s * 0.125, 0.004], [0.04, s * 0.125, 0.004], 0.003, { color: 'brass' });
      });
      // on the cornice a ball of stone, and a pennant over it
      if (k.d === 2)
        k.lathe([[0.022, top + 0.02], [0.022, top + 0.034], [0.011, top + 0.04], [0.024, top + 0.055], [0.0265, top + 0.07], [0.02, top + 0.088], [0, top + 0.096]], { seg: 14, ...STONE, crease: 1.2 }); // prettier-ignore
      else if (k.d) k.ball(0.028, { at: [0, top + 0.064, 0], sub: 1, ...STONE });
      bar(k, [0, top + 0.02, 0], [0, top + 0.31, 0], 0.0042, { kind: 'wood', color: 'felt', sides: [3, 5, 8] });
      pennant(k, [0, top + 0.27, 0], ['wine', 'riverBlue', 'amber', 'turquoise', 'felt', 'riverBlue'][i], i);
    });
  }
}
/** A long pointed flag that flies to the right. */
export function pennant(k, at, color, i = 0, l = 0.17, w = 0.066) {
  k.sheet((u, v) => [u * l, (v - 0.5) * w * (1 - u * 0.92), 0.006 * sin(u * 6 + i)], [2, 4, 9][k.d], [1, 1, 3][k.d], {
    at,
    exact: true,
    two: true,
    kind: 'cloth',
    color,
    snow: 0,
    wind: (x) => clamp((x / l) * 0.95),
    phase: (i * 0.29) % 1,
  });
}
function lamp(k, at) {
  if (!k.d) return void bead(k, at, 0.026, { kind: 'neon', color: 'window' });
  k.ball(0.024, { at, sub: k.d === 2 ? 2 : 1, kind: 'neon', color: 'window', snow: 0 });
  k.cyl(0.012, 0.007, 0.012, { at: [at[0], at[1] + 0.027, at[2]], seg: 10, kind: 'metal', color: 'iron', snow: 0.3 });
}

/** Two, one, three. In 1988 the medals were handed out here, every evening, and the whole town came. */
function podium(k, ctx) {
  const z = row(0).z + 0.15,
    n = ink(ctx, 'numbers'),
    W = 0.13,
    white = { kind: 'paint', color: 'felt', bevel: 0.004, snow: 0.7 };
  for (const [i, y] of [
    [0, 0.075],
    [1, 0.115],
    [2, 0.05],
  ]) {
    const x = (i - 1) * W;
    block(k, W - 0.002, y, 0.12, { at: [x, FLOOR.y + y / 2, z], ...white });
    if (k.d) {
      const U = (n.u1 - n.u0) / 3;
      k.quad(0.042, 0.042, {
        at: [x, FLOOR.y + y - 0.026, z + 0.0608],
        kind: 'paint',
        color: 'felt',
        ink: { ...n, u0: n.u0 + U * i, u1: n.u0 + U * (i + 1) },
        snow: 0,
      });
    }
  }
  // the best place is taken
  if (!k.d) peg(k, { at: [0, FLOOR.y + 0.115, z], scale: 0.64, top: 'amber', hat: 'riverBlue' });
  else
    person(k, {
      at: [0, FLOOR.y + 0.115, z],
      h: 0.12,
      seed: 63,
      as: 'winter',
      scale: 0.64,
      move: 'cheer',
      t: 0.32,
      topColor: 'amber',
      hatColor: 'riverBlue',
      hat: 'toque',
      beard: '',
      locks: 'long',
      glasses: false,
    });
}

// ---- the hut --------------------------------------------------------------------------------------
function hut(k, ctx, ground) {
  const { x, z, h, w, d, eaves, ridge } = HUT,
    log = mixColor('cedarwood', 'weathered', 0.3),
    y0 = min(ground(x, z), 0) - 0.02;
  heap(k, x + 0.1, z - 0.08, 0.36, 0.34, 0.07, ground, { seed: 31, hollow: 0.5 });
  k.at([x, 0, z], [0, h, 0], () => {
    // walls of round logs
    const rows = k.d === 2 ? 8 : k.d ? 5 : 1,
      s = (eaves - y0) / rows;
    if (!k.d) block(k, w, eaves - y0, d, { at: [0, (eaves + y0) / 2, 0], kind: 'wood', color: log, grain: 'x' });
    else {
      block(k, w - 0.012, eaves - y0, d - 0.012, { at: [0, (eaves + y0) / 2, 0], kind: 'wood', color: 'walnut', grain: 'x', bevel: 0 });
      for (let j = 0; j < rows; j++) {
        const y = y0 + (j + 0.5) * s,
          o = {
            kind: 'wood',
            color: mixColor(log, 'weathered', noise3(j * 3.1, 2, 5) * 0.8),
            seg: k.d === 2 ? 9 : 10,
            steps: 1,
            straight: true,
            snow: 0.35,
          };
        for (const q of [-1, 1]) {
          k.tube([[-w / 2 - 0.028, y, (q * d) / 2], [w / 2 + 0.028, y, (q * d) / 2]], s * 0.52, o); // prettier-ignore
          k.tube([[(q * w) / 2, y + s * 0.5, -d / 2 - 0.028], [(q * w) / 2, y + s * 0.5, d / 2 + 0.028]], s * 0.52, o); // prettier-ignore
        }
      }
    }
    // the gables
    for (const q of [-1, 1])
      k.extrude([[-d / 2, 0], [d / 2, 0], [0, ridge - eaves]], 0.014, { at: [(q * (w - 0.014)) / 2, eaves, 0], rot: [0, PI / 2, 0], kind: 'wood', color: 'cedarwood', grain: 'y' }); // prettier-ignore
    // the roof, and what lies on it
    const run = d / 2 + 0.06,
      rise = ridge - eaves,
      slope = Math.atan2(rise, d / 2),
      len = run / cos(slope);
    for (const q of [-1, 1]) {
      const at = [0, ridge - (sin(slope) * len) / 2 + 0.008, (q * cos(slope) * len) / 2];
      block(k, w + 0.11, 0.014, len, { at, rot: [q * slope, 0, 0], kind: 'wood', color: 'weathered', grain: 'z', bevel: 0.003 });
      k.sheet(
        (u, v) => {
          const a = u * 2 - 1,
            b = v,
            e = (max(0, 1 - abs(a) ** 6) * max(0, 1 - b ** 7)) ** 0.5,
            n = 0.75 + 0.5 * noise3(a * 3 + q * 5, 1, b * 3);
          return [a * (w / 2 + 0.05), 0.006 + 0.042 * e * n, q * (b * len * 0.985 - len / 2) * (q > 0 ? 1 : 1)];
        },
        ...[[3, 2], [8, 4], [18, 9]][k.d], // prettier-ignore
        { at, rot: [q * slope, 0, 0], exact: true, two: true, kind: 'snow', color: 'snow', aux: (px, py) => (py + 0.004) / 0.2 },
      );
    }
    if (k.d) icicles(k, [-w / 2 - 0.04, eaves - 0.045, d / 2 + 0.056], [w / 2 + 0.04, eaves - 0.045, d / 2 + 0.056], 12, 0.045, 5);
    // a stove pipe
    k.cyl(0.017, 0.017, 0.2, { at: [-w * 0.27, ridge + 0.03, -0.05], seg: 12, open: true, kind: 'metal', color: 'iron', snow: 0.1 });
    k.cyl(0.03, 0.012, 0.022, { at: [-w * 0.27, ridge + 0.146, -0.05], seg: 12, kind: 'metal', color: 'iron', snow: 0.8 });
    // door, window, sign
    const f = d / 2 + (k.d ? s * 0.52 : 0.004);
    block(k, 0.098, 0.2, 0.012, { at: [-0.115, y0 + 0.13, f], kind: 'paint', color: 'riverBlue', bevel: 0.002, grain: 'y' });
    window_(k, [0.075, 0.155, f], 0.155, 0.1);
    if (k.d) {
      k.ball(0.0055, { at: [-0.077, y0 + 0.125, f + 0.009], sub: 1, kind: 'metal', color: 'brass', snow: 0 });
      // a wreath on the door
      hoop(k, 0.02, [0.007, 0.006], {
        at: [-0.115, y0 + 0.178, f + 0.009],
        around: [6, 10, 18],
        kind: 'leaf',
        color: 'pineLight',
        snow: 0.4,
        wob: 0.003,
      });
      if (k.d === 2)
        for (let i = 0; i < 6; i++)
          bead(k, [-0.115 + cos(i * 1.05) * 0.02, y0 + 0.178 + sin(i * 1.05) * 0.02, f + 0.0165], 0.003, {
            kind: 'lacquer',
            color: 'crimson',
            phase: 0.2,
          });
    }
    block(k, 0.27, 0.098, 0.01, {
      at: [0.0, eaves + 0.05, d / 2 + 0.064],
      rot: [-0.1, 0, 0],
      kind: 'paint',
      color: 'riverBlue',
      ink: ink(ctx, 'hut'),
      bevel: 0.002,
      glow: 0.05,
    });
    if (k.d) {
      for (const q of [-1, 1]) bar(k, [q * 0.11, eaves + 0.02, d / 2 + 0.058], [q * 0.11, eaves + 0.0, d / 2], 0.003);
      lantern(k, [-0.2, 0.15, f + 0.022], 0.055);
      bar(k, [-0.2, 0.215, f - 0.004], [-0.2, 0.215, f + 0.026], 0.0022);
      // skates for hire, on a rail under the window
      block(k, 0.17, 0.008, 0.03, { at: [0.075, 0.093, f + 0.014], kind: 'wood', color: 'board', bevel: 0.002 });
      const N = k.d === 2 ? 5 : 3;
      for (let i = 0; i < N; i++)
        boot(k, [0.075 + ((i + 0.5) / N - 0.5) * 0.16, 0.082, f + 0.024], ['felt', 'leatherDark', 'riverBlue', 'felt', 'ink'][i]);
      // wood for the stove
      woodpile(k, [w / 2 + 0.055, y0 + 0.02, 0.02]);
    }
  });
}
function window_(k, at, w, h) {
  k.at(at, null, () => {
    k.quad(w, h, { at: [0, 0, 0.002], kind: 'window', color: 'window', snow: 0, aux: 0.4 });
    if (!k.d) return;
    const o = { kind: 'paint', color: 'felt', bevel: 0.0015 };
    for (const s of [-1, 1]) {
      block(k, w + 0.02, 0.011, 0.014, { at: [0, (s * h) / 2, 0.005], ...o });
      block(k, 0.011, h, 0.014, { at: [(s * w) / 2, 0, 0.005], ...o });
    }
    block(k, 0.005, h, 0.008, { at: [0, 0, 0.005], ...o });
    block(k, w, 0.005, 0.008, { at: [0, 0.008, 0.005], ...o });
    cap(k, [0, h / 2 + 0.005, 0.007], w / 2 + 0.008, 0.008, 0.009, { tris: [[2, 1], [4, 2], [9, 4]][k.d] }); // prettier-ignore
  });
}
/** One skate that hangs by its laces. */
function boot(k, at, color) {
  k.at(at, [0, PI / 2 + 0.2, 0.1], () => {
    k.tube([[0, 0, -0.004], [0.001, -0.012, -0.004], [0.001, -0.021, 0.002], [0, -0.0235, 0.015]], (t) => 0.0066 - 0.0012 * t, { seg: 8, steps: 7, kind: 'leather', color, snow: 0 }); // prettier-ignore
    block(k, 0.0018, 0.007, 0.03, { at: [0, -0.034, 0.004], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
  });
}
function woodpile(k, at) {
  k.at(at, null, () => {
    const o = { kind: 'wood', color: 'bark', seg: 8, snow: 0.6 };
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 7 - (j % 2); i++) {
        if (k.d < 2 && (i + j) % 2) continue;
        const q = 0.0155 + 0.003 * noise3(i * 2.1, j * 3.7, 1);
        k.cyl(q, q, 0.075, {
          at: [0, j * 0.028, -0.1 + (i + (j % 2) / 2) * 0.033],
          rot: [0, 0, PI / 2],
          ...o,
          phase: (i * 0.3 + j * 0.17) % 1,
        });
      }
    cap(k, [0, 0.1, 0], 0.036, 0.11, 0.024, { seed: 3 });
  });
}

// ---- where one sits -------------------------------------------------------------------------------
function seats(k, ground) {
  const bench = (x, z, h, l = 0.36) => {
    const y = max(ground(x, z), FLOOR.y);
    k.at([x, y, z], [0, h, 0], () => {
      for (const s of [-1, 1]) block(k, 0.05, 0.085, 0.09, { at: [s * l * 0.34, 0.0425, 0], ...STONE, bevel: 0.006 });
      planks(k, {
        at: [0, 0.095, 0],
        rot: [-PI / 2, 0, 0],
        w: l,
        h: 0.105,
        n: 3,
        t: 0.016,
        along: 'x',
        color: 'cedarwood',
        other: 'board',
        seed: x * 9,
      });
    });
  };
  bench(-0.98, -0.12, PI / 2 + 0.12, 0.4);
  bench(0.62, 0.52, PI + 0.3, 0.34);
  // one laces up, one has done enough for today
  const seat = 0.105 + FLOOR.y;
  if (!k.d) {
    peg(k, { at: [-0.97, seat - 0.11, -0.2], h: PI / 2 + 0.1, top: 'turquoise', hat: 'wine', sit: true });
    peg(k, { at: [-0.985, seat - 0.11, 0], h: PI / 2 + 0.35, top: 'denim', hat: 'felt', sit: true });
    return;
  }
  person(k, { at: [-0.97, seat - 0.11, -0.2], h: PI / 2 + 0.1, seed: 21, as: 'winter', move: 'sit', t: 1, o: { h: 0.11 }, topColor: 'turquoise', top: 'parka', trim: 'wine', hat: 'toque', hatColor: 'wine', feet: 'skates', footColor: 'felt' }); // prettier-ignore
  person(k, { at: [-0.985, seat - 0.11, 0.0], h: PI / 2 + 0.35, seed: 5, as: 'western', move: lacing, topColor: 'denim', top: 'coat', hatColor: 'felt', feet: 'skates', footColor: 'ink', hands: 'leather' }); // prettier-ignore
  // his boots wait under the bench
  for (const s of [0, 0.034])
    k.ball(0.015, {
      at: [-1.03 - s * 0.2, FLOOR.y + 0.011, 0.055 + s],
      scale: [1.6, 0.8, 0.8],
      sub: 2,
      kind: 'leather',
      color: 'leather',
      snow: 0.3,
    });
  // a shovel for the ice, left standing in a bank of snow
  k.at([1.0, 0.09, 0.74], [0.2, 0.6, 0.16], () => {
    k.tube([[0, 0, 0], [0, 0.3, 0]], 0.0055, { straight: true, steps: 1, seg: 8, kind: 'wood', color: 'board' }); // prettier-ignore
    block(k, 0.13, 0.08, 0.007, { at: [0, 0.0, 0.004], kind: 'metal', color: 'riverBlue', bevel: 0.002, snow: 0.5 });
    bar(k, [-0.026, 0.302, 0], [0.026, 0.302, 0], 0.0055, { kind: 'wood', color: 'board' });
  });
}
/** Bent over one's own feet. */
const lacing = (b) => {
  b.hips.y = 0.11 - 0.165;
  b.chest.rx = 0.72;
  b.head.rx = 0.2;
  b.legL.rx = -1.5;
  b.shinL.rx = 1.35;
  b.legR.rx = -1.5;
  b.shinR.rx = 1.2;
  b.legL.rz = 0.1;
  b.legR.rz = -0.1;
  b.armL.rx = -0.95;
  b.armR.rx = -0.95;
  b.foreL.rx = -0.25;
  b.foreR.rx = -0.25;
};

// ---- overhead -------------------------------------------------------------------------------------
export const HIGH = 0.92;
function overhead(k, ground) {
  const ends = [-ARCH.n / 2, ARCH.n / 2].map((i) => {
    const x = i * ARCH.w;
    return [x, ARCH.top - 0.01, row(x).z + 0.05];
  });
  for (const [x, z] of POLES) {
    post(k, x, z, ground(x, z) - 0.04, HIGH, 0.0125, { round: true, color: 'riverBlue', kind: 'lacquer', seg: 12 });
    k.ball(0.02, { at: [x, HIGH + 0.012, z], sub: 2, kind: 'metal', color: 'brass' });
    heap(k, x, z, 0.1, 0.09, 0.045, ground, { seed: x * 7 });
  }
  const tops = POLES.map(([x, z]) => [x, HIGH - 0.02, z]),
    o = { r: 0.0115, colors: ['lantern', 'window', 'amber'] };
  lights(k, ends[0], tops[0], { n: 11, sag: 0.13, ...o });
  lights(k, ends[1], tops[1], { n: 13, sag: 0.15, ...o });
  lights(k, tops[0], tops[1], { n: 13, sag: 0.15, ...o });
  // two more over the ends of the ice; the middle stays free, for whoever wants to see what is written on it
  if (!k.d) return;
  for (const [i, top] of [
    [1, tops[0]],
    [4, tops[1]],
  ]) {
    const x = (i - ARCH.n / 2) * ARCH.w;
    lights(k, [x, ARCH.top - 0.01, row(x).z + 0.05], top, { n: 13, sag: 0.15, ...o });
  }
}
