import { BufferGeometry, BufferAttribute, Matrix3, Matrix4, Vector3 } from 'three';
import { Kit, compose } from '../../../core/kit.js';
import { P } from '../../../core/palette.js';
import { clamp } from '../../../core/random.js';

// Kit's primitives with a vertex format for the room: float normals (polished brass shows every rounding error of a byte),
// a substance, two lengths `g` along the surface and two spare coordinates `t` for engraving and print. stuff.js says what they mean.
//   k.lathe(profile, { kind: OF.metal, color: BRASS, rough: .3, phase: 0, ao: (x, y, z) => .., t: (x, y, z) => [u, v] })
// phase: which part of a moving mesh, or which place on the desk. Without one it is a random number.
const bytes = (c) => {
  const h = c?.isColor ? c.getHex() : typeof c === 'string' ? P[c] : c;
  return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
};
const _m = new Matrix4(),
  _f = new Matrix4(),
  _n = new Matrix3(),
  _v = new Vector3();

export class RoomKit extends Kit {
  constructor(o) {
    super(o);
    this.v = { p: [], n: [], c: [], g: [], k: [], t: [], i: [] };
  }
  emit(raw, o = {}) {
    const full = _f.multiplyMatrices(this.top, compose(o.at, o.rot, o.scale, _m));
    _n.getNormalMatrix(full);
    const flip = full.determinant() < 0,
      v = this.v,
      base = v.p.length / 3,
      n = raw.p.length / 3,
      rgb = bytes(o.color ?? 0xffffff),
      kind = o.kind ?? 0,
      seed = o.phase ?? this.rng();
    for (let i = 0; i < n; i++) {
      const x = raw.p[i * 3],
        y = raw.p[i * 3 + 1],
        z = raw.p[i * 3 + 2];
      _v.set(x, y, z).applyMatrix4(full);
      v.p.push(_v.x, _v.y, _v.z);
      _v.set(raw.n[i * 3], raw.n[i * 3 + 1], raw.n[i * 3 + 2])
        .applyMatrix3(_n)
        .normalize();
      v.n.push(_v.x, _v.y, _v.z);
      const c = o.tint ? bytes(o.tint(x, y, z)) : rgb;
      v.c.push(c[0], c[1], c[2], Math.round(clamp(o.ao ? o.ao(x, y, z) : 1) * 255));
      const g = o.g ? o.g(x, y, z, i) : null;
      v.g.push(g ? g[0] : raw.g[i * 2], g ? g[1] : raw.g[i * 2 + 1]);
      v.k.push(kind, o.rough ?? 0.4, seed);
      const t = o.t ? o.t(x, y, z, i) : null;
      v.t.push(t ? t[0] : -9, t ? t[1] : -9);
    }
    for (let i = 0; i < raw.i.length; i += 3) v.i.push(raw.i[i] + base, raw.i[i + (flip ? 2 : 1)] + base, raw.i[i + (flip ? 1 : 2)] + base);
    this.count += n;
    return this;
  }
  get triangles() {
    return this.v.i.length / 3;
  }
  build() {
    const g = new BufferGeometry(),
      v = this.v;
    g.setAttribute('position', new BufferAttribute(new Float32Array(v.p), 3));
    g.setAttribute('normal', new BufferAttribute(new Float32Array(v.n), 3));
    g.setAttribute('aCol', new BufferAttribute(new Uint8Array(v.c), 4, true));
    g.setAttribute('aG', new BufferAttribute(new Float32Array(v.g), 2));
    g.setAttribute('aK', new BufferAttribute(new Float32Array(v.k), 3));
    g.setAttribute('aT', new BufferAttribute(new Float32Array(v.t), 2));
    g.setIndex(v.i);
    g.computeBoundingSphere();
    g.name = this.name;
    return g;
  }
}
