// The inside of the Saddledome: ten rows round the floor, the walk between the lower and the upper bowl, the wall behind the last row, and what hangs under
// the roof. The numbers are in shape.js. Seen only while the roof is clear (dome.system.js).
import { smoothstep } from '../../core/random.js';
import { mixColor } from '../../core/kit.js';
import { READ, SHOW, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { AISLE, AISLES, BACK, FLOOR, GATE, LOWER, ROWS, rowAt, seats } from './shape.js';
import { BANNERS, BANNER_89, COLUMNS, TAU, bannerAt, columnAt, saddle } from './outline.js';
import { MARK } from './water.js';
import { HOME } from './dome.piece.js';

const { sin, cos, PI } = Math;
const WALL = 3.7;

/** A strip round the bowl between two curves, each a function of the angle that gives [r, y]. Seen from the middle. */
const strip = (k, n, lo, hi, o, a0 = 0, a1 = TAU) =>
  k.sheet(
    (u, v) => {
      const a = a1 - (a1 - a0) * u,
        [r0, y0] = lo(a),
        [r1, y1] = hi(a),
        r = r0 + (r1 - r0) * v;
      return [sin(a) * r, y0 + (y1 - y0) * v, cos(a) * r];
    },
    n,
    1,
    { exact: true, snow: 0, ...o },
  );
const hash = (i) => {
  const s = sin(i * 127.1 + 3.7) * 43758.5453;
  return s - Math.floor(s);
};

function steps(k) {
  const { d } = k,
    n = [32, 56, 112][d],
    grey = { kind: 'concrete', aux: 1, color: 'concreteDark', phase: 0.3 };
  if (!d) {
    // from the desk: rings of red and amber
    for (let i = 0; i < ROWS; i++) {
      const at = (e) => (a) => {
        const q = rowAt(i, a);
        return [q.r + (e ? q.deep : 0), e ? (i < ROWS - 1 ? rowAt(i + 1, a).y : q.y + 0.1) : q.y + 0.01];
      };
      strip(k, n, at(0), at(1), { kind: 'skin', color: i < LOWER ? 'crimson' : 'amber', shade: () => 0.72 + 0.1 * (i % 2) });
    }
    return;
  }
  for (let i = 0; i < ROWS; i++) {
    const below = (a) => (i ? rowAt(i - 1, a).y : FLOOR.y);
    // the front of the step, and the step
    strip(
      k,
      n,
      (a) => [rowAt(i, a).r, below(a)],
      (a) => [rowAt(i, a).r, rowAt(i, a).y],
      { ...grey, shade: () => 0.72 },
    );
    const deep = (a) => (i === LOWER - 1 ? rowAt(LOWER, a).r : rowAt(i, a).r + rowAt(i, a).deep);
    strip(
      k,
      n,
      (a) => [rowAt(i, a).r, rowAt(i, a).y],
      (a) => [deep(a), rowAt(i, a).y],
      {
        ...grey,
        shade: (x, y, z) => {
          const q = Math.hypot(x, z) - rowAt(i, 0).r;
          return 0.95 - 0.35 * smoothstep(0.06, 0.18, q);
        },
      },
    );
    if (d === 2)
      strip(
        k,
        n,
        (a) => [rowAt(i, a).r - 0.002, rowAt(i, a).y - 0.004],
        (a) => [rowAt(i, a).r + 0.01, rowAt(i, a).y + 0.0015],
        { kind: 'paint', color: 'brass', rough: 0.5 },
      );
  }
}

/** A folding seat: a pan and a back, a little worn where everybody holds on to it. */
function chairs(k) {
  const { d } = k;
  if (!d) return;
  seats().forEach(({ row, a }, i) => {
    const q = rowAt(row, a),
      r = q.r + 0.1,
      color = mixColor(row < LOWER ? 'signal' : 'amber', row < LOWER ? 'crimson' : 'ember', 0.1 + 0.45 * hash(i)),
      tone = 0.8 + 0.24 * hash(i + 0.5),
      o = { kind: 'skin', color, rough: 0.46, snow: 0, phase: hash(i), exact: true };
    k.at([sin(a) * r, q.y, cos(a) * r], [0, a + PI, 0], () => {
      if (d === 1) {
        k.sheet((u, v) => [(u - 0.5) * 0.112, 0.056 + v * 0.082, -0.034 - v * 0.012], 1, 1, {
          ...o,
          shade: (x, y) => tone * (0.7 + 0.3 * (y > 0.1)),
        });
        k.sheet((u, v) => [(u - 0.5) * 0.108, 0.058 - v * 0.004, -0.034 + (1 - v) * 0.07], 1, 1, { ...o, shade: () => tone * 0.8 });
        return;
      }
      // the back is a shell, bent round whoever sits in it, and paler along the edge that hands have polished
      k.sheet((u, v) => [(u - 0.5) * (0.114 - 0.012 * v), 0.052 + v * 0.088, -0.036 - v * 0.014 + 0.013 * (2 * u - 1) ** 2], 4, 1, {
        thick: 0.005,
        ...o,
        shade: (x, y) => tone * (0.62 + 0.5 * smoothstep(0.05, 0.14, y)),
      });
      k.sheet((u, v) => [(u - 0.5) * 0.108, 0.059 - 0.004 * v, -0.034 + (1 - v) * 0.072], 1, 1, {
        thick: 0.008,
        ...o,
        shade: () => tone * 0.86,
      });
      if (i % 5 === 0) k.quad(0.017, 0.01, { at: [0, 0.127, -0.0425], rot: [-0.16, 0, 0], kind: 'metal', color: 'brass', snow: 0 }); // its number
    });
  });
  if (d === 2)
    for (let i = 0; i < ROWS; i++)
      strip(
        k,
        96,
        (a) => [rowAt(i, a).r + 0.088, rowAt(i, a).y + 0.026],
        (a) => [rowAt(i, a).r + 0.088, rowAt(i, a).y + 0.04],
        { kind: 'metal', color: 'iron' },
      ); // the beam they stand on
}

function stairs(k) {
  const { d } = k;
  if (!d) return;
  for (const a of AISLES) {
    const s = sin(a),
      c = cos(a);
    for (let i = 0; i < ROWS; i++) {
      const y0 = i ? rowAt(i - 1, a).y : FLOOR.y,
        q = rowAt(i, a),
        rise = q.y - y0,
        n = rise > 0.09 && d === 2 ? 2 : 1; // from a few steps away one block does
      for (let j = 0; j < n; j++) {
        const back = (n - j) * 0.055,
          top = y0 + (rise * (j + 1)) / (n + 1),
          r = q.r - back / 2;
        k.at([s * r, y0, c * r], [0, a, 0], () => {
          k.box(AISLE * 0.86, top - y0, back, {
            base: true,
            kind: 'concrete',
            aux: 1,
            color: 'concrete',
            snow: 0,
            bevel: 0,
            shade: () => 0.92,
          });
          if (d === 2)
            k.box(AISLE * 0.86, 0.003, 0.008, {
              at: [0, top - y0 + 0.001, -back / 2 + 0.005],
              kind: 'paint',
              color: 'amber',
              snow: 0,
              bevel: 0,
            });
        });
      }
    }
    // a rail down the middle of every stair
    if (d === 2)
      for (const [i0, i1] of [
        [0, LOWER - 1],
        [LOWER, ROWS - 1],
      ]) {
        const at = (i, up) => {
          const q = rowAt(i, a),
            r = q.r + 0.05;
          return [s * r, q.y + up, c * r];
        };
        k.tube([at(i0, 0.13), at(i1, 0.13)], 0.0055, {
          straight: true,
          seg: 7,
          kind: 'paint',
          color: 'silver',
          snow: 0,
        });
        for (let i = i0; i <= i1; i++)
          k.cyl(0.004, 0.004, 0.13, { at: at(i, 0), base: true, seg: 6, open: true, kind: 'paint', color: 'silver', snow: 0 });
      }
  }
}

function rails(k) {
  const { d } = k;
  if (!d) return;
  const n = [32, 56, 112][d],
    round = (r, y) =>
      Array.from({ length: n + 1 }, (_, i) => [
        sin((i / n) * TAU) * r,
        typeof y === 'function' ? y((i / n) * TAU) : y,
        cos((i / n) * TAU) * r,
      ]),
    steel = { kind: 'paint', color: 'silver', rough: 0.35, snow: 0 };
  // before the upper bowl: a parapet with a rail, red like the band outside
  const r = rowAt(LOWER, 0).r - 0.012,
    y = rowAt(LOWER, 0).y;
  strip(
    k,
    n,
    () => [r, y - 0.05],
    () => [r, y + 0.045],
    { kind: 'paint', color: 'signal', rough: 0.5 },
  );
  strip(
    k,
    n,
    () => [r, y + 0.045],
    () => [r + 0.014, y + 0.045],
    { kind: 'paint', color: 'crimson' },
  );
  k.tube(round(r + 0.006, y + 0.085), 0.0055, { straight: true, closed: true, seg: d === 2 ? 7 : 4, ...steel });
  if (d === 2)
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * TAU;
      k.cyl(0.0035, 0.0035, 0.045, {
        at: [sin(a) * (r + 0.006), y + 0.042, cos(a) * (r + 0.006)],
        base: true,
        seg: 5,
        open: true,
        ...steel,
      });
    }
  // the way in from the concourse: twelve openings on the walk, warm light behind them
  const walk = rowAt(LOWER - 1, 0).y;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      q = r - 0.002;
    k.at([sin(a) * q, walk, cos(a) * q], [0, a + PI, 0], () => {
      k.quad(0.2, 0.142, { at: [0, 0.071, 0.002], kind: 'window', color: 'lantern', snow: 0, shade: (x, yy) => 0.55 + 4 * (yy + 0.07) });
      if (d === 2) {
        for (const s of [-1, 1]) k.box(0.014, 0.15, 0.02, { at: [s * 0.107, 0.075, 0.004], kind: 'paint', color: 'concreteDark', snow: 0 });
        k.box(0.23, 0.014, 0.022, { at: [0, 0.149, 0.004], kind: 'paint', color: 'concreteDark', snow: 0 });
      }
    });
  }
  // round the floor: the wall before the first row, with a gate at the doors
  const g = GATE.half + 0.03,
    r0 = rowAt(0, 0).r - 0.02,
    top = rowAt(0, 0).y + 0.055;
  strip(
    k,
    n,
    () => [r0, FLOOR.y - 0.02],
    () => [r0, top],
    { kind: 'paint', color: 'felt', rough: 0.45, shade: (x, yy) => 0.7 + 0.3 * smoothstep(FLOOR.y, FLOOR.y + 0.12, yy) },
    g,
    TAU - g,
  );
  strip(
    k,
    n,
    () => [r0, top],
    () => [r0 + 0.018, top],
    { kind: 'paint', color: 'signal' },
    g,
    TAU - g,
  );
  if (d === 2)
    strip(
      k,
      n,
      () => [r0 - 0.001, FLOOR.y + 0.012],
      () => [r0 - 0.001, FLOOR.y + 0.032],
      { kind: 'paint', color: 'amber' },
      g,
      TAU - g,
    );
}

