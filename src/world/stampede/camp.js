import { mixColor } from '../../core/kit.js';
import { TAU, clamp, lerp, noise3, rng, smoothstep } from '../../core/random.js';
import { bar, block, cap, heap, hoop, post } from './lib/parts.js';
import { bead, lantern } from './lib/lights.js';

// The camp where the Elbow meets the Bow. Canvas, poles, a fire, people who sit and talk. The families of Treaty 7 own the designs on their tipis, so none is drawn
// here: the canvas is plain, and it stays plain. Everybody wears what people wear on a winter evening.
//
// Places are in map axes about the anchor: [u, v], u to the right (+x), v toward the glass and the desk (+z). The glass is close by on that side.
export const FIRE = [-0.1, -0.05];
/** Doors look east, toward the sunrise: that is to the left and to the front. */
export const TIPIS = [
  { at: [-0.6, -0.36], r: 0.345, high: 0.8, turn: -0.72, seed: 3, tone: 0.1, smoke: true },
  { at: [0.35, 0.37], r: 0.325, high: 0.745, turn: -0.88, seed: 8, tone: 0.34, smoke: true },
  { at: [0.86, 0.95], r: 0.285, high: 0.665, turn: -0.66, seed: 14, tone: 0.0, smoke: false },
];
/** Two logs to sit on: middle, which way one looks from it, length. The second one has room for one more. */
export const LOGS = [
  { at: [-0.319, 0.117], turn: 2.22, long: 0.31 },
  { at: [-0.045, -0.315], turn: -0.12, long: 0.4 },
];
export const SEAT = 0.086;
export const CHAIR = { at: [0.148, -0.022], h: -1.63, seat: 0.112 };
export const DOG = { at: [-0.285, -0.14], h: 2.2 };
export const LADLE = 0.135;
/** Where the pot hangs, over the ground. */
export const HOOK = 0.222;
const { sin, cos, PI, max, min, abs, sqrt } = Math,
  WOOD = { kind: 'wood', color: 'weathered' },
  POLE = { kind: 'wood', color: mixColor('aspen', 'board', 0.55), snow: 0.3 };

/** Strips of canvas, sewn together: two rows of stitches along every seam. No other line is on them. */
export const regions = (ctx) => ({
  seams: ctx.ink.region('camp:seams', 320, 128, (c, { w, h }) => {
    c.lineWidth = 1;
    for (let i = 1; i < 6; i++) {
      const y = (i / 6) * h + 0.5;
      c.strokeStyle = 'rgba(96, 74, 48, .3)';
      c.setLineDash([]);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
      c.strokeStyle = 'rgba(96, 74, 48, .26)';
      c.setLineDash([2, 2]);
      c.beginPath();
      c.moveTo(0, y + 2.5);
      c.lineTo(w, y + 2.5);
      c.stroke();
      // and where a strip was not long enough
      c.setLineDash([]);
      const x = Math.round(((i * 0.37 + 0.11) % 1) * w) + 0.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x, y - h / 6);
      c.stroke();
    }
    c.setLineDash([]);
  }),
});

