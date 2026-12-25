// Winter grass at the water: tall prairie grass with its feathery heads, reeds, and cattails, all dry, frosted and stiff.
//
// Every clump draws the lots of all its stalks at every level of detail and then shows the first of them, those with a head and the tall ones
// before the rest. So nothing moves or grows when the level changes: a nearer look only adds the lesser stalks in between.
import { mixColor } from '../../../core/kit.js';
import { rng, clamp, smoothstep, TAU } from '../../../core/random.js';

const straw = mixColor('weathered', 'canvasDark', 0.62),
  tan = mixColor('weathered', 'straw', 0.42),
  brown = mixColor('weathered', 'walnut', 0.3),
  silver = mixColor('canvas', 'weathered', 0.16),
  frost = mixColor('snow', 'canvas', 0.12),
  velvet = mixColor('walnut', 'redrock', 0.45),
  reedy = mixColor('weathered', 'strawDark', 0.35),
  reedTop = mixColor('strawDark', 'weathered', 0.55);
const { sin, cos, max, round, sqrt, ceil } = Math;

/**
 * A stalk or blade: three-sided, bending by `lean` toward `dir` and drooping by `droop` at the tip. Returns its tip and the direction there.
 * o: steps, taper (what is left of r0 at the tip; without it the blade runs out in a point), club: it starts in a point instead and grows to taper x r0 at the tip, so that three facets make a stalk that carries something
 */
export function blade(k, base, len, dir, lean, droop, r0, o = {}) {
  const n = o.steps ?? [1, 2, 4][k.d],
    fine = ceil(8 / n),
    raw = { p: [], n: [], g: [], i: [] },
    dx = sin(dir),
    dz = cos(dir),
    spin = o.spin ?? dir,
    point = o.club ? 0 : o.taper ? -1 : n;
  let x = base[0],
    y = base[1],
    z = base[2],
    tip,
    last = 0;
  const angle = (t) => lean * (0.35 + 0.65 * t) + droop * t * t * t; // from upright
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      a = angle(t),
      ca = cos(a),
      sa = sin(a),
      sides = i === point ? 1 : 3,
      now = raw.p.length / 3;
    // the same curve, however few the steps
    if (i)
      for (let q = 0; q < fine; q++) {
        const b = angle(t - (q + 0.5) / fine / n),
          l = len / n / fine;
        x += dx * sin(b) * l;
        z += dz * sin(b) * l;
        y += cos(b) * l;
      }
    const r = sides === 1 ? 0 : r0 * (o.taper ? 1 - (1 - o.taper) * t : max(0.12, 1 - t ** 2.2)),
      fw = o.wide ?? 1; // wide: a flat leaf rather than a round stalk
    for (let j = 0; j < sides; j++) {
      const q = spin + (j / 3) * TAU,
        u = sin(q) * fw,
        v = cos(q); // u across, v along the bend
      const cx = cos(dir),
        cz = -sin(dir),
        X = sides === 1 ? dx * sa : cx * u + dx * ca * v,
        Y = sides === 1 ? ca : -sa * v,
        Z = sides === 1 ? dz * sa : cz * u + dz * ca * v,
        l = Math.hypot(X, Y, Z) || 1;
      raw.p.push(x + X * r, y + Y * r, z + Z * r);
      raw.n.push(X / l, Y / l, Z / l);
      raw.g.push(t * len, (j / 3) * TAU * r0);
    }
    if (i)
      for (let j = 0; j < 3; j++) {
        const e = (j + 1) % 3;
        if (i === point) raw.i.push(last + j, last + e, now);
        else if (point === i - 1) raw.i.push(last, now + e, now + j);
        else raw.i.push(last + j, last + e, now + e, last + j, now + e, now + j);
      }
    last = now;
    if (i === n) tip = [x, y, z, a];
  }
  const y0 = base[1],
    h = max(0.02, tip[1] - y0),
    ph = o.phase ?? k.rng(),
    stiff = o.stiff ?? 0.55;
  k.emit(raw, {
    kind: 'straw',
    color: straw,
    snow: 0.35,
    phase: ph,
    ...o.mat,
    wind: o.wind ?? ((_, Y) => stiff * clamp((Y - y0) / h) ** 1.7 * Math.min(1, len / 0.35)),
    tint:
      o.tint ??
      ((_, Y) => {
        const t = clamp((Y - y0) / h);
        return ph > 0.86 && t > 0.3
          ? frost
          : t < 0.12
            ? brown
            : mixColor(ph > 0.5 ? straw : tan, frost, 0.55 * smoothstep(0.35, 1, t) * (0.4 + ph));
      }),
  });
  return tip;
}

