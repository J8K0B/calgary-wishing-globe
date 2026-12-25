import { makeRng } from '../../core/random.js';
import { toWorld } from '../../world/dome/shape.js';
import { spell } from './letters.js';

// Where somebody put their boots to write a name into the snow on the roof of the Dome. Pure: a name in, numbers out.
//
//   steps('Riley')  -> { strokes: [[[u, v, o] ...] ...], prints: [[u, v, a, side, o, deep] ...], thick, long, box: [u0, v0, u1, v1] }
//                      or null if there is a letter in it that the hand does not know (sheet.js reads those off a font)
//
// u runs to the right, v toward whoever reads it from the desk, both in units of the world, counted from the middle of the name. a: where a boot points,
// 0 toward the reader, growing toward u. o: when it was set down, 0 the first step .. 1 the last. They come up through the hatch in the roof, write, walk
// round behind the name so as not to spoil it, and go down through the hatch again.
const { sin, cos, hypot, min, max, atan2 } = Math;

/** The middle of the name on the map, and the side it is read from: the middle of the saddle, where the snow lies deepest, a little toward the doors. */
export const NAME = { x: 0.06, z: 0.86, a: -0.12 };
const ca = cos(NAME.a),
  sa = sin(NAME.a);
export const toMap = (u, v) => [NAME.x + u * ca + v * sa, NAME.z - u * sa + v * ca];
export const fromMap = (x, z) => [(x - NAME.x) * ca - (z - NAME.z) * sa, (x - NAME.x) * sa + (z - NAME.z) * ca];
/** The hatch, as world/dome/roof.js draws it. */
const hatch = toWorld([-2.594, 0, -1.21]);
export const HATCH = fromMap(hatch[0], hatch[2]);

/** The sheet of snow that all of it lies on: from u, v to u, v. */
export const PATCH = [-3.4, -2.5, 2.9, 1.9];
/** How much room a name has. From the desk one looks along the roof, not down on it: so the letters are as long as those on a road. */
export const ROOM = { wide: 4.5, high: 2.7, letter: 0.103, tall: 2.6 };
const PACE = 0.046, //  between two boots that tread a line
  STRIDE = 0.115, //    and between two that walk
  HOP = 0.35; //        a step over the snow from one stroke to the next takes this much of the time

/** Scales and moves a word { strokes, width } into the room. */
export function fit(strokes, { wide, high, letter, tall } = ROOM) {
  let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
  for (const s of strokes)
    for (let i = 0; i < s.length; i += 2) {
      x0 = min(x0, s[i]);
      x1 = max(x1, s[i]);
      y0 = min(y0, s[i + 1]);
      y1 = max(y1, s[i + 1]);
    }
  const kx = min(letter, wide / max(1, x1 - x0)),
    ky = min(kx * tall, high / max(1, y1 - y0));
  return {
    kx,
    ky,
    box: [((x0 - x1) / 2) * kx, ((y0 - y1) / 2) * ky, ((x1 - x0) / 2) * kx, ((y1 - y0) / 2) * ky],
    lines: strokes.map((s) => {
      const out = [];
      for (let i = 0; i < s.length; i += 2) out.push([(s[i] - (x0 + x1) / 2) * kx, ((y0 + y1) / 2 - s[i + 1]) * ky]);
      return out;
    }),
  };
}

/** Somebody who walks. Everything is set down in the order in which it happens. */
export class Walker {
  constructor(r) {
    this.r = r;
    this.far = 0;
    this.side = 1;
    this.prints = [];
    this.strokes = [];
  }
  #along(points, pace, wide, turn, deep) {
    const { r } = this;
    let due = pace * 0.4;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1],
        [c, d] = points[i],
        l = hypot(c - a, d - b);
      if (l < 1e-6) continue;
      const [x, y] = [(c - a) / l, (d - b) / l];
      for (; due <= l; due += pace * r.range(0.86, 1.14)) {
        const s = (this.side = -this.side);
        this.prints.push([
          a + x * due - y * s * wide + r.range(-1, 1) * wide * 0.16,
          b + y * due + x * s * wide + r.range(-1, 1) * wide * 0.16,
          atan2(x, y) - s * r.range(0.06, 0.2) + r.range(-1, 1) * turn,
          s,
          this.far + due,
          deep * r.range(0.82, 1),
        ]);
      }
      due -= l;
      this.far += l;
    }
  }
  /** One boot before the other. */
  walk(points) {
    this.#along(points, STRIDE, 0.021, 0.05, 0.86);
  }
  /** Small steps, up and down on the spot, until there is a line. */
  tread(points, thick) {
    if (this.strokes.length) {
      const [a, b] = this.strokes.at(-1).at(-1);
      this.far += hypot(points[0][0] - a, points[0][1] - b) * HOP;
    }
    let far = this.far;
    this.strokes.push(points.map(([u, v], i) => [u, v, (far += i ? hypot(u - points[i - 1][0], v - points[i - 1][1]) : 0)]));
    this.#along(points, PACE, thick * 0.27, 0.3, 1);
  }
  /** Counts the time from 0 to 1. */
  done(rest = {}) {
    const all = this.far || 1;
    for (const p of this.prints) p[4] /= all;
    for (const s of this.strokes) for (const p of s) p[2] /= all;
    return { strokes: this.strokes, prints: this.prints, long: all, ...rest };
  }
}
/** A way with its corners cut off. */
const soft = (points) => {
  for (let k = 0; k < 2; k++)
    points = points.flatMap((p, i) => {
      const q = points[i + 1];
      if (!q) return [p];
      const a = [p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25],
        b = [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75];
      return i ? [a, b] : [p, a, b];
    });
  return points;
};
export const wayIn = ([u, v]) => soft([HATCH, [HATCH[0] + 0.5, HATCH[1] + 0.25], [u - 0.25, min(v, -0.7) - 0.3], [u, v]]);
export const wayBack = ([u, v], [, top, right]) => soft([[u, v], [max(u, right) + 0.16, v - 0.1], [right + 0.2, top - 0.1], [right - 0.5, top - 0.36], [-0.6, top - 0.42], [HATCH[0] + 0.45, HATCH[1] + 0.05], HATCH]); // prettier-ignore

export function steps(name) {
  const r = makeRng(`trodden ${name}`),
    word = spell(name, r);
  if (!word) return null;
  const { lines, kx, ky, box } = fit(word.strokes),
    thick = max(0.1, min(0.17, kx * 2.3, ky * 1.5)),
    w = new Walker(r);
  w.walk(wayIn(lines[0][0]));
  for (const l of lines) w.tread(l, thick);
  w.walk(wayBack(lines.at(-1).at(-1), box));
  return w.done({ thick, box });
}
