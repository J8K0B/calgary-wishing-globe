// The towers of downtown, each drawn about its own foot with its front (+z) to the Dome. These are portraits, measured from photographs: as tall as they are
// (0.019 to the metre, the Bow 236 m, Bankers Hall 197) and about two thirds as wide, or they would not fit between the railway and the Rockies.
import { mixColor } from '../../../core/kit.js';
import { TAU, clamp } from '../../../core/random.js';
import { bar } from '../lib/bar.js';
import { arched, beads, block, parapet, rect, ribs, taper } from '../lib/block.js';

const { sin, cos, PI, abs, exp } = Math;
const glass = (color, o) => ({ kind: 'tower', color, snow: 0, aux: 0.25, phase: 0, ...o }),
  wall = (color, o) => ({ kind: 'facade', color, snow: 0, aux: 0.25, phase: 0, ...o }), // stone, with a window in every cell
  rows = (color, o) => wall(color, { metal: 1, ...o }), //                                 stone, with windows in long rows
  stone = (color, o) => ({ kind: 'concrete', color, aux: 1, ...o }),
  steel = (color = 'canvas', o) => ({ kind: 'lacquer', color, snow: 0.4, ...o }),
  red = { color: 'neonRed' };

/** What stands on every flat roof: a hut for the lifts, fans, a mast. */
export function plant(k, w, d, y, seed = 1) {
  if (!k.d) return;
  const r = (n) => (((seed * 0.618 + n * 0.377) % 1) + 1) % 1;
  k.box(w * 0.42, 0.075, d * 0.4, { at: [(r(1) - 0.5) * w * 0.3, y, (r(2) - 0.5) * d * 0.3], base: true, bevel: 0.004, ...stone('concrete') }); // prettier-ignore
  if (k.d < 2) return;
  for (let i = 0; i < 3; i++) {
    const x = (r(i + 3) - 0.5) * w * 0.72,
      z = (i % 2 ? 1 : -1) * d * 0.33;
    k.cyl(0.022, 0.022, 0.026, { at: [x, y, z], base: true, seg: 12, kind: 'metal', color: 'silver', snow: 0.8 });
    k.cyl(0.0165, 0.0165, 0.002, { at: [x, y + 0.0275, z], seg: 12, kind: 'paint', color: 'ink', snow: 0.4 });
  }
  const x = (r(7) - 0.5) * w * 0.6;
  k.cyl(0.0032, 0.0014, 0.17, { at: [x, y, 0], base: true, seg: 6, kind: 'metal', color: 'steel', snow: 0 });
  k.ball(0.0042, { at: [x, y + 0.17, 0], sub: 1, kind: 'neon', ...red });
}

/** The way in: a hall of glass with the light on, and a roof over the door. */
function lobby(k, w, z, h = 0.15) {
  if (!k.d) return;
  k.box(w, h, 0.02, { at: [0, h / 2, z], kind: 'window', color: 'window', snow: 0 });
  k.box(w + 0.05, 0.012, 0.07, { at: [0, h + 0.004, z + 0.025], bevel: 0.002, ...steel('silver', { snow: 0.8 }) });
  if (k.d < 2) return;
  for (let i = 0; i <= 6; i++)
    k.box(0.005, h, 0.006, { at: [-w / 2 + (w * i) / 6, h / 2, z + 0.011], kind: 'metal', color: 'steel', snow: 0 });
}

/** A plan whose corners go in by steps. */
const stepped = (w, c, n = 1) => {
  const x = w / 2,
    s = c / n,
    one = [];
  for (let i = 0; i < n; i++) one.push([x - i * s, x - c + i * s], [x - (i + 1) * s, x - c + i * s]);
  one.push([x - c, x]);
  return [0, 1, 2, 3].flatMap((q) => one.map(([a, b]) => [[a, b], [-b, a], [-a, -b], [b, -a]][q])); // prettier-ignore
};
/** A plan with round corners. */
const rounded = (w, d, r, n) =>
  [
    [1, 1, 0],
    [-1, 1, 1],
    [-1, -1, 2],
    [1, -1, 3],
  ].flatMap(([sx, sz, q]) =>
    // prettier-ignore
    Array.from({ length: n + 1 }, (_, i) => {
      const a = ((q + i / n) * PI) / 2;
      return [sx * (w / 2 - r) + cos(a) * r, sz * (d / 2 - r) + sin(a) * r];
    }),
  );