// ---- a tipi --------------------------------------------------------------------------------------------------------------------------
const POLES = 12;
/** A place on the cover: a = 0 is the door, t runs from the ground to where the poles cross. The front leans more than the back. */
function onCover({ r, high }, a, t, out = 0) {
  const e = abs((((((a / TAU) * POLES) % 1) + 1) % 1) - 0.5) * 2, //      1 at a pole, 0 between two of them
    hollow = 1 - 0.05 * (1 - e * e) * sqrt(max(0, sin(PI * min(1, t * 0.86 + 0.1)))),
    q = (r * (1 - t) + 0.026 * t) * hollow + out,
    egg = 1 + 0.07 * cos(a);
  return [sin(a) * q * 0.97, high * t, cos(a) * q * egg - 0.045 * t];
}
export function tipi(k, o, ground, seams = null) {
  const { r, high, seed, tone } = o,
    { d } = k,
    fine = d === 2,
    g = rng(`tipi:${seed}`),
    canvas = { kind: 'tent', color: mixColor('canvas', 'canvasDark', tone), exact: true, two: true, phase: (seed * 0.17) % 1 },
    around = d ? POLES * (fine ? 5 : 2) : POLES;
  // The cover. The light sits low and fades toward the top, and where a pole leans on the canvas there is its shadow.
  const smoked = mixColor(canvas.color, 'inkSoft', 0.55);
  k.sheet((u, v) => onCover(o, u * TAU + PI, lerp(-0.045, 0.955, v)), around, [1, 4, 13][d], {
    ...canvas,
    snow: 0.5,
    ink: seams,
    // years of smoke have darkened it round the hole
    tint: (x, y, z) => mixColor(canvas.color, smoked, 0.85 * smoothstep(0.7, 1, y / high + 0.07 * noise3(x * 30, y * 9, z * 30))),
    aux: (x, y, z) => {
      const t = clamp(y / high),
        a = Math.atan2(x, z + 0.045 * t),
        e = abs((((((a / TAU) * POLES) % 1) + 1) % 1) - 0.5) * 2;
      if (!d) return 0.6 * t; // a lantern, seen from the desk
      return clamp(0.08 + 0.95 * t ** 1.25 + (fine ? 0.3 * smoothstep(0.75, 1, e) : 0));
    },
  });
  // the poles, where they come out at the top and cross
  const N = d ? POLES : 5;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.0) / N) * TAU,
      from = onCover(o, a, 0.9, -0.004),
      foot = onCover(o, a, 0, 0),
      mid = [sin(a + 1.9) * 0.012, high, -0.045 + cos(a + 1.9) * 0.012],
      l = 0.3 + 0.11 * g(),
      to = mid.map((q, j) => q + (q - foot[j]) * l);
    bar(k, from, to, (t) => (d ? 0.0078 : 0.011) - 0.003 * t, { sides: [3, 4, 6], ...POLE, snow: 0.5 });
  }
  if (!d) return;
  for (const [y, q] of [[0.968, 0.031], [0.982, 0.029], [0.996, 0.0295]]) if (fine || q === 0.029) hoop(k, q, 0.0052, { at: [0, high * y, -0.045], rot: [PI / 2 + 0.06, y * 9, 0], around: [6, 8, 18], sides: [3, 4, 6], kind: 'cloth', color: 'rawhide', snow: 0.2 }); // prettier-ignore
  // two flaps beside the smoke hole, each held open by a pole of its own
  for (const s of [-1, 1]) {
    const A = onCover(o, s * 0.2, 0.655, 0.004),
      B = onCover(o, s * 0.26, 0.94, 0.006),
      C = [s * (0.085 + r * 0.24), high * 1.045, 0.062],
      D = [s * (0.03 + r * 0.2), high * 0.8, r * 0.33];
    k.sheet(
      (u, v) => {
        const p = A.map((q, j) => lerp(q, B[j], v)),
          e = D.map((q, j) => lerp(q, C[j], v)),
          belly = 0.014 * sin(u * PI) * sin(v * PI);
        return p.map((q, j) => lerp(q, e[j], u) + (j === 2 ? belly : 0));
      },
      fine ? 6 : 1,
      fine ? 6 : 2,
      { ...canvas, aux: 0.72, snow: 0.3, wind: (x, y, z) => 0.05 * clamp((abs(x) - 0.05) * 6) },
    );
    const back = onCover(o, s * 2.35, 0, 0.05);
    bar(k, [back[0], ground(back[0], back[2]), back[2]], [C[0], C[1] - 0.004, C[2] - 0.006], 0.0052, { sides: [3, 3, 6], ...POLE });
  }
  // the front seam with its pins, above the door
  const pins = fine ? 8 : 4;
  if (fine)
    k.sheet((u, v) => onCover(o, (u - 0.5) * lerp(0.13, 0.36, v), lerp(0.42, 0.93, v), 0.0032), 3, 10, { ...canvas, aux: 0.75, snow: 0.2 });
  for (let i = 0; i < pins; i++) {
    const t = lerp(0.46, 0.68, i / (pins - 1)),
      w = 0.028,
      p = onCover(o, 0, t, 0.008);
    bar(k, [-w, p[1] + 0.002, p[2]], [w, p[1] - 0.002, p[2]], 0.0024, { sides: [3, 3, 5], ...POLE, snow: 0 });
  }
  // the door: an oval with the warmth of the inside in it. Its cover hangs from a pin and is pulled aside
  const door = (u, v) => onCover(o, (2 * u - 1) * sin(PI * v) * 0.205, 0.215 - cos(PI * v) * 0.185, 0.0035);
  k.sheet(door, fine ? 6 : 2, fine ? 16 : 7, { ...canvas, kind: 'window', color: 'leather', snow: 0, tint: (x, y) => mixColor(mixColor('ember', 'leather', 0.68), 'walnut', smoothstep(0.02, 0.38, y / high)) }); // prettier-ignore
  k.sheet(
    (u, v) => {
      const s = 1 - v, //                                       0 at the pin, 1 at the ground
        mid = lerp(0.03, 0.27, s ** 0.7),
        wide = lerp(0.06, 0.215, s ** 0.8),
        fold = sin(u * PI * 3 + 0.4) * 0.5 + 0.5;
      return onCover(o, mid + (u - 0.5) * wide, lerp(0.012, 0.435, v), 0.006 + 0.016 * fold * (0.35 + 0.65 * s));
    },
    fine ? 18 : 6,
    fine ? 10 : 3,
    { ...canvas, color: mixColor(canvas.color, 'canvasDark', 0.5), aux: 0.55, snow: 0.2, wind: (x, y) => 0.05 * clamp(1 - y / high / 0.4) },
  );
  if (fine) {
    k.tube(Array.from({ length: 33 }, (_, i) => door(i < 17 ? 0 : 1, i < 17 ? i / 16 : 2 - i / 16)), 0.0024, { closed: true, seg: 5, steps: 48, kind: 'cloth', color: 'canvasDark', snow: 0 }); // prettier-ignore
    // pegs and their loops
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU,
        p = onCover(o, a, 0.012, 0.012),
        q = onCover(o, a, 0, 0.04);
      if (abs(sin(a / 2)) < 0.22) continue;
      bar(k, [q[0], ground(q[0], q[2]) - 0.02, q[2]], [p[0] * 1.01, p[1] + 0.03, p[2] * 1.01], 0.0042, {
        ...WOOD,
        color: 'board',
        snow: 0.3,
      });
    }
  }
  // snow against the foot of it, less before the door
  k.sheet(
    (u, v) => {
      const a = u * TAU,
        n = noise3(sin(a) * 2 + seed, 1.7, cos(a) * 2),
        w = (0.045 + 0.075 * n) * (1 - 0.8 * smoothstep(0.75, 0.97, cos(a))),
        q = 1 - v, //                                            v = 1 against the canvas
        p = onCover(o, a, 0.0, -0.012 + q * (w + 0.012)),
        y = 0.052 * (0.5 + n) * (1 - 0.8 * smoothstep(0.75, 0.97, cos(a))) * (1 - q) ** 1.5;
      return [p[0], ground(p[0], p[2]) + y - 0.004 * q, p[2]];
    },
    fine ? 48 : 18,
    fine ? 5 : 2,
    { exact: true, kind: 'snow', color: 'snow', aux: (x, y, z) => (y - ground(x, z) + 0.01) / 0.25 },
  );
}

