// The many who keep still and belong to the model of a set, and faces for those who do not (h.folk, uses/lib/cast.js).
//
//   guest(k, { at: [x, z], h, rank, ...look })          somebody on the floor of the Dome, at a point of the building
//   soul(k, { at: [x, y, z], h, rank, ...look })        the same inside a frame opened with spot(), in the scale of the street
//   h.folk(people.map(faced))                           eyes and a mouth from a step away
//   put(cast, i, x, z, h, move, t, o)                   where number i is now
import { lookOf } from '../../../people/looks.js';
import { person } from '../../../people/people.js';
import { S, Y } from './craft.js';

/** Two eyes and a mouth. The figures have them only at the nose of the glass, but down here a face is what one looks for. */
const FACE = { kind: 'skin', color: 'ink', snow: 0 },
  EYES = (k, b) => {
    if (k.d === 2) return; // there they have better ones
    for (const s of [-1, 1]) k.emit({ p: [-0.0034, 0, 0, 0, -0.0046, 0.0006, 0.0034, 0, 0, 0, 0.0046, -0.0008], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], g: [0, 0, 0, 0, 0, 0, 0, 0], i: [0, 1, 2, 0, 2, 3] }, { at: [s * 0.0122, 0.3765, 0.0338], rot: [-0.06, s * 0.34, 0], ...FACE, ...b }); // prettier-ignore
    k.emit({ p: [-0.0085, 0.002, 0, 0, -0.0018, 0.001, 0.0085, 0.002, 0, 0, 0.0004, 0.001], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], g: [0, 0, 0, 0, 0, 0, 0, 0], i: [0, 1, 2, 0, 2, 3] }, { at: [0, 0.3568, 0.0322], rot: [0.12, 0, 0], ...FACE, color: 'oxblood', ...b }); // prettier-ignore
  },
  withFace = (carry = {}) => ({ ...carry, head: carry.head ? (k, b) => (EYES(k, b), carry.head(k, b)) : EYES });
/** For the people of a folk. */
export const faced = (p) => ({ ...p, carry: withFace(p.carry) });

/** cast.put() in every frame without a new object for everybody. o: an object of theirs that is kept. */
const PUT = { x: 0, y: Y, z: 0, h: 0, lean: 0, tip: 0, move: 'stand', t: 0, scale: 1, o: undefined };
export function put(cast, i, x, z, h, move, t, o, y = Y, scale = 1, lean = 0, tip = 0) {
  PUT.x = x;
  PUT.y = y;
  PUT.z = z;
  PUT.h = h;
  PUT.move = move;
  PUT.t = t;
  PUT.o = o;
  PUT.scale = scale;
  PUT.lean = lean;
  PUT.tip = tip;
  cast.put(i, PUT);
}
/** What everybody has to themselves, for put(): a seed, and room for what their move wants to know. */
export const owned = (people) => people.map((_, i) => ({ seed: (i * 0.618) % 1, h: 0.105, k: 0 }));

/** rank: how much of a person they are. 2: with everything. 1: one of the many. 0.5: the same, but from a step away only a chessman; that is enough for whoever sits at a
 *  table or stands behind others. 0: plainer still, for those one never comes close to. 0.25: as plain, but never a chessman, for whoever stands in the open. All but the
 *  first are a step plainer than the set round them: people are many. */
export function soul(k, { at = [0, 0, 0], rank = 1, scale = 1, carry = {}, ...o }) {
  if (k.d === 0 || (k.d === 1 && (rank === 0 || rank === 0.5))) return peg(k, { at, scale, ...o });
  const d = k.d;
  k.d = d < 2 ? 0 : rank === 2 ? 2 : rank >= 0.5 ? 1 : 0;
  try {
    person(k, { ...o, at, scale, carry: withFace(carry) });
  } finally {
    k.d = d;
  }
}
export function guest(k, { at, ...o }) {
  const [x, y, z] = at.length > 2 ? at : [at[0], 0, at[1]];
  k.at([x, Y + y, z], null, () => soul(k, o), S);
}
/** From the desk somebody is a stroke of colour with a dot on it, and from the door a chessman: 16 triangles, or 60. */
export function peg(k, { at = [0, 0, 0], h = 0, seed = 1, as, scale = 1, move, o, t, ...own } = {}) {
  void t;
  const look = lookOf(seed, as, own),
    sits = move === 'sit' || o?.h > 0 || o?.sits,
    low = sits ? (o?.h ?? 0.11) - 0.165 : 0,
    n = k.d ? 6 : 3;
  k.at(at, [0, h, 0], () => {
    const w = look.wide;
    if (sits && k.d) k.box(0.07, 0.034, 0.09, { at: [0, 0.19 + low, 0.045], color: look.legColor, kind: 'cloth', bevel: 0, snow: 0 });
    ring(k, [[0.037 * w, sits ? 0.02 : 0], [0.041 * w, 0.17 + low]], n, look.legColor); // prettier-ignore
    ring(k, [[0.052 * w, 0.17 + low], [0.05 * w, 0.29 + low], [0.018, 0.337 + low]], n, look.topColor); // prettier-ignore
    const hat = look.hat && look.hat !== 'hood';
    if (k.d) {
      k.ball(0.036, { at: [0, 0.372 + low, 0.002], sub: 1, kind: 'skin', color: look.skin, snow: 0 });
      if (look.hat === 'cowboy') {
        ring(k, [[0.066, 0.396 + low], [0.034, 0.4 + low], [0.026, 0.436 + low], [0, 0.434 + low]], n, look.hatColor); // prettier-ignore
      } else ring(k, [[0.0385, 0.38 + low], [0.034, 0.41 + low], [0, 0.426 + low]], n, hat ? look.hatColor : look.hat ? look.topColor : look.hair); // prettier-ignore
    } else ring(k, [[0.036, 0.35 + low], [look.hat === 'cowboy' ? 0.06 : 0.036, 0.395 + low], [0, 0.43 + low]], n, hat ? look.hatColor : look.skin); // prettier-ignore
  }, scale * look.size); // prettier-ignore
}
/** A very plain lathe: rows of n corners, soft normals. */
function ring(k, rows, n, color) {
  const raw = { p: [], n: [], g: [], i: [] };
  rows.forEach(([r, y], i) => {
    const [a, b] = [rows[Math.max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]],
      dy = b[1] - a[1],
      dr = b[0] - a[0],
      l = Math.hypot(dy, dr) || 1;
    for (let j = 0; j < n; j++) {
      const q = (j / n) * Math.PI * 2;
      raw.p.push(Math.sin(q) * r, y, Math.cos(q) * r);
      raw.n.push((Math.sin(q) * dy) / l, -dr / l, (Math.cos(q) * dy) / l);
      raw.g.push(0, 0);
    }
  });
  for (let i = 0; i + 1 < rows.length; i++)
    for (let j = 0; j < n; j++) {
      const a = i * n + j,
        b = i * n + ((j + 1) % n);
      raw.i.push(a, b, b + n);
      if (rows[i + 1][0] > 1e-5) raw.i.push(a, b + n, a + n);
    }
  k.emit(raw, { kind: 'cloth', color, snow: 0 });
}