// ---- left of the Tower ----------------------------------------------------------------------------------------------------------
/** Eighth Avenue Place: a cut stone of dark glass. A curve slices off its head, and what is left of it shines at night. */
export function eighthAvenue(k, { h: H = 4 } = {}) {
  const { d } = k,
    G = glass(mixColor('slate', 'glass', 0.32), { aux: 0 }),
    low = rect(0.6, 0.5, 0.1),
    high = rect(0.5, 0.4, 0.1),
    y1 = H - 0.72,
    y2 = H - 0.42;
  block(k, low, -0.03, y1, { ...G, lot: 3 });
  block(k, high, y1, y2, { ...G, lot: 4 });
  // the crown: two screens that meet at a corner, highest there, and falling away to the right in a bow
  const n = [2, 5, 10][d],
    z = 0.16,
    top = (x) => H - 0.33 * clamp((x + 0.08) / 0.3) ** 1.8 - 0.06 * clamp((-0.08 - x) / 0.14),
    foot = [[-0.22, 0.02], ...Array.from({ length: n + 1 }, (_, i) => [-0.08 + (0.3 * i) / n, z - 0.05 * (i / n) ** 2]), [0.22, -z], [-0.22, -z]]; // prettier-ignore
  block(k, foot, y2, top, { kind: 'flood', color: mixColor('glass', 'sky', 0.3), rough: 0.12, metal: 0.4, aux: (x, y) => 0.32 + 0.3 * clamp((y - y2) / 0.4), snow: 0 }, { kind: 'metal', color: 'silver', snow: 0.8 }); // prettier-ignore
  if (!d) return;
  // lines of pale stone up the corners, and a belt every fifteen storeys
  ribs(k, low, 0, y1 + 0.02, 9, [0.014, 0.014], steel('silver', { snow: 0 }));
  ribs(k, high, y1, y2 + 0.015, 9, [0.012, 0.012], steel('silver', { snow: 0 }));
  parapet(k, low, y1, 0.022, 0.012, stone('concrete'));
  parapet(k, high, y2, 0.018, 0.01, stone('concrete'));
  for (const y of [0.24, 1.35, 2.4]) parapet(k, low, y, 0.026, 0.012, steel('silver', { snow: 0.6 }));
  lobby(k, 0.3, 0.255, 0.17);
  if (d < 2) return;
  for (let i = 0; i <= 6; i++) {
    const x = -0.08 + (0.3 * i) / 6;
    k.box(0.005, top(x) - y2, 0.006, {
      at: [x, (y2 + top(x)) / 2, z + 0.003 - 0.05 * (i / 6) ** 2],
      kind: 'metal',
      color: 'silver',
      snow: 0,
    });
  }
}

