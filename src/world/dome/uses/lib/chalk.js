// Chalk on a wooden floor, and how it gets there. A drawing is a list of lines, each belongs to somebody, and everybody draws theirs one after another: so the floor
// draws itself, and whoever holds the chalk is always where the line has got to.
//
//   const plan = new Drawing([{ speed: .55, wide: .013, late: 0, lines: [[[x, z], ...], { p: [...], tone: 1 }, ...] }, ...])       one entry for each hand; points of the building
//   plan.build(k)                 all of it, in the frame of the building       plan.long     seconds until the last hand is done, no more than a minute
//   plan.pose(0, seconds, out)    { x, z, h, down, done }: where the first hand is, which way it goes, and whether it draws or walks to the next line
//   h.mesh('chalk', (k) => { plan.build(k); marks(k); }, { material: chalk(ctx, { uDraw, uWipe, uMark }), detail: 2 })
//
// uDraw: { value: seconds }. uWipe: { value: how far from the middle the floor has been wiped }, below 0 not at all. uMark: { value: places() }, small signs that visitors
// leave: Vector4(x, z, when, turn), x and z in the world and measured from the middle. tone: 0 white, 1 pink, 2 yellow, 3 blue.
import { Vector4 } from 'three';
import { DOME } from '../../../../core/layout.js';
import { FLOOR } from '../../shape.js';

const { sin, cos, PI, hypot, atan2, max, min, ceil } = Math,
  TAU = PI * 2,
  Y = FLOOR.y + 0.0034;
export const MARKS = 14;

/** Points along a line, close enough for a hand that is not quite steady. */
function walked(pts, step, wob, seed) {
  const out = [];
  let s = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]],
      l = hypot(b[0] - a[0], b[1] - a[1]),
      n = max(1, ceil(l / step));
    for (let j = i ? 1 : 0; j <= n; j++) {
      const t = j / n,
        q = s + l * t,
        w = wob * (sin(q * 9.1 + seed) + 0.6 * sin(q * 23.7 + seed * 3.1)),
        nx = (b[1] - a[1]) / (l || 1),
        nz = -(b[0] - a[0]) / (l || 1);
      out.push([a[0] + (b[0] - a[0]) * t + nx * w, a[1] + (b[1] - a[1]) * t + nz * w, q]);
    }
    s += l;
  }
  return out;
}

export class Drawing {
  constructor(hands) {
    this.hands = hands.map(({ speed = 0.5, wide = 0.012, wob = 0.0022, stride = 1.5, late = 0, lines }, i) => {
      let t = late,
        last = null;
      const ways = [];
      for (const line of lines) {
        const p = walked(line.p ?? line, 0.022, wob, i * 7 + ways.length * 1.7),
          tone = line.tone ?? 0;
        if (last) {
          const l = hypot(p[0][0] - last[0], p[0][1] - last[1]);
          if (l > 1e-3) {
            ways.push({ t0: t, t1: t + l / (speed * stride), a: last, b: p[0] });
            t += l / (speed * stride);
          }
        }
        const long = p[p.length - 1][2] / speed;
        ways.push({ t0: t, t1: t + long, p, wide: line.wide ?? wide, tone });
        t += long;
        last = p[p.length - 1];
      }
      return { ways, long: t };
    });
    this.long = max(...this.hands.map((q) => q.long));
  }
  pose(i, t, out) {
    const { ways, long } = this.hands[i];
    const w = ways.find((q) => t < q.t1) ?? ways[ways.length - 1],
      u = min(1, max(0, (t - w.t0) / (w.t1 - w.t0 || 1)));
    out.down = !!w.p && t < long && t >= w.t0;
    out.done = t >= long;
    if (w.p) {
      const q = u * (w.p.length - 1),
        j = min(w.p.length - 2, Math.floor(q)),
        a = w.p[j],
        b = w.p[j + 1],
        f = q - j;
      out.x = a[0] + (b[0] - a[0]) * f;
      out.z = a[1] + (b[1] - a[1]) * f;
      out.h = atan2(b[0] - a[0], b[1] - a[1]);
    } else {
      out.x = w.a[0] + (w.b[0] - w.a[0]) * u;
      out.z = w.a[1] + (w.b[1] - w.a[1]) * u;
      out.h = atan2(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    }
    return out;
  }
  build(k) {
    for (const { ways } of this.hands)
      for (const w of ways) if (w.p) ribbon(k, w.p, w.wide, (j) => (w.t0 + ((w.t1 - w.t0) * j) / (w.p.length - 1)) / 64, 0, w.tone);
  }
}
/** when(j): the moment point j is drawn, as aUv.x. The colour goes into aUv.y, with the way across. */
function ribbon(k, p, wide, when, aux, tone = 0) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j < p.length; j++) {
    const a = p[max(0, j - 1)],
      b = p[min(p.length - 1, j + 1)],
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
      nx = ((b[1] - a[1]) / l) * wide * 0.5,
      nz = (-(b[0] - a[0]) / l) * wide * 0.5;
    for (const s of [-1, 1]) {
      raw.p.push(p[j][0] + nx * s, Y, p[j][1] + nz * s);
      raw.n.push(0, 1, 0);
      raw.g.push(when(j), tone * 2 + 0.5 + 0.5 * s);
    }
    if (j) raw.i.push(j * 2 - 2, j * 2 + 1, j * 2 - 1, j * 2 - 2, j * 2, j * 2 + 1);
  }
  // whichever way it runs, one looks at it from above
  const [ax, , az, bx, , bz, cx, , cz] = [raw.i[0], raw.i[1], raw.i[2]].flatMap((q) => raw.p.slice(q * 3, q * 3 + 3));
  if ((bz - az) * (cx - ax) - (bx - ax) * (cz - az) < 0)
    for (let i = 0; i < raw.i.length; i += 3) [raw.i[i + 1], raw.i[i + 2]] = [raw.i[i + 2], raw.i[i + 1]];
  k.emit(raw, { snow: 0, aux });
}

