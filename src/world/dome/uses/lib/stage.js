// What a show is built of: trusses, speakers, barriers, desks, cases. In the units of the building unless it says otherwise (then open a frame with spot() first).
import { FLOOR } from '../../shape.js';

const { sin, cos, max, hypot, atan2, abs, PI, round } = Math,
  Y = FLOOR.y;

/** First thing in a static(): from a step away nobody sees that an edge is broken, and a box with whole edges costs a quarter. */
export function crisp(k) {
  if (k.d !== 1) return k;
  const box = k.box;
  k.box = (w, h, d, o) => box.call(k, w, h, d, { ...o, bevel: 0 });
  return k;
}
/** A thin pipe without ends, as cheap as it can be: n sides. */
export function pipe(k, a, b, r, n, o) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    l = hypot(x, y, z) || 1,
    raw = { p: [], n: [], g: [], i: [] },
    // two ways across
    flat = abs(y) < l * 0.9,
    ux = flat ? z / l : y / l,
    uy = flat ? 0 : -x / l,
    uz = flat ? -x / l : 0,
    m = hypot(ux, uy, uz) || 1;
  const U = [ux / m, uy / m, uz / m],
    V = [(y * U[2] - z * U[1]) / l, (z * U[0] - x * U[2]) / l, (x * U[1] - y * U[0]) / l];
  for (let i = 0; i <= n; i++) {
    const q = (i / n) * PI * 2,
      N = [0, 1, 2].map((j) => U[j] * cos(q) + V[j] * sin(q));
    for (const e of [a, b]) {
      raw.p.push(e[0] + N[0] * r, e[1] + N[1] * r, e[2] + N[2] * r);
      raw.n.push(...N);
      raw.g.push(e === a ? 0 : l, i / n);
    }
  }
  for (let i = 0; i < n; i++) raw.i.push(i * 2, i * 2 + 3, i * 2 + 1, i * 2, i * 2 + 2, i * 2 + 3);
  k.emit(raw, o);
}
/** A straight piece of truss from a to b: four pipes and what holds them apart. */
export function truss(k, a, b, { w = 0.044, color = 'silver', cell = 0.062 } = {}) {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    l = hypot(x, y, z),
    o = { kind: 'metal', color, snow: 0, rough: 0.42 };
  k.at(a, [0, atan2(x, z), 0], () =>
    k.at([0, 0, 0], [-atan2(y, hypot(x, z)), 0, 0], () => {
      if (!k.d) return void k.box(w * 0.8, w * 0.8, l, { at: [0, 0, l / 2], ...o, color: 'steel' });
      const h = w / 2,
        fine = k.d === 2;
      for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) pipe(k, [sx * h, sy * h, 0], [sx * h, sy * h, l], 0.0033, fine ? 6 : 3, o); // prettier-ignore
      const n = max(1, round(l / (cell * (fine ? 1 : 2)))),
        d = l / n;
      for (let i = 0; i < n; i++) {
        const s = i % 2 ? h : -h;
        for (const e of [h, -h]) {
          pipe(k, [e, -s, i * d], [e, s, (i + 1) * d], 0.0016, fine ? 4 : 3, o);
          if (fine) pipe(k, [-s, e, i * d], [s, e, (i + 1) * d], 0.0016, 4, o);
        }
      }
    }),
  );
}
/** A truss bent into a ring, or a part of one, that lies or stands: at(t) gives its points. */
export function bent(k, at, n, o = {}) {
  let a = at(0);
  for (let i = 1; i <= n; i++) {
    const b = at(i / n);
    truss(k, a, b, o);
    a = b;
  }
}
/** Loudspeakers on a chain, bent like a J. at: where the chain ends; turn: where they look. */
export function flown(k, at, turn, n = 8, { w = 0.15, h = 0.036, tilt = 0.012 } = {}) {
  k.at(at, [0, turn, 0], () => {
    k.box(w * 1.02, 0.008, 0.05, { at: [0, 0.006, 0], kind: 'metal', color: 'iron', snow: 0 });
    k.cyl(0.002, 0.002, 0.3, { at: [0, 0.155, 0], seg: 5, kind: 'metal', color: 'iron', snow: 0 });
    let y = 0,
      z = 0,
      q = 0.02;
    for (let i = 0; i < n; i++) {
      q += tilt * (1 + i * 0.55);
      k.at([0, y, z], [q, 0, 0], () => {
        k.box(w, h * 0.95, 0.062, { at: [0, -h / 2, 0], bevel: 0.003, kind: 'plaster', color: 'ink', snow: 0 });
        if (k.d) k.box(w * 0.94, h * 0.8, 0.003, { at: [0, -h / 2, 0.0312], bevel: 0, kind: 'metal', color: 'slate', rough: 0.6, snow: 0 });
        if (k.d === 2)
          k.box(w * 0.3, h * 0.82, 0.004, { at: [0, -h / 2, 0.0315], bevel: 0, kind: 'metal', color: 'iron', rough: 0.4, snow: 0 });
      });
      y -= h * cos(q);
      z -= h * sin(q);
    }
  });
}
/** Boxes for what one feels in the stomach. In a frame of the street. */
export function woofer(k, { w = 0.2, h = 0.13, d = 0.16 } = {}) {
  k.box(w, h, d, { at: [0, h / 2, 0], bevel: 0.006, kind: 'plaster', color: 'ink', snow: 0 });
  if (!k.d) return;
  k.box(w * 0.93, h * 0.88, 0.004, { at: [0, h / 2, d / 2], kind: 'metal', color: 'slate', rough: 0.6, bevel: 0, snow: 0 });
  if (k.d === 2)
    for (const s of [-1, 1])
      k.box(0.02, 0.012, 0.004, { at: [s * w * 0.35, h * 0.9, d / 2 + 0.002], kind: 'metal', color: 'silver', snow: 0 });
}
/** The road case in which everything travels. In a frame of the street. */
export function flightcase(k, { w = 0.2, h = 0.15, d = 0.12, color = 'ink' } = {}) {
  k.box(w, h, d, { at: [0, h / 2 + 0.018, 0], bevel: 0.004, kind: 'skin', color, rough: 0.5, snow: 0 });
  if (!k.d) return;
  const edge = { kind: 'metal', color: 'silver', snow: 0, bevel: 0 };
  for (const y of [0.02, h * 0.7 + 0.018, h + 0.016]) k.box(w + 0.003, 0.0055, d + 0.003, { at: [0, y, 0], ...edge });
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    k.box(0.006, h, 0.006, { at: [(x * w) / 2, h / 2 + 0.018, (z * d) / 2], ...edge }); // prettier-ignore
    k.cyl(0.009, 0.009, 0.008, { at: [x * (w / 2 - 0.02), 0.009, z * (d / 2 - 0.02)], rot: [0, 0, PI / 2], seg: 9, kind: 'leather', color: 'iron', snow: 0 });
  } // prettier-ignore
}
/** A fence of steel for the first row to lean on, along x. In a frame of the street. */
export function fence(k, len, { h = 0.2 } = {}) {
  const pipe = { kind: 'metal', color: 'silver', snow: 0, seg: 6, caps: false },
    n = max(1, round(len / 0.24));
  k.tube([[-len / 2, h, 0], [len / 2, h, 0]], 0.0062, { straight: true, steps: 1, ...pipe }); // prettier-ignore
  if (!k.d) return;
  k.box(len, h * 0.62, 0.003, { at: [0, h * 0.42, 0], kind: 'metal', color: 'steel', rough: 0.5, bevel: 0, snow: 0 });
  for (let i = 0; i <= n; i++) {
    const x = (i / n - 0.5) * len;
    k.box(0.007, h, 0.007, { at: [x, h / 2, 0], kind: 'metal', color: 'silver', bevel: 0, snow: 0 });
    if (k.d === 2) k.tube([[x, h * 0.9, -0.002], [x, 0.004, -0.09]], 0.0036, { straight: true, steps: 1, ...pipe }); // prettier-ignore
  }
}
/** A desk full of small lights, and the lamp that bends over it. Whoever works at it looks along +z. In a frame of the street. */
export function desk(k, { w = 0.44, color = 'ink' } = {}) {
  k.box(w, 0.16, 0.1, { at: [0, 0.08, 0.03], kind: 'plaster', color, snow: 0 });
  k.at([0, 0.178, 0], [-0.2, 0, 0], () => {
    k.box(w, 0.022, 0.17, { at: [0, 0, 0.02], bevel: 0.004, kind: 'metal', color: 'slate', rough: 0.5, snow: 0 });
    if (!k.d) return;
    const nx = k.d === 2 ? 24 : 10,
      nz = k.d === 2 ? 4 : 2;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++)
        k.box((w / nx) * 0.42, 0.003, 0.008, { at: [((i + 0.5) / nx - 0.5) * w * 0.94, 0.0125, -0.045 + (j / nz) * 0.14], kind: 'neon', color: ['amber', 'neonGreen', 'neonBlue', 'neonRed', 'window'][(i * 7 + j * 3) % 5], bevel: 0, snow: 0 }); // prettier-ignore
  });
  for (const s of [-1, 1]) {
    k.box(0.13, 0.085, 0.006, { at: [s * w * 0.25, 0.27, 0.105], rot: [0.12, 0, 0], kind: 'plaster', color: 'ink', snow: 0 });
    k.box(0.12, 0.074, 0.002, {
      at: [s * w * 0.25, 0.27, 0.1005],
      rot: [0.12, PI, 0],
      kind: 'skin',
      color: s > 0 ? 'riverBlue' : 'turquoise',
      glow: 0.18,
      bevel: 0,
      snow: 0,
    });
  }
}
/** A lamp that turns its head, hung under a truss. at: its lens. */
export function mover(k, at, turn = 0) {
  const o = { kind: 'plaster', color: 'ink', snow: 0 };
  k.at(at, [0, turn, 0], () => {
    k.box(0.034, 0.012, 0.034, { at: [0, 0.058, 0], ...o });
    if (k.d) for (const s of [-1, 1]) k.box(0.005, 0.045, 0.014, { at: [s * 0.019, 0.032, 0], ...o });
    k.cyl(0.0135, 0.0105, 0.036, { at: [0, 0.018, 0], seg: 12, ...o });
    if (k.d) k.cyl(0.0125, 0.0125, 0.002, { at: [0, 0, 0], seg: 12, kind: 'neon', color: 'window', snow: 0 });
  });
}
/** A platform with a dark skirt and a floor that shines. Outline [[x, z], ...] as for extrude: seen from above, +z down the page. */
export function deck(k, x0, x1, z0, z1, h, { color = 'ink', skirt = 'ink', edge = 'silver', rough = 0.24 } = {}) {
  const w = x1 - x0,
    d = z1 - z0,
    at = [(x0 + x1) / 2, Y + h - 0.006, (z0 + z1) / 2];
  k.box(w, 0.012, d, { at, kind: 'skin', color, rough, bevel: 0.002, snow: 0 });
  k.box(w - 0.01, h - 0.01, d - 0.01, { at: [at[0], Y + (h - 0.01) / 2, at[2]], kind: 'cloth', color: skirt, bevel: 0, snow: 0 });
  if (k.d && edge) k.box(w + 0.003, 0.004, d + 0.003, { at: [at[0], Y + h - 0.013, at[2]], kind: 'metal', color: edge, bevel: 0, snow: 0 });
}