/** One of the two of Bankers Hall: rose granite and glass, an arch in every face, and a cowboy hat on. One hat is gold, the other is silver. */
export function bankersHall(k, { h: H = 3.74, hat = 'silver', lot = 1 } = {}) {
  const { d } = k,
    rose = mixColor(mixColor('sandstone', 'plaster', 0.35), 'brick', 0.2),
    y3 = H - 0.33,
    metal = hat === 'gold' ? mixColor('goldLeaf', 'rust', 0.42) : mixColor('silver', 'canvas', 0.3),
    tiers = [
      [0.64, -0.03, y3 - 0.8],
      [0.595, y3 - 0.8, y3 - 0.46],
      [0.545, y3 - 0.46, y3 - 0.12],
      [0.5, y3 - 0.12, y3],
    ];
  tiers.forEach(([w, a, b], i) => {
    const foot = stepped(w, 0.05);
    block(k, foot, a, b, wall(rose, { lot: lot * 4 + i, aux: 0, metal: 0.3 }));
    if (d) parapet(k, foot, b, 0.016, 0.012, stone(mixColor(rose, 'plaster', 0.4)));
  });
  // the hat: ribbed metal, floodlit from its brim
  const y0 = y3 + 0.035,
    A = rect(0.45, 0.45),
    B = rect(0.165, 0.165);
  block(k, rect(0.46, 0.46), y3, y0, stone(rose), stone(rose, { snow: 1 }));
  taper(k, A, y0, B, H, {
    kind: 'flood',
    color: metal,
    rough: 0.34,
    metal: 0.55,
    aux: (x, y) => 0.28 + 0.34 * clamp((y - y0) / (H - y0)),
    snow: 0,
  });
  block(k, B, H - 0.004, H + 0.012, { kind: 'metal', color: 'steel', snow: 0 });
  for (let q = 0; q < 4; q++)
    k.at([0, 0, 0], [0, (q * PI) / 2, 0], () => {
      if (!d) return void (q % 2 || k.box(0.075, 0.62, 0.03, { at: [0, y3 - 0.17, 0.262], ...glass('glass', { grain: 'z' }) }));
      // the ribs of the hat
      const n = d === 2 ? 10 : 5;
      for (let i = 0; i <= n; i++) {
        const u = i / n - 0.5;
        k.tube([[u * 0.45, y0, 0.226], [u * 0.165, H + 0.002, 0.0835]], d === 2 ? 0.0028 : 0.004, { straight: true, seg: 4, caps: false, kind: 'metal', color: mixColor(metal, 'iron', 0.25), snow: 0 }); // prettier-ignore
      }
      // the arch, with a window in it that is round like a column and twelve storeys tall
      const at = y3 - 0.5,
        m = d === 2 ? 10 : 5;
      k.extrude(arched(0.17, 0.685, m), 0.16, { at: [0, at, 0.206], bevel: 0, ...stone(rose, { snow: 0.6 }) });
      k.extrude(arched(0.118, 0.65, m), 0.006, { at: [0, at, 0.2865], bevel: 0, kind: 'lacquer', color: 'slate', rough: 0.2, snow: 0 });
      k.cyl(0.04, 0.04, 0.585, { at: [0, at, 0.281], base: true, seg: d === 2 ? 20 : 10, ...glass(mixColor('glass', 'canvas', 0.35), { aux: 0.1, lot: q, phase: 0 }) }); // prettier-ignore
      if (d === 2) {
        k.ball(0.04, { at: [0, at + 0.585, 0.281], scale: [1, 0.45, 1], sub: 3, kind: 'lacquer', color: 'silver', rough: 0.2, snow: 0.5 });
        for (const y of [y3 - 0.8, y3 - 1.5, y3 - 2.2])
          k.box(0.55, 0.02, 0.014, { at: [0, y - 0.05, 0.322], ...stone(mixColor(rose, 'plaster', 0.4)) });
      }
      k.ball(d === 2 ? 0.0075 : 0.011, { at: [0.075, H + 0.022, 0.075], sub: 1, kind: 'neon', ...red });
      if (q % 2 === 0) lobby(k, 0.24, 0.322, 0.2);
    });
}

