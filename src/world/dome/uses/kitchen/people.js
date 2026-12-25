// The many who keep still and belong to the model of a set, and faces for those who do not (h.folk, uses/lib/cast.js).
//
//   guest(k, { at: [x, z], h, rank, ...look })          somebody on the floor of the Dome, at a point of the building
//   soul(k, { at: [x, y, z], h, rank, ...look })        the same inside a frame opened with spot(), in the scale of the street
//   h.folk(people.map(faced))                           eyes and a mouth from a step away
//   put(cast, i, x, z, h, move, t, o)                   where number i is now
import { Euler, Matrix4, Vector3 } from 'three';
import { lookOf } from '../../../people/looks.js';
import { BONES, MOVES, joints, rest } from '../../../people/moves.js';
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
 *  table or stands behind others. 0: plainer still, for those one never comes close to. 0.75 and 0.25: like 1 and 0, but a doll from a step away, for whoever stands in
 *  the open. All but the first are a step plainer than the set round them: people are many. dines: they have a table before them and their legs under it.
 *  arms: a chessman with arms, for twelve triangles more. */
export function soul(k, { at = [0, 0, 0], rank = 1, scale = 1, carry = {}, dines = false, arms = dines, ...o }) {
  if (k.d === 0 || (k.d === 1 && (rank === 0 || rank === 0.5))) return peg(k, { at, scale, dines, arms, ...o });
  if (k.d === 1 && rank < 1) return doll(k, { at, scale, carry: withFace(carry), ...o });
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
/** From the desk somebody is a stroke of colour with a dot on it, and from the door a chessman: 16 triangles, or 60 to 80. */
export function peg(k, { at = [0, 0, 0], h = 0, seed = 1, as, scale = 1, move, o, t = 0, dines = false, arms = false, ...own } = {}) {
  const look = lookOf(seed, as, own),
    sits = move === 'sit' || o?.h > 0 || o?.sits,
    low = sits ? (o?.h ?? 0.11) - 0.165 : 0,
    n = !k.d ? 3 : sits ? 5 : 6;
  k.at(at, [0, h, 0], () => {
    const w = look.wide;
    if (arms && k.d) {
      const where = posed(move, t, seed, o);
      for (const [L, s] of SIDES)
        k.tube([new Vector3(s * 0.046, 0.302, 0).applyMatrix4(where[`arm${L}`]), new Vector3(s * 0.068, 0.185, 0.002).applyMatrix4(where[`fore${L}`])], 0.0145, { straight: true, steps: 1, seg: 3, caps: false, kind: 'cloth', color: look.topColor, snow: 0 }); // prettier-ignore
    }
    if (!dines || !k.d) {
      if (sits && k.d) k.emit({ ...LAP, i: [...LAP.i] }, { at: [0, 0.207 + low, 0], color: look.legColor, kind: 'cloth', snow: 0 });
      ring(k, [[0.037 * w, sits ? 0.02 : 0], [0.041 * w, 0.17 + low]], sits ? 3 : n, look.legColor); // prettier-ignore
    }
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
/** Where every bone is in a move. */
const J = joints(),
  SIDES = [['L', 1], ['R', -1]], // prettier-ignore
  _e = new Euler(0, 0, 0, 'YXZ'),
  _m = new Matrix4();
function posed(move, t, seed, o) {
  const where = {};
  (typeof move === 'function' ? move : (MOVES[move] ?? MOVES.stand))(rest(J), t, { seed: (seed * 0.618) % 1, ...o });
  for (const n in BONES) {
    const [up, [x, y, z]] = BONES[n],
      j = J[n],
      m = new Matrix4().makeTranslation(x + j.x, y + j.y, z + j.z);
    m.multiply(_m.makeRotationFromEuler(_e.set(j.rx, j.ry, j.rz, 'YXZ'))).multiply(_m.makeTranslation(-x, -y, -z));
    where[n] = up ? where[up].clone().multiply(m) : m;
  }
  return where;
}
/** Arms, legs, shoes and a hat in the pose of any move: half of what person() costs, and from where detail 1 is seen nobody can tell. */
function doll(k, { at, scale, h = 0, seed = 1, as, move = 'stand', t = 0, o, carry, ...own }) {
  const look = lookOf(seed, as, own),
    { topColor: top, legColor: legs, hatColor, hat } = look,
    w = look.wide * (look.top === 'parka' ? 1.1 : 1),
    hem = 0.176 - (look.top === 'parka' ? 0.022 : look.top === 'coat' ? 0.01 : look.top === 'apron' ? 0.03 : 0),
    where = posed(move, t, seed, o),
    on = (bone, fn) => k.matrix(where[bone], fn);
  k.at(at, [0, h, 0], () => {
    for (const [L, s] of SIDES) {
      const x = s * 0.0255;
      on(`leg${L}`, () => ring(k, [[0.0175, 0.096, x], [0.0235, 0.19, x]], 3, legs)); // prettier-ignore
      on(`shin${L}`, () => {
        ring(k, [[0.0175, 0.012, x], [0.0182, 0.106, x]], 3, legs); // prettier-ignore
        bit(k, [x, 0.014, 0.012], [0.018, 0.0155, 0.031], { kind: 'leather', color: look.footColor });
      });
      on(`arm${L}`, () => ring(k, [[0.0165, 0.246, s * 0.061], [0.0195, 0.314, s * 0.043]], 3, top)); // prettier-ignore
      on(`fore${L}`, () => {
        ring(k, [[0.0145, 0.193, s * 0.067, 0.001], [0.0168, 0.256, s * 0.0603]], 3, top); // prettier-ignore
        bit(k, [s * 0.068, 0.183, 0.002], [0.0125, 0.0172, 0.0155], { kind: 'skin', color: look.hands });
      });
    }
    on('chest', () =>
      k.at([0, 0, 0], null, () => {
        ring(k, [[0.0475, hem], [0.0455, 0.278], [0.036, 0.319], [0.013, 0.342]], 6, top); // prettier-ignore
        if (look.scarf) ring(k, [[0.0325, 0.326], [0.02, 0.349]], 6, look.scarf, 'wool'); // prettier-ignore
      }, [1.14 * w, 1, 0.86]), // prettier-ignore
    );
    on('head', () => {
      const cloth = (color) => ({ kind: 'cloth', color });
      k.ball(0.036, { at: [0, 0.372, 0.002], scale: [0.92, 1.08, 0.97], sub: 1, kind: 'skin', color: look.skin, snow: 0 });
      if (hat === 'hood') {
        bit(k, [0, 0.376, -0.016], [0.049, 0.055, 0.044], cloth(top));
        bit(k, [0, 0.373, 0.01], [0.042, 0.047, 0.014], { kind: 'wool', color: look.trim });
      } else if (hat === 'cowboy') ring(k, [[0.068, 0.4], [0.034, 0.3965], [0.0265, 0.431], [0, 0.4295]], 7, hatColor); // prettier-ignore
      else if (hat === 'chef') ring(k, [[0.0345, 0.39], [0.041, 0.432], [0.026, 0.45], [0, 0.453]], 6, hatColor); // prettier-ignore
      else {
        ring(k, [[0.039, 0.382], [0.032, 0.4125], [0, 0.4265]], 6, hat ? hatColor : look.hair, 'cloth', hat ? 0 : -0.004); // prettier-ignore
        if (hat === 'toque') bit(k, [0, 0.4335, -0.002], [0.0125, 0.0125, 0.0125], { kind: 'wool', color: look.trim });
        if (hat === 'cap') bit(k, [0, 0.39, 0.036], [0.024, 0.0045, 0.022], cloth(hatColor));
      }
      if (hat !== 'hood' && look.locks === 'long') bit(k, [0, 0.356, -0.017], [0.036, 0.052, 0.025], cloth(look.hair));
    });
    k.d = 0; // what they carry is as plain as they are
    for (const [bone, fn] of Object.entries(carry)) on(bone, () => fn(k, {}));
    k.d = 1;
  }, scale * look.size); // prettier-ignore
}
/** Eight triangles that pass for something round. */
const EIGHT = { p: [1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1], g: new Array(12).fill(0), i: [0, 2, 4, 2, 1, 4, 1, 3, 4, 3, 0, 4, 2, 0, 5, 1, 2, 5, 3, 1, 5, 0, 3, 5] }; // prettier-ignore
const bit = (k, at, scale, o) =>
  k.emit({ ...EIGHT, p: [...EIGHT.p], n: [...EIGHT.p], g: [...EIGHT.g], i: [...EIGHT.i] }, { at, scale, snow: 0, ...o });

/** A lap: what one sees of it, the top, the front and the sides. */
const LAP = (() => {
  const raw = { p: [], n: [], g: [], i: [] };
  for (const [n, q] of [
    [
      [0, 1, 0],
      [
        [-1, 0, 1],
        [1, 0, 1],
        [1, 0, 0],
        [-1, 0, 0],
      ],
    ],
    [
      [0, 0, 1],
      [
        [-1, -1, 1],
        [1, -1, 1],
        [1, 0, 1],
        [-1, 0, 1],
      ],
    ],
    [
      [1, 0, 0],
      [
        [1, -1, 1],
        [1, -1, 0],
        [1, 0, 0],
        [1, 0, 1],
      ],
    ],
    [
      [-1, 0, 0],
      [
        [-1, -1, 0],
        [-1, -1, 1],
        [-1, 0, 1],
        [-1, 0, 0],
      ],
    ],
  ]) {
    // prettier-ignore
    const e = raw.p.length / 3;
    for (const [x, y, z] of q) (raw.p.push(x * 0.035, y * 0.034, z * 0.09), raw.n.push(...n), raw.g.push(0, 0));
    raw.i.push(e, e + 1, e + 2, e, e + 2, e + 3);
  }
  return raw;
})();

/** A very plain lathe: rows of [radius, height, x, z] with n corners each, soft normals. */
function ring(k, rows, n, color, kind = 'cloth', z0 = 0) {
  const raw = { p: [], n: [], g: [], i: [] };
  rows.forEach(([r, y, x = 0, z = z0], i) => {
    const [a, b] = [rows[Math.max(0, i - 1)], rows[Math.min(rows.length - 1, i + 1)]],
      dy = b[1] - a[1],
      dr = b[0] - a[0],
      l = Math.hypot(dy, dr) || 1;
    for (let j = 0; j < n; j++) {
      const q = (j / n) * Math.PI * 2;
      raw.p.push(x + Math.sin(q) * r, y, z + Math.cos(q) * r);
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
  k.emit(raw, { kind, color, snow: 0 });
}