/** Behind the last row: a dark wall, boxes with somebody in them at the high ends, and lamps. */
function wall(k) {
  const { d } = k,
    n = [36, 64, 128][d],
    back = (a) => rowAt(ROWS - 1, a).y,
    roof = (a) => saddle(sin(a) * WALL, cos(a) * WALL) - 0.035;
  strip(
    k,
    n,
    (a) => [BACK - 0.002, back(a)],
    (a) => [WALL, back(a)],
    { kind: 'concrete', aux: 1, color: 'concreteDark', shade: () => 0.6 },
  );
  strip(
    k,
    n,
    (a) => [WALL, back(a)],
    (a) => [WALL, back(a) + 0.2],
    { kind: 'paint', color: 'crimson', shade: () => 0.62 },
  );
  strip(
    k,
    n,
    (a) => [WALL, back(a) + 0.2],
    (a) => [WALL, roof(a)],
    {
      kind: 'concrete',
      aux: 1,
      grain: 'v',
      color: 'concreteDark',
      shade: (x, y, z) => 0.62 - 0.25 * smoothstep(0.35, 0, roof(Math.atan2(x, z)) - y),
    },
  );
  if (!d) return;
  for (let i = 0; i < COLUMNS; i++) {
    const a = columnAt(i),
      s = sin(a),
      c = cos(a),
      y0 = back(a),
      h = roof(a) - y0;
    k.at([s * (WALL - 0.01), y0, c * (WALL - 0.01)], [0, a + PI, 0], () =>
      k.box(0.05, h, 0.03, {
        base: true,
        kind: 'concrete',
        aux: 1,
        color: 'concrete',
        snow: 0,
        bevel: d === 2 ? 0.004 : 0,
        shade: () => 0.66,
      }),
    );
    // a box between this column and the next, where the wall is high enough
    const b = a + PI / COLUMNS,
      high = roof(b) - back(b);
    if (high > 0.95)
      k.at([sin(b) * (WALL - 0.006), back(b) + 0.36, cos(b) * (WALL - 0.006)], [0, b + PI, 0], () => {
        k.quad(0.5, 0.17, { at: [0, 0.085, 0], kind: 'window', color: 'window', snow: 0, shade: (x, y) => 0.5 + 2.2 * (y + 0.085) });
        k.box(0.56, 0.02, 0.05, { at: [0, -0.01, 0.018], kind: 'paint', color: 'signal', snow: 0, bevel: d === 2 ? 0.003 : 0 });
        k.box(0.56, 0.018, 0.04, { at: [0, 0.18, 0.012], kind: 'paint', color: 'concreteDark', snow: 0, bevel: d === 2 ? 0.003 : 0 });
        for (const x of [-0.25, -0.083, 0.083, 0.25])
          k.box(0.01, 0.17, 0.02, { at: [x, 0.085, 0.006], kind: 'metal', color: 'iron', snow: 0, bevel: 0 });
        if (d === 2)
          for (let j = 0; j < 4; j++) {
            const x = -0.18 + j * 0.12 + 0.03 * hash(i * 5 + j),
              up = 0.012 * hash(i + j * 3);
            k.cyl(0.019, 0.017, 0.044, { at: [x, 0.107 + up, 0.006], seg: 10, kind: 'cloth', color: 'ink', snow: 0, bevel: 0.008 });
            k.quad(0.066, 0.078 + up, { at: [x, 0.043 + up / 2, 0.005], kind: 'cloth', color: 'ink', snow: 0 });
          }
      });
  }
}