/** The hotel of the railway, three wings to the front, so that every room had a window when there was no lamp to read by. */
export function palliser(k) {
  const { d } = k,
    H = 0.9,
    buff = mixColor('sandstone', 'plaster', 0.34),
    trim = stone(mixColor('limestone', 'plaster', 0.5)),
    G = 0.15;
  block(k, rect(0.5, 0.32), -0.03, G, stone(mixColor('limestone', 'plaster', 0.45)), { snow: 1 });
  const body = wall(buff, { aux: 0, snow: 0 });
  k.at([0, 0, -0.1], () => block(k, rect(0.5, 0.1), G, H, { ...body, lot: 5 }));
  for (const s of [-1, 0, 1]) k.at([s * 0.2, 0, 0.05], () => block(k, rect(0.1, 0.2), G, H, { ...body, lot: 7 + s }));
  if (!d) return;
  // a cornice that throws a shadow, and a balustrade on it
  const eave = (w, t, x, z) => {
    k.box(w + 0.03, 0.02, t + 0.03, { at: [x, H - 0.075, z], bevel: 0.003, ...trim });
    k.box(w + 0.05, 0.024, t + 0.05, { at: [x, H + 0.004, z], bevel: 0.004, ...trim });
  };
  eave(0.5, 0.1, 0, -0.1);
  for (const s of [-1, 0, 1]) eave(0.1, 0.2, s * 0.2, 0.05);
  k.box(0.52, 0.018, 0.34, { at: [0, G, 0], bevel: 0.004, ...trim });
  for (const x of [-0.2, -0.1, 0, 0.1, 0.2])
    k.extrude(arched(0.056, 0.105, d === 2 ? 8 : 4), 0.006, { at: [x, 0.02, 0.162], bevel: 0, kind: 'window', color: 'window', snow: 0 });
  k.box(0.1, 0.012, 0.06, { at: [0, 0.136, 0.19], bevel: 0.002, kind: 'metal', color: 'verdigris', snow: 1 });
  if (d < 2) return;
  for (const s of [-1, 1]) {
    k.tube([[s * 0.045, 0.14, 0.215], [s * 0.045, 0.2, 0.165]], 0.0014, { straight: true, seg: 4, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    k.cyl(0.002, 0.0015, 0.12, { at: [s * 0.2, H + 0.015, 0.12], base: true, seg: 5, kind: 'metal', color: 'silver', snow: 0 });
    k.sheet((u, v) => [s * 0.2 + 0.055 * u, H + 0.1 + 0.03 * v - 0.004 * u * u, 0.12 + 0.004 * sin(u * 5)], 6, 1, { exact: true, two: true, kind: 'cloth', color: 'signal', snow: 0, wind: (x) => clamp(abs(x - s * 0.2) / 0.055) * 0.3 }); // prettier-ignore
  }
}

// ---- right of the Tower ---------------------------------------------------------------------------------------------------------
/** Stephen Avenue Place: precast stone of the seventies on eight sides, deep windows, a plain brow, and since lately a string of lamps along it. */
export function stephenAvenue(k, { h: H = 2.95 } = {}) {
  const { d } = k,
    pale = mixColor(mixColor('plaster', 'sandstone', 0.35), 'concrete', 0.3),
    foot = rect(0.5, 0.5, 0.13),
    brow = H - 0.2;
  block(k, foot, -0.03, brow, wall(pale, { lot: 11, gs: 1.25, aux: 0 }), null);
  block(k, rect(0.516, 0.516, 0.132), brow, H, stone(pale), { snow: 1 });
  k.box(0.22, 0.07, 0.2, { at: [0, H, -0.02], base: true, ...stone('concreteDark') });
  const rim = rect(0.52, 0.52, 0.133).map(([x, z]) => [x, H + 0.004, z]);
  if (d < 2) k.tube([...rim, rim[0]], d ? 0.006 : 0.011, { straight: true, seg: d ? 4 : 8, kind: 'neon', color: 'lantern', snow: 0 });
  if (!d) return;
  ribs(k, foot, 0.2, brow, 0.0625, [0.011, 0.016], stone(mixColor(pale, 'canvas', 0.3), { snow: 0 }));
  lobby(k, 0.2, 0.255, 0.17);
  if (d < 2) return;
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length];
    beads(
      k,
      Array.from({ length: 9 }, (_, j) => a.map((v, q) => v + ((b[q] - v) * j) / 9)),
      0.0045,
      { color: 'lantern' },
    );
  });
}

/** Brookfield Place, the tallest: clear glass with round corners all the way up, and at the end a crown of light. */
export function brookfield(k, { h: H = 4.7 } = {}) {
  const { d } = k,
    n = [1, 2, 4][d],
    foot = rounded(0.54, 0.5, 0.12, n),
    clear = mixColor(mixColor('glass', 'sky', 0.4), 'slate', 0.16),
    y1 = H - 0.15;
  block(k, foot, -0.03, y1, glass(clear, { lot: 13, aux: 0 }), {}, { soft: true });
  block(k, foot, y1, H, { kind: 'flood', color: mixColor('glass', 'canvas', 0.4), rough: 0.1, metal: 0.4, aux: 0.12, snow: 0 }, null, {
    soft: true,
  });
  if (d) block(k, rounded(0.52, 0.48, 0.115, n), H - 0.012, H - 0.01, stone('concrete'), { snow: 0.8 });
  if (!d) return;
  parapet(k, foot, y1 - 0.006, 0.01, 0.006, steel('silver', { snow: 0 }));
  parapet(k, foot, H - 0.004, 0.012, 0.01, steel('silver', { snow: 0.7 }));
  // fins of clear glass, one to every second pane
  if (d === 2) ribs(k, foot, 0.22, y1, 0.1, [0.004, 0.012], steel('silver', { snow: 0 }));
  // the hall at its foot is five storeys of nothing but glass
  block(
    k,
    rounded(0.66, 0.6, 0.13, n),
    -0.03,
    0.26,
    glass(mixColor('glass', 'canvas', 0.3), { lot: 14, gs: 0.5, aux: 0 }),
    { snow: 1 },
    { soft: true },
  );
  lobby(k, 0.3, 0.302, 0.2);
}