// ---- what one can draw ---------------------------------------------------------------------------------
export const ring = (x, z, r, a0 = 0, a1 = TAU, n = 40) =>
  Array.from({ length: n + 1 }, (_, i) => [x + sin(a0 + ((a1 - a0) * i) / n) * r, z + cos(a0 + ((a1 - a0) * i) / n) * r]);
export const move = (pts, x, z, s = 1, turn = 0) =>
  pts.map(([a, b]) => [x + (a * cos(turn) + b * sin(turn)) * s, z + (-a * sin(turn) + b * cos(turn)) * s]);
export const heart = (n = 30) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * TAU; return [0.94 * sin(a) ** 3, -(0.8 * cos(a) - 0.32 * cos(2 * a) - 0.13 * cos(3 * a) - 0.05 * cos(4 * a))]; }); // prettier-ignore
export const star = () => Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * TAU; return [sin(a) * (i % 2 ? 0.42 : 1), -cos(a) * (i % 2 ? 0.42 : 1)]; }); // prettier-ignore
export const shoe = () => Array.from({ length: 21 }, (_, i) => { const a = -2.45 + (4.9 * i) / 20; return [sin(a) * (0.72 + 0.1 * cos(a)), -cos(a) * 0.86]; }); // prettier-ignore
export const saddle = () => [...Array.from({ length: 13 }, (_, i) => { const x = i / 6 - 1; return [x, -0.35 - 0.5 * x * x + 0.18 * x]; }), [0.82, 0.55], [-0.82, 0.55], [-1, -1.03]]; // prettier-ignore
/** Letters and numbers as a hand makes them, 1 high and about .7 wide, the foot at z 0. */
const LETTERS = {
  Y: [[[0, 1], [0.32, 0.5], [0.66, 1]], [[0.32, 0.5], [0.3, 0]]],
  O: [ring(0.35, 0.5, 1, 0, TAU, 14).map(([x, z]) => [0.35 + (x - 0.35) * 0.34, 0.5 + (z - 0.5) * 0.5])],
  U: [[[0, 1], [0.02, 0.28], [0.18, 0.02], [0.44, 0.02], [0.6, 0.28], [0.62, 1]]],
  R: [[[0, 0], [0.02, 1], [0.42, 1], [0.58, 0.78], [0.42, 0.54], [0.02, 0.52]], [[0.26, 0.52], [0.62, 0]]],
  S: [[[0.58, 0.86], [0.36, 1], [0.12, 0.92], [0.04, 0.74], [0.2, 0.56], [0.44, 0.46], [0.58, 0.26], [0.42, 0.04], [0.18, 0], [0, 0.14]]],
  1: [[[0.12, 0.8], [0.32, 1], [0.32, 0]]],
  2: [[[0.04, 0.8], [0.22, 1], [0.48, 0.96], [0.56, 0.72], [0.04, 0], [0.6, 0.02]]],
  3: [[[0.06, 0.92], [0.34, 1], [0.54, 0.8], [0.26, 0.54], [0.56, 0.36], [0.4, 0.04], [0.04, 0.08]]],
  4: [[[0.44, 0], [0.44, 1], [0.02, 0.32], [0.62, 0.32]]],
  5: [[[0.56, 1], [0.12, 1], [0.08, 0.58], [0.42, 0.62], [0.58, 0.32], [0.4, 0.03], [0.04, 0.08]]],
  6: [[[0.5, 0.98], [0.18, 0.72], [0.05, 0.3], [0.22, 0.02], [0.5, 0.1], [0.54, 0.4], [0.3, 0.52], [0.08, 0.36]]],
  7: [[[0.04, 1], [0.6, 1], [0.24, 0]]],
  8: [[[0.32, 0.52], [0.1, 0.72], [0.18, 0.97], [0.46, 0.97], [0.54, 0.72], [0.32, 0.52], [0.06, 0.26], [0.18, 0.02], [0.48, 0.02], [0.58, 0.26], [0.32, 0.52]]],
}; // prettier-ignore
/** A word, s high, that begins at x, z and is read from +z. Its lines, letter after letter. */
export function word(text, x, z, s, turn = 0, gap = 0.95) {
  const out = [];
  [...text].forEach((ch, i) => {
    for (const l of LETTERS[ch] ?? [])
      out.push(
        move(
          l.map(([a, b]) => [a + i * gap, -b]),
          x,
          z,
          s,
          turn,
        ),
      );
  });
  return out;
}