// ---- the fire and what stands round it -----------------------------------------------------------------------------------------------------
export function fireplace(k, ground) {
  const { d } = k,
    fine = d === 2,
    y = ground(0, 0),
    n = fine ? 11 : 7;
  if (!d) {
    k.cyl(0.075, 0.095, 0.03, { at: [0, y + 0.012, 0], seg: 20, kind: 'stone', color: 'stoneDark', snow: 0.3 });
    return void k.cyl(0.002, 0.05, 0.17, {
      at: [0, y + 0.1, 0],
      seg: 18,
      open: true,
      kind: 'flame',
      color: 'amber',
      tint: (_, q) => (q > 0 ? 'ember' : 'window'),
    });
  }
  k.cyl(0.074, 0.08, 0.012, { at: [0, y + 0.004, 0], seg: 20, kind: 'earth', color: 'inkSoft', snow: 0 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU,
      s = 0.022 + 0.006 * noise3(i * 3.7, 2);
    k.ball(s, { at: [sin(a) * 0.088, y + s * 0.42, cos(a) * 0.088], scale: [1.15, 0.8, 0.95], rot: [0, a * 2.3, 0], sub: fine ? 2 : 1, lump: { amp: 0.004, freq: 40, seed: i }, kind: 'stone', color: i % 3 ? 'stone' : 'stoneDark', snow: 0.45 }); // prettier-ignore
  }
  // wood that burns, laid like a star
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.3;
    bar(k, [sin(a) * 0.07, y + 0.016, cos(a) * 0.07], [sin(a) * -0.008, y + 0.05 + 0.004 * (i % 3), cos(a) * -0.008], (t) => 0.0098 - 0.0015 * t, { sides: [3, 5, 8], kind: 'bark', color: 'walnut', snow: 0 }); // prettier-ignore
  }
  const g = rng('embers');
  for (let i = 0; i < (fine ? 34 : 9); i++) {
    const a = g() * TAU,
      q = sqrt(g()) * 0.055;
    bead(k, [sin(a) * q, y + 0.012 + 0.01 * g(), cos(a) * q], (fine ? 0.0055 : 0.009) * (0.6 + 0.8 * g()), {
      kind: 'flame',
      color: g() < 0.6 ? 'ember' : 'neonRed',
    });
  }
  // three poles, a chain, a pot
  const top = [0, y + 0.345, 0];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.55,
      foot = [sin(a) * 0.155, ground(sin(a) * 0.155, cos(a) * 0.155) - 0.01, cos(a) * 0.155];
    bar(
      k,
      foot,
      foot.map((q, j) => q + (top[j] - q) * 1.12),
      (t) => 0.0062 - 0.0015 * t,
      { sides: [3, 4, 7], ...POLE, snow: 0.2 },
    );
  }
  if (fine)
    hoop(k, 0.012, 0.005, {
      at: top,
      rot: [PI / 2, 0, 0],
      around: [6, 8, 14],
      sides: [3, 4, 6],
      kind: 'straw',
      color: 'strawDark',
      snow: 0,
    });
  const links = fine ? 14 : 1;
  if (fine)
    for (let i = 0; i < links; i++) hoop(k, 0.0042, 0.0011, { at: [0, top[1] - 0.008 - i * 0.0078, 0], rot: [0, (i % 2) * (PI / 2), 0], scale: [0.7, 1.25, 0.7], around: [4, 6, 10], sides: [3, 3, 4], color: 'iron', snow: 0 }); // prettier-ignore
  else bar(k, [0, top[1], 0], [0, y + HOOK, 0], 0.0024, { snow: 0 });
}
/** The pot hangs from the chain; its origin is where it hangs. */
export function kettle(k) {
  const fine = k.d === 2,
    iron = { kind: 'metal', color: mixColor('iron', 'rust', 0.12), rough: 0.62, snow: 0 };
  k.at([0, -0.128, 0], null, () => {
    k.lathe(fine ? [[0.001, 0], [0.024, 0.002], [0.041, 0.014], [0.0475, 0.034], [0.044, 0.054], [0.0405, 0.06], [0.0445, 0.065], [0.0415, 0.0665], [0.0385, 0.061], [0.0405, 0.05], [0.001, 0.049]] : [[0.024, 0], [0.047, 0.03], [0.041, 0.064], [0.001, 0.052]], { seg: fine ? 30 : 12, ...iron, crease: 0.7 }); // prettier-ignore
    k.cyl(0.0405, 0.0405, 0.002, {
      at: [0, 0.053, 0],
      seg: fine ? 26 : 12,
      kind: 'lacquer',
      color: mixColor('ember', 'leather', 0.55),
      rough: 0.2,
      snow: 0,
    });
    if (fine) for (let i = 0; i < 9; i++) bead(k, [sin(i * 2.4) * 0.03 * sqrt((i + 1) / 9), 0.0545, cos(i * 2.4) * 0.03 * sqrt((i + 1) / 9)], 0.0044, { kind: 'lacquer', color: ['ember', 'pineLight', 'straw'][i % 3], scale: [1, 0.5, 1] }); // prettier-ignore
    hoop(k, 0.044, 0.0021, { at: [0, 0.06, 0], scale: [1, 1.55, 1], arc: PI, around: [6, 10, 22], sides: [3, 3, 5], ...iron });
  });
}
/** The hand is at the origin, the bowl LADLE below it. */
export function ladle(k) {
  const steel = { kind: 'metal', color: 'steel', rough: 0.35, snow: 0 };
  bar(k, [0, 0.022, 0], [0, -LADLE + 0.008, -0.004], 0.0027, steel);
  k.lathe([[0.0005, -0.0085], [0.0085, -0.006], [0.013, 0], [0.012, 0.0004], [0.0075, -0.0045], [0.0005, -0.0062]], { at: [0, -LADLE + 0.004, 0.006], seg: k.d === 2 ? 14 : 7, ...steel }); // prettier-ignore
}
/** Tongues of flame: [x, z, how tall, how thick, how far it leans outward]. */
export const TONGUES = [
  [0, 0, 0.078, 0.034, 0], //      one under the pot, the others round it: nothing burns through the soup
  ...[0.118, 0.092, 0.13, 0.084, 0.11, 0.098, 0.074].map((l, i) => {
    const a = i * 0.9 + 0.3,
      q = 0.034 + 0.008 * (i % 2);
    return [sin(a) * q, cos(a) * q, l, 0.019 + l * 0.04, 0.3];
  }),
];
export function tongue(k, i) {
  const [, , l, r] = TONGUES[i];
  k.lathe([[0, 0], [r * 0.7, l * 0.06], [r, l * 0.2], [r * 0.82, l * 0.42], [r * 0.44, l * 0.68], [r * 0.15, l * 0.88], [0, l]], { seg: k.d === 2 ? 14 : 9, crease: 3, kind: 'flame', color: 'amber', tint: (_, y) => mixColor(y < l * 0.16 ? 'window' : 'amber', 'ember', clamp((y / l - 0.2) * 1.5)), wind: (_, y) => clamp((y / l) ** 1.5) * 0.3 }); // prettier-ignore
}
export const spark = (k) => bead(k, [0, 0, 0], 0.0042, { kind: 'flame', color: 'amber' });
export function cup(k, color) {
  const fine = k.d === 2;
  k.lathe(fine ? [[0.0118, 0], [0.0135, 0.0015], [0.0138, 0.027], [0.0145, 0.028], [0.0125, 0.0275], [0.012, 0.02], [0.0001, 0.02]] : [[0.0135, 0], [0.0138, 0.028], [0.0001, 0.021]], { seg: fine ? 18 : 9, kind: 'lacquer', color, rough: 0.16, snow: 0, crease: 0.7 }); // prettier-ignore
  if (fine)
    k.tube(
      [
        [0.0132, 0.023, 0],
        [0.022, 0.021, 0],
        [0.0215, 0.009, 0],
        [0.013, 0.006, 0],
      ],
      0.0019,
      { seg: 6, steps: 9, kind: 'lacquer', color, rough: 0.16, snow: 0 },
    );
}
/** Curled up like a bun, nose at the tail. Two parts, because it can lift its head: the head has its neck at the origin and lies along +z. */
const FUR = { kind: 'fur', color: mixColor('coyote', 'cedarwood', 0.4), snow: 0 };
export const NECK = [0.036, 0.0335, 0.014];
export function dog(k) {
  const fine = k.d === 2,
    s = fine ? 2 : 1,
    dark = { ...FUR, color: mixColor('coyote', 'walnut', 0.55) };
  k.ball(0.05, { at: [0, 0.027, 0], rot: [0, 0, PI / 2], scale: [0.62, 1.18, 0.92], sub: s + 1, ...FUR }); //      the fur runs along the back
  k.ball(0.033, { at: [0.012, 0.0345, -0.013], rot: [0, 0, PI / 2], scale: [0.72, 1.15, 0.95], sub: s, ...dark });
  k.ball(0.026, { at: [-0.031, 0.029, -0.006], scale: [1, 0.95, 1.05], sub: s, ...FUR });
  k.tube(
    [
      [0.024, 0.012, 0.038],
      [0.01, 0.0095, 0.05],
      [-0.012, 0.009, 0.053],
    ],
    0.0078,
    { seg: fine ? 8 : 6, steps: fine ? 8 : 4, ...FUR, color: 'coyotePale' },
  ); //      a paw
  k.tube([[-0.05, 0.02, 0.006], [-0.05, 0.016, 0.034], [-0.026, 0.0145, 0.056], [0.0, 0.0125, 0.062]], (t) => 0.013 - 0.007 * t * t, { seg: fine ? 9 : 7, steps: fine ? 12 : 6, ...FUR, color: mixColor('coyote', 'coyotePale', 0.4) }); // prettier-ignore
}
export function dogHead(k) {
  const fine = k.d === 2,
    s = fine ? 2 : 1,
    dark = { ...FUR, color: mixColor('coyote', 'walnut', 0.55) };
  k.ball(0.0225, { at: [0, 0.002, 0.004], scale: [0.95, 0.95, 1.1], sub: s, ...FUR });
  k.ball(0.0205, { at: [0, 0.002, 0.022], scale: [1.02, 0.86, 1], sub: s, ...FUR });
  k.ball(0.0128, { at: [0, -0.0045, 0.0405], scale: [0.85, 0.74, 1.35], sub: s, ...FUR, color: 'coyotePale' });
  bead(k, [0, -0.0005, 0.0575], 0.0042, { kind: 'lacquer', color: 'ink' });
  for (const x of [-1, 1]) {
    k.ball(0.0092, { at: [x * 0.0155, 0.0135, 0.014], rot: [0.5, 0, x * -0.75], scale: [0.95, 1.7, 0.42], sub: fine ? 2 : 1, ...dark }); // prettier-ignore
    if (fine) k.ball(0.0021, { at: [x * 0.0098, 0.0075, 0.0385], sub: 1, kind: 'lacquer', color: 'ink', rough: 0.1, snow: 0 });
  }
}

