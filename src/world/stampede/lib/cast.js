import { Matrix4, Euler, Quaternion, Vector3 } from 'three';
import { figure } from '../../people/people.js';
import { BONES, MOVES, joints, rest } from '../../people/moves.js';
import { lookOf } from '../../people/looks.js';
import { onBone } from './puppets.js';
import { peg } from './bystanders.js';

// People inside a Puppets mesh, for those who have to do with other small things that move: a cook with his pancakes, somebody who holds a plate.
// They cost no draw call of their own, and one can ask where a hat or a hand is just now.
//
//   const cast = new Cast(p, FIRST, [{ seed, as, scale, fine, carry, ...look }, ...])     p: a function that answers with the Puppets, FIRST: number of the first bone
//   cast.build(k)                                                    in the build of that Puppets
//   cast.put(i, { x, y, z, h, move, t, o, lean, R, L })              where number i stands, in the world. move as in people/moves.js. R, L: where a hand has to be, in
//                                                                    the person's own frame (0.42 tall, facing +z); the elbow finds its own place
//   cast.point(i, 'head', [0, .45, 0], out)                          a point of the figure at rest, as it is in the world just now
//   Cast.count(n)                                                    how many bones n people need
//
// fine: this one is worth 4900 triangles at the nose, the others have 1100. From the desk everybody is a peg.
const NAMES = Object.keys(BONES),
  N = NAMES.length,
  _e = new Euler(0, 0, 0, 'YXZ'),
  _m = new Matrix4(),
  _r = new Matrix4(),
  _b = new Matrix4(),
  _q = new Quaternion(),
  _p = new Quaternion(),
  _s = new Vector3(),
  _u = new Vector3(),
  _w = new Vector3(),
  _t = new Vector3(),
  _d = new Vector3(),
  _a = new Vector3(),
  _one = new Vector3(1, 1, 1),
  J = joints(),
  { sqrt, min, max } = Math;
const v3 = (p) => new Vector3(...p);
/** An arm at rest: shoulder, elbow, hand. */
const ARM = Object.fromEntries(
  ['L', 'R'].map((s) => {
    const x = s === 'L' ? 1 : -1,
      a = v3(BONES[`arm${s}`][1]),
      b = v3(BONES[`fore${s}`][1]),
      c = v3([x * 0.068, 0.18, 0]);
    return [
      s,
      { a, b, c, upper: a.distanceTo(b), fore: b.distanceTo(c), u: b.clone().sub(a).normalize(), f: c.clone().sub(b).normalize(), out: x },
    ];
  }),
);

export class Cast {
  static count = (n) => n * N;
  constructor(p, first, people) {
    this.p = p;
    this.first = first;
    this.people = people.map(({ seed = 1, as = 'winter', scale = 1, fine = false, carry, ...own }) => {
      const look = lookOf(seed, as, own);
      return { seed, as, own, fine, carry, look, size: scale * look.size };
    });
    this.f = people.map(() => Object.fromEntries(NAMES.map((n) => [n, new Matrix4()]))); // in the frame of the person
    this.base = people.map(() => new Matrix4());
  }
  build(k) {
    const { d } = k;
    this.people.forEach((c, i) => {
      const from = this.first + i * N;
      if (!d) return void onBone(k, from + NAMES.indexOf('chest'), () => peg(k, { seed: c.seed, as: c.as, ...c.own, size: 1 }));
      k.d = c.fine ? d : d - 1;
      try {
        figure(k, c.look, Object.fromEntries(NAMES.map((n, j) => [n, from + j])), c.carry);
      } finally {
        k.d = d;
      }
    });
  }
  put(i, { x, y, z, h = 0, lean = 0, move = 'stand', t = 0, o, R = null, L = null }) {
    const c = this.people[i],
      f = this.f[i],
      base = this.base[i];
    (typeof move === 'function' ? move : (MOVES[move] ?? MOVES.stand))(rest(J), t, { seed: (c.seed * 0.618) % 1, ...o });
    _q.setFromEuler(_e.set(lean, h, 0, 'YXZ'));
    base.compose(_s.set(x, y, z), _q, _u.setScalar(c.size));
    for (const n of NAMES) {
      const [up, at] = BONES[n],
        j = J[n],
        m = f[n];
      _q.setFromEuler(_e.set(j.rx, j.ry, j.rz, 'YXZ'));
      m.compose(_s.set(at[0] + j.x, at[1] + j.y, at[2] + j.z), _q, _one).multiply(_m.makeTranslation(-at[0], -at[1], -at[2]));
      if (up) m.premultiply(f[up]);
    }
    if (R) this.#reach(f, 'R', R);
    if (L) this.#reach(f, 'L', L);
    const p = this.p();
    for (let j = 0; j < N; j++) p.move(this.first + i * N + j, _b.multiplyMatrices(base, f[NAMES[j]]));
  }
  /** Shoulder, elbow, hand: the two bones of an arm are turned so that the hand arrives at `to`. */
  #reach(f, side, to) {
    const { a, b, upper, fore, u, f: g, out } = ARM[side];
    _s.copy(a).applyMatrix4(f.chest);
    _d.set(to[0], to[1], to[2]).sub(_s);
    const long = min(max(_d.length(), 0.02), (upper + fore) * 0.998);
    _d.normalize();
    // the elbow hangs down and a little outward
    _a.set(out * 0.55, -1, -0.25)
      .addScaledVector(_d, -_d.dot(_a))
      .normalize();
    const along = (upper * upper + long * long - fore * fore) / (2 * long),
      off = sqrt(max(0, upper * upper - along * along));
    _w.copy(_s).addScaledVector(_d, along).addScaledVector(_a, off);
    _t.copy(_s).addScaledVector(_d, long);
    _u.subVectors(_w, _s).normalize();
    f[`arm${side}`].compose(_s, _q.setFromUnitVectors(u, _u), _one).multiply(_r.makeTranslation(-a.x, -a.y, -a.z));
    _u.subVectors(_t, _w).normalize();
    f[`fore${side}`].compose(_w, _p.setFromUnitVectors(g, _u), _one).multiply(_r.makeTranslation(-b.x, -b.y, -b.z));
  }
  hide(i) {
    for (let j = 0; j < N; j++) this.p().hide(this.first + i * N + j);
  }
  point(i, bone, at, out) {
    return out.set(at[0], at[1], at[2]).applyMatrix4(this.f[i][bone]).applyMatrix4(this.base[i]);
  }
  /** The frame of a bone in the world, for something that is worn on it. */
  frame(i, bone, out) {
    return out.multiplyMatrices(this.base[i], this.f[i][bone]);
  }
}