// ---- what visitors leave ----------------------------------------------------------------------------------
const SIGNS = [heart, star, shoe, saddle];
/** MARKS small signs, each waiting for its place. */
export function marks(k, size = 0.085) {
  for (let i = 0; i < MARKS; i++) {
    const p = walked(SIGNS[i % SIGNS.length]().map(([x, z]) => [x * size, z * size]), 0.014, 0.0012, i); // prettier-ignore
    ribbon(k, p, 0.0125, (j) => j / (p.length - 1), (i + 1) / 32, [1, 2, 0, 3][i % 4]);
  }
}
export const places = () => Array.from({ length: MARKS }, () => new Vector4(0, 0, -1, 0));

export function chalk(ctx, { uDraw, uWipe, uMark }) {
  const middle = `vec2(${DOME.x.toFixed(3)}, ${DOME.z.toFixed(3)})`;
  return ctx.mat.make({
    name: 'chalk',
    depth: false,
    uniforms: { uDraw, uWipe, uMark },
    vertexPars: `in vec2 aUv; in vec4 aMove; out vec3 vLine; uniform float uDraw; uniform vec4 uMark[${MARKS}];`,
    vertexWorld: /* glsl */ `
      int mark = int(aMove.w*32. + .5) - 1; float tone = floor(aUv.y*.5 + .001); vLine = vec3(aUv.x*64. - uDraw, aUv.y - tone*2., tone);
      if (mark >= 0) { vec4 m = uMark[mark]; vec2 c = ${middle}, d = wp.xz - c; float a = m.w; wp.xz = c + m.xy + vec2(d.x*cos(a) + d.y*sin(a), -d.x*sin(a) + d.y*cos(a));
        vLine.x = aUv.x - (uTime - m.z)/.8; if (m.z < 0.) wp.y = -99.; }`,
    fragPars: 'in vec3 vLine; uniform float uWipe;',
    surface: /* glsl */ `
      if (vLine.x > 0. || length(p.xz - ${middle}) < uWipe) discard;
      float e = abs(vLine.y - .5)*2., far = smoothstep(.0012, .0045, gPx), grain = .55*vnoise(vec3(p.xz*310., 1.)) + .45*vnoise(vec3(p.xz*vec2(90., 620.), 7.));
      if (grain < mix(.24 + .55*smoothstep(.45, 1.05, e), .0, far)) discard;
      vec3 tone = vLine.z < .5 ? vec3(.60,.61,.60) : vLine.z < 1.5 ? vec3(.66,.15,.19) : vLine.z < 2.5 ? vec3(.70,.49,.09) : vec3(.17,.42,.64);
      s.albedo = tone*(.86 + .2*grain); s.rough = .96; s.snowable = 0.;`,
  });
}