/** Which way Telus Sky looks, and how wide it is, at a height from 0 to 1. */
const TELUS = { h: 4.2, wide: (t) => 0.5 - 0.17 * t ** 1.25, deep: (t) => 0.42 - 0.2 * t, turn: (t) => 0.42 * (t - 0.35) };
/** Telus Sky: offices below, smooth as ice; homes above, pushed in and out like drawers; and all of it a little turned on its way up. */
export function telusSky(k) {
  const { d } = k,
    { h: H, wide, deep, turn } = TELUS,
    n = d ? 14 : 7,
    dy = H / n;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n,
      w = wide(t),
      q = deep(t),
      home = t > 0.44,
      tone = mixColor('glass', 'denim', 0.36);
    k.at([0, i * dy, 0], [0, turn(t), 0], () => {
      block(k, rect(w, q), i ? 0 : -0.03, dy, glass(tone, { lot: 40 + i, aux: 0.2 }), { snow: i === n - 1 ? 1 : 0.4 });
      if (!home || !d) return;
      const m = 4;
      for (let r = 0; r < 2; r++)
        for (let j = 0; j < m; j++) {
          if ((i * 2 + r + j) % 2) continue;
          for (const s of [-1, 1])
            k.at(
              [((j + 0.5) / m - 0.5) * w * s, (r * dy) / 2, (s * q) / 2],
              () =>
              block(k, rect((w / m) * 0.96, 0.05), 0.006, dy / 2 - 0.006, glass(mixColor(tone, 'canvas', 0.18), { lot: 60 + i * 9 + r * 4 + j, aux: 0 }), { snow: 0.9 }), // prettier-ignore
            );
        }
    });
  }
  if (!d) return;
  k.at([0, H, 0], [0, turn(1), 0], () => {
    k.box(0.16, 0.05, 0.1, { at: [0, 0, 0], base: true, ...stone('slate') });
    k.ball(d === 2 ? 0.008 : 0.011, { at: [0, 0.066, 0], sub: 1, kind: 'neon', color: 'moon' });
  });
  lobby(k, 0.26, 0.215, 0.17);
}
/** The northern lights it wears after dark: thousands of small lamps between the windows. A mesh of its own, for by day there is nothing to see. */
export function telusLights(k) {
  const { h: H, wide, deep, turn } = TELUS,
    m = 12,
    n = 28;
  for (const s of [-1, 1])
    for (let j = 0; j < m; j++) {
      const u = (j + 0.5) / m - 0.5;
      let run = [];
      const end = () => {
        if (run.length > 1) k.tube(run, 0.0034, { straight: true, seg: 3, caps: false, kind: 'neon', color: 'neonGreen', aux: 0.35, phase: (j % 5) / 5, snow: 0, tint: (x, y) => (y < H * 0.55 ? mixColor('neonGreen', 'turquoise', clamp((y / H - 0.2) * 2.4)) : mixColor('neonBlue', 'wine', clamp((y / H - 0.6) * 2.2))) }); // prettier-ignore
        run = [];
      };
      for (let i = 0; i <= n; i++) {
        // a curtain that waves: where it hangs, there is light
        const t = i / n,
          wave = sin(t * 7.5 + j * 0.42 + s) + 0.6 * sin(t * 15 - j * 0.7 + s * 2),
          a = turn(t),
          x = u * wide(t) * 0.94,
          z = s * (deep(t) / 2 + (t > 0.44 ? 0.029 : 0.006));
        if (wave > -0.05 && t > 0.06) run.push([x * cos(a) + z * sin(a), t * H, -x * sin(a) + z * cos(a)]);
        else end();
      }
      end();
    }
}