/** A clump of prairie grass. seed: which clump, o: { n stalks, height, lee: direction the heads blow, plumes: share of the stalks with a head } */
export function prairie(k, seed, x, y, z, { n = 9, height = 0.44, lee = 0.96, plumes = 0.6 } = {}) {
  const d = k.d,
    r = rng(`prairie${seed}`),
    at = (q) => {
      const a = r() * TAU,
        s = q * sqrt(r());
      return [x + sin(a) * s, y - 0.012, z + cos(a) * s, a];
    };
  const stalks = Array.from({ length: n }, () => ({
    at: at(0.035),
    l: height * r.range(0.78, 1.12),
    dir: lee + r.range(-0.7, 0.7),
    lean: r.range(0.06, 0.24),
    ph: r(),
    head: r() < plumes,
    rays: Array.from({ length: 6 }, (_, j) => [j / 6, r.range(0.085, 0.13), r.range(-0.55, 0.55), r.range(0.15, 0.75), r.range(0.6, 1.5)]),
  })).sort((p, q) => q.head - p.head || q.l - p.l);
  const leaves = Array.from({ length: round(n * 1.5) }, () => {
    const p = at(0.045);
    return [p, height * r.range(0.35, 0.8), p[3] + r.range(-0.6, 0.6), r.range(0.25, 0.75), r.range(0.5, 1.7), r()];
  });
  const wind = (_, Y) => 0.75 * clamp((Y - y) / height) ** 1.6,
    tuft = (top) => (_, Y) => (Y > top + 0.02 ? frost : silver);
  if (!d) {
    for (const q of stalks.slice(0, max(3, round(n * 0.42))))
      blade(k, q.at, q.l + (q.head ? 0.07 : 0), q.dir, q.lean, 0.3, 0.004, {
        club: q.head,
        taper: q.head && 1.8,
        wind,
        phase: q.ph,
        tint: q.head ? (_, Y) => (Y > y + 0.1 ? silver : tan) : undefined,
      });
    return;
  }
  leaves
    .slice(0, round(n * [0, 0.6, 1.5][d]))
    .forEach(([p, l, dir, lean, droop, ph], i) =>
      blade(k, p, l, dir, lean, droop, [0, 0.0036, 0.003][d], { wide: 1.7, steps: d === 2 ? 3 : i < n * 0.3 ? 2 : 1, phase: ph }),
    );
  for (const q of stalks) {
    const tip = blade(k, q.at, q.l, q.dir, q.lean, 0.18, [0, 0.0032, 0.0025][d], {
      steps: d === 2 ? 4 : 1,
      club: d < 2 && q.head,
      taper: (d === 2 || q.head) && 0.6,
      wind,
      phase: q.ph,
    });
    if (!q.head) continue;
    // the head: hair-thin rays leaving the stalk one above the other, all combed the way the wind blows
    (d === 2 ? q.rays : [q.rays[0], q.rays[3]]).forEach(([t, l, turn, lean, droop], i) => {
      const back = 0.05 * t;
      blade(
        k,
        [tip[0] - sin(q.dir) * sin(q.lean) * back, tip[1] - back * 0.95, tip[2] - cos(q.dir) * sin(q.lean) * back],
        l * (1 - 0.25 * t),
        q.dir + turn,
        lean,
        droop,
        [0, 0.0072, 0.0046][d],
        { steps: d === 2 ? 3 : 2 - i, phase: q.ph, wind, tint: tuft(tip[1]), mat: { kind: 'wool', color: silver, snow: 0.5 } },
      );
    });
  }
}