/** Under the roof: a catwalk with the house lights, and rods up to the cables. */
function rafters(k) {
  const { d } = k;
  if (!d) return;
  const iron = { kind: 'paint', color: 'iron', snow: 0, rough: 0.6 },
    n = d === 2 ? 72 : 32,
    under = (x, z) => saddle(x, z) - 0.02;
  for (const [r, drop] of [
    [1.02, 0.3],
    [2.35, 0.24],
  ]) {
    const y = (a) => saddle(sin(a) * r, cos(a) * r) - drop,
      at = (a, out, up) => [sin(a) * (r + out), y(a) + up, cos(a) * (r + out)],
      line = (out, up) => Array.from({ length: n + 1 }, (_, i) => at((i / n) * TAU, out, up));
    if (r < 2) {
      // a grating to walk on, seen from both sides
      k.sheet((u, v) => at(-u * TAU, (v - 0.5) * 0.064, 0), n, 1, { exact: true, two: true, ...iron, shade: () => 0.8 });
      for (const s of [-1, 1]) {
        k.tube(line(s * 0.032, 0.075), 0.0036, { straight: true, seg: d === 2 ? 6 : 3, closed: true, ...iron });
        k.tube(line(s * 0.032, -0.003), 0.0055, { straight: true, seg: d === 2 ? 6 : 3, closed: true, ...iron });
      }
    } else k.tube(line(0, 0), 0.0065, { straight: true, seg: d === 2 ? 7 : 4, closed: true, ...iron });
    const m = r < 2 ? 16 : 32;
    for (let i = 0; i < m; i++) {
      const a = ((i + 0.5) / m) * TAU,
        p = at(a, 0, 0);
      k.cyl(0.0035, 0.0035, under(p[0], p[2]) - p[1], { at: p, base: true, seg: 5, open: true, ...iron, color: 'steel' });
      // a lamp in its shade
      k.at([p[0], p[1] - 0.012, p[2]], [0, a, 0], () => {
        if (d === 2) {
          k.cyl(0.034, 0.016, 0.04, { at: [0, -0.02, 0], seg: 12, open: true, two: true, ...iron });
          k.cyl(0.031, 0.031, 0.004, { at: [0, -0.038, 0], seg: 10, bevel: 0, kind: 'neon', color: 'window', snow: 0 });
        } else k.ball(0.03, { at: [0, -0.03, 0], scale: [1, 0.4, 1], sub: 0, kind: 'neon', color: 'window', snow: 0 });
      });
    }
  }
  // spars from the inner ring to the outer
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU,
      p = (r, drop) => [sin(a) * r, saddle(sin(a) * r, cos(a) * r) - drop, cos(a) * r];
    k.tube([p(1.06, 0.3), p(1.7, 0.26), p(2.35, 0.24)], 0.0042, { steps: 6, seg: 5, ...iron });
  }
}