/** The west tower of Suncor, and its smaller sister to the east: brown-red granite in long rows, the corners cut, and the top cut again, aslant. */
export function suncor(k, { h: H = 4.1, w = 0.56, t = 0.5, way = 1, lot = 16 } = {}) {
  const { d } = k,
    c = w * 0.23,
    foot = rect(w, t, c),
    red = mixColor(mixColor('brick', 'walnut', 0.62), 'oxblood', 0.16),
    fall = w * 0.62,
    top = (x) => H - fall * clamp((way * x + w * 0.1) / (w * 0.6)) ** 1.35 - fall * 0.22 * clamp((-way * x - w * 0.27) / (w * 0.23));
  block(k, foot, -0.03, top, rows(red, { lot, aux: 0.05 }), { kind: 'facade', color: red, aux: 1, phase: 0, metal: 1, snow: 0.5 });
  // a flat piece is left at the summit, with a crane for whoever washes the windows
  k.box(w * 0.3, 0.05, t * 0.5, { at: [-way * w * 0.2, H - 0.02, 0], base: true, ...stone(mixColor(red, 'brick', 0.3), { snow: 0.8 }) });
  if (!d) return;
  if (H > 3) k.tube([[-way * w * 0.2, H + 0.03, 0], [-way * w * 0.2, H + 0.075, 0.02], [-way * w * 0.2 + way * 0.12, H + 0.09, 0.05]], 0.0045, { straight: true, seg: 5, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
  k.ball(d === 2 ? 0.0075 : 0.011, { at: [-way * w * 0.27, H + 0.045, 0], sub: 1, kind: 'neon', color: 'neonRed' });
  // the edges of the granite
  for (const [x, z] of foot) k.box(0.012, top(x) + 0.02, 0.012, { at: [x, top(x) / 2 - 0.01, z], rot: [0, PI / 8, 0], ...stone(mixColor(red, 'brick', 0.35), { snow: 0 }) }); // prettier-ignore
  lobby(k, w * 0.42, t / 2 + 0.004, 0.17);
}

/** A slab of blue-green glass with a slanted head, which stands behind the red ones. */
export function teal(k, { h: H = 3.3 } = {}) {
  const { d } = k,
    foot = rect(0.46, 0.36, 0.08),
    top = (x) => H - 0.42 * clamp(0.5 - x / 0.46);
  block(k, foot, -0.03, top, glass(mixColor('turquoise', 'glass', 0.42), { lot: 21, aux: 0.1 }), {
    kind: 'metal',
    color: 'silver',
    snow: 0.8,
  });
  if (d) ribs(k, foot, 0, H - 0.42, 9, [0.01, 0.01], steel('silver', { snow: 0 }));
}

/** The slabs that every downtown is made of. how: 'rows' | 'grid' | 'glass'. */
export function slab(k, { h: H = 1.9, w = 0.45, t = 0.3, how = 'rows', color = 'concrete', seed = 1, gs = 1 } = {}) {
  const { d } = k,
    foot = rect(w, t),
    skin = { rows, grid: wall, glass }[how];
  block(k, foot, -0.03, H - (how === 'glass' ? 0 : 0.06), skin(color, { lot: 24 + seed, aux: 0.1, gs }), {});
  if (how !== 'glass') block(k, rect(w + 0.012, t + 0.012), H - 0.06, H, stone(color), { snow: 1 });
  if (!d) return;
  if (how === 'glass') parapet(k, foot, H, 0.02, 0.012, steel('silver'));
  if (how === 'grid' && d === 2)
    ribs(k, foot, 0.16, H - 0.05, 0.05 / gs, [0.009, 0.012], stone(mixColor(color, 'canvas', 0.25), { snow: 0 }));
  plant(k, w, t, H + 0.005, seed);
  lobby(k, w * 0.5, t / 2 + 0.003, 0.14);
}

// ---- the Bow --------------------------------------------------------------------------------------------------------------------
/** Its plan: a bow, strung toward the back, and both ends cut off flat. `outside` takes an angle along it, from -F to F. */
const BOW = { F: 0.94, R: 0.6, Z: -0.42, END: 0.2 };
const outside = (f, r = BOW.R) => [sin(f) * r, BOW.Z + cos(f) * r],
  // the hollow side: a flatter arc from the back of one end to the back of the other
  HOLLOW = (() => {
    const [x, z] = outside(BOW.F),
      half = x - 0.03,
      zb = z - BOW.END,
      sag = 0.17,
      r = (half * half + sag * sag) / (2 * sag);
    return { r, z: zb + sag - r, f: Math.asin(half / r) };
  })(),
  inside = (f) => {
    const a = (f / BOW.F) * HOLLOW.f;
    return [sin(a) * HOLLOW.r, HOLLOW.z + cos(a) * HOLLOW.r];
  };
/** Where the platform of the window cleaner hangs before the Bow: its middle, and how far out the ropes are. */
export const LIFT = (() => {
  const f = -0.27,
    [x, z] = outside(f, BOW.R + 0.046);
  return { x, z, w: 0.07, turn: f };
})();
/** The platform itself, its floor at the origin. */
export function platform(k) {
  const rail = { kind: 'lacquer', color: 'amber', snow: 0.4 };
  k.box(0.17, 0.008, 0.055, { at: [0, -0.004, 0], bevel: 0.002, kind: 'metal', color: 'steel' });
  for (const y of [0.028, 0.055])
    for (const s of [-1, 1]) {
      k.box(0.17, 0.004, 0.004, { at: [0, y, s * 0.027], ...rail });
      k.box(0.004, 0.004, 0.055, { at: [s * 0.084, y, 0], ...rail });
    }
  for (const [x, z] of rect(0.168, 0.054)) k.box(0.004, 0.058, 0.004, { at: [x, 0.029, z], ...rail });
  k.cyl(0.011, 0.013, 0.022, { at: [0.055, 0, 0.004], base: true, seg: 12, open: true, kind: 'metal', color: 'silver', snow: 0 });
  k.ball(0.011, { at: [0.055, 0.021, 0.004], scale: [1, 0.5, 1], sub: 2, kind: 'cloth', color: 'canvas', snow: 0 });
  for (const s of [-1, 1]) k.box(0.012, 0.018, 0.012, { at: [s * LIFT.w, 0.006, 0], kind: 'lacquer', color: 'iron', snow: 0 });
}

/** The Bow: a crescent of dark blue glass, held by triangles of white steel, each of them six storeys tall. */
export function theBow(k, { h: H = 4.4 } = {}) {
  const { d } = k,
    { F, R } = BOW,
    n = [6, 12, 24][d],
    ROWS = 9,
    CELLS = 4,
    row = (H - 0.05) / ROWS,
    cell = (2 * F) / CELLS,
    net = steel(mixColor('silver', 'canvas', 0.45), { snow: 0.15, rough: 0.4 }),
    arc = (m, fn, sgn) => Array.from({ length: m + 1 }, (_, i) => fn(sgn * (-F + (2 * F * i) / m))),
    foot = [...arc(n, outside, -1), ...arc(n, inside, 1)];
  block(
    k,
    foot,
    -0.03,
    H,
    glass(mixColor(mixColor('slate', 'riverBlue', 0.5), 'glass', 0.16), { lot: 30, aux: 0.42 }),
    { snow: 1 },
    { soft: true },
  );
  // the two ends have no triangles: a strip of lighter glass from the street to the roof
  for (const s of [-1, 1]) {
    const [ax, az] = outside(s * F),
      [bx, bz] = inside(s * F),
      l = Math.hypot(ax - bx, az - bz);
    k.at([(ax + bx) / 2 + s * 0.004, 0, (az + bz) / 2], [0, Math.atan2(az - bz, bx - ax), 0], () =>
      block(k, rect(l - 0.014, 0.02), -0.03, H - 0.012, glass(mixColor('riverBlue', 'turquoise', 0.45), { lot: 31 + s, aux: 0 })),
    );
  }
  const sides = d ? [[outside, 1], [inside, -1]] : [[outside, 1]]; // prettier-ignore
  for (const [at, out] of sides) {
    const frame = (f, y) => {
      const [x, z] = at(f),
        a = out > 0 ? f : (f / F) * HOLLOW.f;
      return { p: [x + sin(a) * 0.001 * out, y, z + cos(a) * 0.001 * out], n: [sin(a) * out, 0, cos(a) * out] };
    };
    const size = d ? { w: 0.017, t: d === 2 ? 0.012 : 0.009, bevel: d === 2 ? 0.003 : 0 } : { w: 0.026, t: 0 };
    for (const way of [1, -1])
      for (let c = -5; c <= CELLS + 5; c++) {
        // one line, from the street to the roof, as long as it stays on the wall
        const pts = [];
        for (let j = 0; j <= ROWS * (d ? 2 : 1); j++) {
          const step = d ? j / 2 : j,
            f = -F + cell * (c + (way * step) / 2);
          if (f < -F - 1e-6 || f > F + 1e-6) continue;
          pts.push(frame(f, row * step));
        }
        if (pts.length > 1) bar(k, pts, size, net, false);
      }
    for (let j = 1; j <= ROWS; j++) {
      const m = d === 2 ? 16 : d ? 8 : 5;
      bar(k, Array.from({ length: m + 1 }, (_, i) => frame(-F + (2 * F * i) / m, row * j)), { ...size, w: size.w * 0.62 }, net, false); // prettier-ignore
    }
  }
  if (!d) return;
  // two ropes and the beams they hang from: the window cleaner goes up and down here
  k.at([LIFT.x, 0, LIFT.z], [0, LIFT.turn, 0], () => {
    for (const s of [-1, 1]) {
      k.tube([[s * LIFT.w, 0, 0], [s * LIFT.w, H + 0.03, 0]], 0.0021, { straight: true, seg: 4, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
      k.box(0.01, 0.012, 0.16, { at: [s * LIFT.w, H + 0.036, -0.065], kind: 'metal', color: 'steel', snow: 0.6 });
    }
  });
  k.box(0.3, 0.05, 0.12, { at: [0, H, 0], base: true, ...stone('concreteDark') });
  k.ball(d === 2 ? 0.0085 : 0.012, { at: [0.36, H + 0.02, -0.03], sub: 1, kind: 'neon', ...red });
  k.box(0.36, 0.17, 0.02, { at: [0.06, 0.085, R + BOW.Z + 0.004], kind: 'window', color: 'window', snow: 0 });
  if (d < 2) return;
  // three gardens behind the glass, far up, where one can have lunch under a tree
  for (const y of [1.86, 3.25, 4.12]) {
    k.sheet((u, v) => { const [x, z] = outside(-F * 0.9 + F * 1.8 * u, R + 0.0015); return [x, y + 0.13 * v, z]; }, 18, 1, { exact: true, kind: 'flood', color: mixColor('glass', 'pineLight', 0.25), aux: 0.5, rough: 0.15, metal: 0.3, snow: 0 }); // prettier-ignore
    for (let i = 0; i < 9; i++) {
      const [x, z] = outside(-F * 0.8 + (F * 1.6 * i) / 8, R + 0.003);
      k.ball(0.021, { at: [x, y + 0.042 + 0.012 * (i % 2), z], scale: [0.9, 1.5, 0.35], sub: 2, lump: { amp: 0.25, freq: 3, seed: i }, kind: 'leaf', color: 'pineLight', snow: 0 }); // prettier-ignore
    }
  }
}

/** Wonderland, the girl's head of white wire before the Bow, as tall as a house of four storeys. You can walk in. Its foot is at the origin, it is 0.3 tall. */
export function wonderland(k) {
  const { d } = k,
    H = 0.3,
    lerp = (t, pts) => {
      let i = 0;
      while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
      const [a, va] = pts[i],
        [b, vb] = pts[i + 1],
        u = clamp((t - a) / (b - a));
      return va + (vb - va) * u * u * (3 - 2 * u);
    };
  const wide = [[0, 0.052], [0.2, 0.046], [0.32, 0.068], [0.52, 0.082], [0.72, 0.08], [0.88, 0.056], [0.96, 0.032], [1, 0]], // prettier-ignore
    face = [[0, 0.036], [0.2, 0.042], [0.29, 0.082], [0.4, 0.084], [0.6, 0.086], [0.76, 0.084], [0.9, 0.056], [0.97, 0.03], [1, 0]], // prettier-ignore
    nape = [[0, 0.062], [0.24, 0.056], [0.45, 0.088], [0.68, 0.108], [0.86, 0.08], [0.96, 0.042], [1, 0]]; // prettier-ignore
  const at = (a, t) => {
    const s = sin(a),
      c = cos(a),
      nose =
        c > 0
          ? 0.024 * exp(-((a / 0.2) ** 2)) * exp(-(((t - 0.46) / 0.075) ** 2)) +
            0.007 * exp(-((a / 0.3) ** 2)) * exp(-(((t - 0.355) / 0.03) ** 2))
          : 0,
      eyes = c > 0 ? -0.012 * (exp(-(((a - 0.42) / 0.17) ** 2)) + exp(-(((a + 0.42) / 0.17) ** 2))) * exp(-(((t - 0.55) / 0.05) ** 2)) : 0;
    return [s * lerp(t, wide), t * H, c * (lerp(t, c > 0 ? face : nape) + eyes) + nose];
  };
  const wire = { straight: true, seg: d === 2 ? 4 : 3, caps: false, kind: 'lacquer', color: 'canvas', snow: 0.2 },
    M = [0, 14, 22][d],
    N = [0, 9, 16][d],
    turn = (a) => (a > PI ? a - TAU : a);
  if (!d) return void k.ball(0.11, { at: [0, 0.18, 0], scale: [0.75, 1.1, 0.95], sub: 1, kind: 'paint', color: 'canvas', snow: 0.3 });
  k.cyl(0.075, 0.075, 0.012, { at: [0, 0.004, -0.006], seg: 20, kind: 'stone', color: 'stone', snow: 0.6 });
  for (let i = 0; i < M; i++) {
    const a = turn((i / M) * TAU);
    k.tube(Array.from({ length: N * 2 + 1 }, (_, j) => at(a, 0.02 + (0.975 * j) / (N * 2))), 0.0016, wire); // prettier-ignore
  }
  for (let j = 1; j < N; j++) {
    const t = 0.02 + (0.975 * j) / N,
      m = d === 2 ? 30 : 18;
    k.tube(
      Array.from({ length: m }, (_, i) => at(turn((i / m) * TAU), t)),
      0.0014,
      { ...wire, closed: true },
    );
  }
}