/** A folding chair of canvas, for whoever had the foresight. It faces +z, its foot is the origin. */
export function chair(k, color) {
  const { seat } = CHAIR,
    fine = k.d === 2,
    steel = { kind: 'metal', color: 'silver', rough: 0.3, snow: 0.2, sides: [3, 3, 6] },
    cloth = { kind: 'cloth', color, two: true, exact: true, snow: 0.3 },
    w = 0.066;
  if (!k.d) return void block(k, 0.13, 0.11, 0.1, { base: true, kind: 'cloth', color });
  for (const s of [-1, 1]) {
    bar(k, [s * w, 0, 0.05], [s * w, seat, -0.045], 0.0034, steel);
    bar(k, [s * w, 0, -0.05], [s * w, seat + 0.006, 0.048], 0.0034, steel);
    bar(k, [s * w, seat - 0.004, -0.045], [s * w * 1.04, seat + 0.135, -0.07], 0.0034, steel);
    bar(k, [s * w, seat + 0.004, 0.046], [s * w * 1.04, seat + 0.055, 0.046], 0.0034, steel);
    block(k, 0.02, 0.0065, 0.108, { at: [s * w * 1.04, seat + 0.058, -0.008], kind: 'wood', color: 'board', snow: 0.4, bevel: 0.002 });
  }
  k.sheet(
    (u, v) => [(u - 0.5) * w * 2, seat - 0.012 * sin(u * PI) * sin(v * PI), lerp(0.047, -0.045, v)],
    fine ? 8 : 3,
    fine ? 6 : 1,
    cloth,
  );
  k.sheet(
    (u, v) => [(u - 0.5) * w * 2.06, seat + 0.03 + v * 0.105, -0.051 - v * 0.018 - 0.01 * sin(u * PI)],
    fine ? 8 : 3,
    fine ? 5 : 1,
    cloth,
  );
}
/** A log to sit on, along x, with an axe mark or two. */
export function log(k, long) {
  const r = 0.046,
    fine = k.d === 2;
  k.cyl(r, r * 1.04, long, {
    at: [0, r - 0.006, 0],
    rot: [0, 0, PI / 2],
    seg: fine ? 18 : 10,
    kind: 'bark',
    color: 'bark',
    snow: 0.25,
    open: true,
  });
  for (const s of [-1, 1]) {
    k.cyl(r * 0.99, r * 0.99, 0.003, {
      at: [(s * long) / 2, r - 0.006, 0],
      rot: [0, 0, PI / 2],
      seg: fine ? 18 : 10,
      kind: 'wood',
      color: 'board',
      snow: 0,
    });
    if (fine) for (const q of [0.35, 0.6, 0.82]) hoop(k, r * q, 0.0009, { at: [(s * (long + 0.0035)) / 2, r - 0.006, 0], rot: [0, PI / 2, 0], around: [6, 8, 18], sides: [3, 3, 3], kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
  }
  if (k.d)
    k.cyl(0.012, 0.014, 0.03, { at: [long * 0.31, r + 0.02, -0.032], rot: [-0.8, 0, 0], seg: 7, kind: 'bark', color: 'bark', snow: 0.4 });
}

// ---- what else belongs to an evening like this ------------------------------------------------------------------------------------------------------
/** Everything that stays where it is, in map axes. */
export function site(k, ground, ink = {}) {
  const { d } = k,
    fine = d === 2,
    at = (u, v, turn, fn) => k.at([u, ground(u, v), v], [0, turn, 0], fn),
    local = (u, v, turn) => (x, z) => ground(u + x * cos(turn) + z * sin(turn), v - x * sin(turn) + z * cos(turn)) - ground(u, v);
  for (const t of TIPIS) at(...t.at, t.turn, () => tipi(k, t, local(...t.at, t.turn), k.d && ink.seams));
  at(...FIRE, 0, () => fireplace(k, local(...FIRE, 0)));
  LOGS.forEach(({ at: [u, v], turn, long }) => at(u, v, turn, () => log(k, long)));
  at(...CHAIR.at, CHAIR.h, () => chair(k, 'pineLight'));
  if (!d) return;
  // wood for the night, under a little snow
  const [wu, wv] = [-0.215, -0.62];
  at(wu, wv, 0.35, () => {
    const rows = fine ? [5, 4, 3] : [3, 2];
    rows.forEach((n, j) => {
      for (let i = 0; i < n; i++) {
        const r = (fine ? 0.0195 : 0.03) * (0.88 + 0.25 * noise3(i * 5.1, j * 3.3)),
          s = fine ? 0.0385 : 0.062;
        k.cyl(r, r, 0.15, { at: [(i - (n - 1) / 2) * s, r * 0.9 + j * s * 0.86, 0.01 * sin(i * 7 + j)], rot: [PI / 2, 0, 0], seg: fine ? 10 : 7, kind: 'bark', color: i % 2 ? 'bark' : 'cedarwood', snow: 0.4 }); // prettier-ignore
        if (fine) k.cyl(r * 0.9, r * 0.9, 0.153, { at: [(i - (n - 1) / 2) * s, r * 0.9 + j * s * 0.86, 0.01 * sin(i * 7 + j)], rot: [PI / 2, 0, 0], seg: 10, kind: 'wood', color: 'board', snow: 0 }); // prettier-ignore
      }
    });
    cap(k, [0, 0.112, 0], 0.07, 0.07, 0.022, { seed: 2 });
  });
  // a toboggan leans on the second tipi: a day on the hill is over
  at(0.62, 0.17, 2.0, () => {
    k.at([0, 0.012, 0], [-0.3, 0, 0], () => {
      for (let i = 0; i < 4; i++)
        k.sheet(
          (u, v) => {
            const w = clamp((v - 0.78) / 0.22),
              a = w * 3.6;
            return [
              (i - 1.5 + (u - 0.5) * 0.93) * 0.026,
              v < 0.78 ? (v / 0.78) * 0.36 : 0.36 + sin(a) * 0.034,
              v < 0.78 ? 0 : 0.034 - cos(a) * 0.034,
            ];
          },
          1,
          fine ? 18 : 6,
          { exact: true, two: true, kind: 'wood', color: i % 2 ? 'board' : mixColor('board', 'straw', 0.5), snow: 0.2, grain: 'v' },
        );
      for (const y of [0.05, 0.18, 0.31])
        block(k, 0.106, 0.012, 0.008, { at: [0, y, 0.004], kind: 'wood', color: 'cedarwood', snow: 0.4, bevel: 0.002 });
      if (fine) for (const s of [-1, 1]) k.tube([[s * 0.046, 0.36, 0.01], [s * 0.05, 0.25, 0.016], [s * 0.048, 0.06, 0.012]], 0.0024, { seg: 5, steps: 10, kind: 'cloth', color: 'signal', snow: 0 }); // prettier-ignore
    });
  });
  // and hockey sticks in the snow by the third
  const [su, sv] = [0.565, 0.86];
  at(su, sv, 0.4, () => {
    for (const [x, z, a, b, c] of [
      [0, 0, 0.13, 0.05, 'ink'],
      [0.028, 0.012, -0.1, -0.09, 'signal'],
      [-0.035, 0.01, 0.05, 0.2, 'riverBlue'],
    ])
      // prettier-ignore
      k.at([x, -0.015, z], [b, 0, a], () => {
        block(k, 0.0085, 0.3, 0.0062, { at: [0, 0.15, 0], kind: 'wood', color: 'board', snow: 0, bevel: 0.0015 });
        if (d) block(k, 0.0092, 0.05, 0.007, { at: [0, 0.05, 0], kind: 'cloth', color: c, snow: 0, bevel: 0 });
        block(k, 0.058, 0.0165, 0.0048, { at: [0.024, 0.307, 0], rot: [0, 0, 0.12], kind: 'cloth', color: 'ink', snow: 0.2, bevel: 0.001 });
      });
    heap(k, 0, 0, 0.07, 0.05, 0.04, () => 0, { seed: 3 });
  });
  // lanterns hang by the doors
  for (const {
    at: [u, v],
    turn,
    r,
  } of TIPIS.slice(0, 2)) {
    const a = turn - 0.62,
      q = r * 1.2;
    at(u + sin(a) * q, v + cos(a) * q, a, () => {
      post(k, 0, 0, -0.02, 0.2, 0.0062, { round: true, color: 'board' });
      bar(k, [0, 0.19, 0], [0, 0.19, 0.036], 0.0026, { snow: 0 });
      lantern(k, [0, 0.122, 0.034], 0.06);
    });
  }
}