// ---- what hangs there, and a plate of brass ----------------------------------------------------------------------------------------------------
const star = (c, x, y, r) => {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU - PI / 2,
      q = i % 2 ? r * 0.42 : r;
    c.lineTo(x + cos(a) * q, y + sin(a) * q);
  }
  c.fill();
};
const FLAGS = {
  // the spring everybody in town can still tell you about
  89: (c, { w, h }) => {
    c.fillStyle = css('felt');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    fitText(c, '1989', w * 0.86, h * 0.44, SHOW);
    c.fillText('1989', w / 2, h * 0.47);
    c.fillStyle = css('amber');
    for (const x of [0.28, 0.5, 0.72]) star(c, w * x, h * (x === 0.5 ? 0.14 : 0.17), w * 0.085);
    c.fillRect(w * 0.12, h * 0.75, w * 0.76, h * 0.018);
    c.fillRect(w * 0.2, h * 0.8, w * 0.6, h * 0.012);
  },
  star: (c, { w, h }) => {
    c.fillStyle = css('amber');
    star(c, w / 2, h * 0.46, w * 0.34);
  },
  hat: (c, { w, h }) => {
    c.fillStyle = css('crimson');
    c.beginPath();
    c.ellipse(w / 2, h * 0.55, w * 0.42, h * 0.075, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.moveTo(w * 0.28, h * 0.54);
    c.bezierCurveTo(w * 0.27, h * 0.3, w * 0.38, h * 0.26, w * 0.5, h * 0.33);
    c.bezierCurveTo(w * 0.62, h * 0.26, w * 0.73, h * 0.3, w * 0.72, h * 0.54);
    c.fill();
    c.fillStyle = css('felt');
    c.fillRect(w * 0.29, h * 0.47, w * 0.42, h * 0.03);
  },
  // the wild rose that grows along every ditch in Alberta
  rose: (c, { w, h }) => {
    const x = w / 2,
      y = h * 0.46,
      r = w * 0.2;
    c.fillStyle = css('crimson');
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - PI / 2;
      c.save();
      c.translate(x + cos(a) * r * 0.98, y + sin(a) * r * 0.98);
      c.rotate(a);
      c.beginPath();
      c.moveTo(-r * 0.9, 0);
      c.bezierCurveTo(-r * 0.2, -r * 1.1, r * 1.05, -r * 1.05, r * 0.72, 0);
      c.bezierCurveTo(r * 1.05, r * 1.05, -r * 0.2, r * 1.1, -r * 0.9, 0);
      c.fill();
      c.restore();
    }
    c.fillStyle = css('felt');
    c.beginPath();
    c.arc(x, y, r * 0.5, 0, TAU);
    c.fill();
    c.fillStyle = css('amber');
    c.beginPath();
    c.arc(x, y, r * 0.4, 0, TAU);
    c.fill();
  },
};
const MOTIFS = { felt: 'rose', amber: 'hat' };
function banners(k, ctx) {
  const { d } = k;
  if (!d) return;
  const cloths = ['crimson', 'felt', 'amber', 'signal', 'felt', 'crimson', 'amber'];
  BANNERS.forEach((b, i) => {
    const own = b === BANNER_89,
      kind = own ? '89' : (MOTIFS[cloths[i]] ?? 'star'),
      ink = ctx.ink.region(`dome:flag:${kind}`, own ? 144 : 96, own ? 230 : 152, FLAGS[kind]),
      hang = (u, v, out = 0) => {
        const p = bannerAt(b, v, (0.5 - u) * b.w),
          q = out + 0.012 * sin(u * 7 + i) * (1 - v);
        return [p[0] - sin(b.a) * q, p[1], p[2] - cos(b.a) * q];
      },
      o = { kind: 'cloth', color: cloths[i], snow: 0, exact: true };
    k.sheet((u, v) => hang(u, v), d === 2 ? 8 : 2, d === 2 ? 6 : 1, { ...o, ink });
    k.sheet((u, v) => hang(1 - u, v, -0.003), d === 2 ? 8 : 2, d === 2 ? 6 : 1, o);
    const wood = { straight: true, kind: 'metal', color: 'brass', snow: 0 };
    k.tube([hang(-0.06, 1), hang(1.06, 1)], 0.006, { seg: d === 2 ? 8 : 4, ...wood });
    for (const u of [0.04, 0.96]) {
      const p = hang(u, 1);
      k.tube([p, [p[0], saddle(p[0], p[2]) - 0.02, p[2]]], 0.0022, { seg: 3, ...wood, color: 'steel' });
    }
    if (d === 2) for (let j = 0; j < 13; j++) k.cyl(0.0022, 0.0035, 0.022, { at: hang(j / 12, -0.028), seg: 5, open: true, kind: 'cloth', color: 'gold', snow: 0 }); // prettier-ignore
  });
}
/** How high the river stood in 2013: a small plate on the stair. */
function marker(k, ctx) {
  const { d } = k;
  if (!d) return;
  const ink = ctx.ink.region('dome:mark', 112, 88, (c, { w, h }) => {
    c.fillStyle = c.strokeStyle = css('ink');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 4;
    c.beginPath();
    for (let x = 10; x <= w - 10; x += 2) c.lineTo(x, h * 0.15 + 3 * sin(x * 0.27));
    c.stroke();
    fitText(c, 'JUNE', w * 0.8, h * 0.36, READ, 700);
    c.fillText('JUNE', w / 2, h * 0.44);
    fitText(c, '2013', w * 0.8, h * 0.36, READ, 700);
    c.fillText('2013', w / 2, h * 0.78);
  });
  k.at(MARK.at, [0, MARK.a + PI, 0], () => {
    k.box(0.06, 0.047, 0.005, { kind: 'metal', color: 'brass', snow: 0, rough: 0.3, bevel: d === 2 ? 0.0015 : 0 });
    k.quad(0.054, 0.0424, { at: [0, 0, 0.0029], kind: 'paint', color: 'gold', snow: 0, rough: 0.35, ink });
    if (d === 2)
      for (const x of [-0.026, 0.026]) k.ball(0.0018, { at: [x, 0.019, 0.003], sub: 1, kind: 'metal', color: 'bronze', snow: 0 });
  });
}

export default {
  id: 'bowl',
  anchor: HOME,
  lod: [2.6, 11],
  shadow: false,
  static(k, ctx) {
    k.cyl(rowAt(0, 0).r + 0.02, rowAt(0, 0).r + 0.02, 0.02, {
      at: [0, FLOOR.y - 0.045, 0],
      seg: 72,
      kind: 'concrete',
      aux: 1,
      color: 'concreteDark',
      snow: 0,
      shade: () => 0.7,
    });
    steps(k);
    chairs(k);
    stairs(k);
    rails(k);
    wall(k);
    rafters(k);
    banners(k, ctx);
    marker(k, ctx);
  },
};