/** Reeds and cattails, frozen in where they stood. seed: which clump */
export function reeds(k, seed, x, y, z, { n = 8, height = 0.4, spread = 0.09, heads = 0.4 } = {}) {
  const d = k.d,
    r = rng(`reeds${seed}`);
  const stalks = Array.from({ length: n }, () => {
    const a = r() * TAU,
      s = spread * sqrt(r()),
      broken = r() < 0.22;
    return {
      at: [x + sin(a) * s, y - 0.02, z + cos(a) * s],
      l: height * r.range(0.55, 1.1),
      dir: r() * TAU,
      lean: r.range(0.03, 0.16),
      ph: r(),
      broken,
      head: r() < heads && !broken,
      hl: r.range(0.055, 0.08),
      leaf: r() < 0.8 && [r.range(0.45, 0.8), r() * TAU, r.range(0.15, 0.4), r.range(0.4, 2.2)],
    };
  }).sort((p, q) => q.head - p.head || q.l - p.l);
  const tint = (l) => (_, Y) => mixColor(reedy, reedTop, clamp((Y - y) / l));
  if (!d) {
    for (const q of stalks.slice(0, max(3, round(n * 0.45))))
      blade(k, q.at, q.l + (q.head ? q.hl : 0), q.dir, q.lean, q.broken ? 2.3 : 0.12, 0.0045, {
        club: q.head,
        taper: q.head && 2.9,
        phase: q.ph,
        stiff: 0.35,
        tint: q.head ? (_, Y) => (Y > y + 0.1 ? velvet : reedy) : tint(q.l),
      });
    return;
  }
  for (const q of stalks) {
    const tip = blade(k, q.at, q.l, q.dir, q.lean, q.broken ? 2.3 : 0.12, [0, 0.0046, 0.0036][d], {
      steps: d === 2 ? 4 : q.broken ? 2 : 1,
      taper: (d === 2 || q.head) && 0.75,
      phase: q.ph,
      stiff: 0.35,
      tint: tint(q.l),
    });
    if (q.head) {
      const hl = q.hl,
        w = 0.35 * clamp((tip[1] - y) / height) ** 1.7,
        top = [tip[0], tip[1] + hl * 0.45, tip[2]];
      k.lathe(
        d === 2
          ? [
              [0, -hl / 2],
              [0.0085, -hl / 2 + 0.004],
              [0.0115, -hl * 0.2],
              [0.0115, hl * 0.3],
              [0.006, hl / 2],
            ]
          : [
              [0.0112, -hl * 0.46],
              [0.0118, hl * 0.42],
            ],
        { seg: 11, at: top, kind: 'fur', color: velvet, wind: w, phase: q.ph, snow: 0.5 },
      );
      if (d === 2)
        k.cyl(0.0016, 0.0008, 0.04, {
          seg: 5,
          open: true,
          at: [top[0], top[1] + hl / 2 + 0.018, top[2]],
          kind: 'straw',
          color: tan,
          wind: w,
          phase: q.ph,
        });
      k.lathe(
        d === 2
          ? [
              [0.0105, -0.0035],
              [0.0135, 0.0005],
              [0.0105, 0.0055],
              [0.0055, 0.0078],
              [0, 0.0084],
            ]
          : [
              [0.0135, -0.002],
              [0, 0.0094],
            ],
        { seg: 9, crease: 3, at: [top[0], top[1] + hl / 2 - 0.001, top[2]], kind: 'snow', color: 'snow', aux: 0.09, wind: w, phase: q.ph },
      );
    }
    if (d === 2 && q.leaf) blade(k, q.at, q.l * q.leaf[0], q.leaf[1], q.leaf[2], q.leaf[3], 0.0036, { wide: 1.9, phase: q.ph, stiff: 0.4 });
  }
}
