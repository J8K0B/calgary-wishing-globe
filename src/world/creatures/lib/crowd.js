import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Matrix4, RGBAFormat, Skeleton, SkinnedMesh } from 'three';
import { LAYER } from '../../../core/layers.js';
import { smoothstep } from '../../../core/random.js';

// A hundred walkers in one draw call.
//
// Everybody's shape, in the detail for afar and the one for near by, lies in one set of vertices, and everybody has bones of his own in one bone
// texture; the finest detail exists once or twice per design and is lent to whoever is nearest. What is drawn is only a question of which triangles
// are in the index, and that is written anew when somebody comes nearer, goes, or leaves the picture.
const KINDS = [
  ['position', Float32Array, 3, false],
  ['normal', Int8Array, 4, true],
  ['aColor', Uint8Array, 4, true],
  ['aUv', Float32Array, 2, false],
  ['aInk', Uint16Array, 2, true],
  ['aMat', Uint8Array, 4, true],
  ['aMove', Uint8Array, 4, true],
  ['skinWeight', Uint8Array, 4, true],
];

/** The joints of one design. A gait writes into .b[name], solve() turns that into matrices. */
export class Joints {
  constructor({ bones }) {
    const names = Object.keys(bones);
    this.n = names.length;
    this.list = names.map(() => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, sz: 1 }));
    this.b = Object.fromEntries(names.map((n, i) => [n, this.list[i]]));
    this.up = names.map((n) => names.indexOf(bones[n][0]));
    this.at = names.map((n) => bones[n][1]);
    this.names = names;
    this.m = new Float64Array(this.n * 12);
  }
  rest() {
    for (const j of this.list) {
      j.x = j.y = j.z = j.rx = j.ry = j.rz = 0;
      j.sx = j.sy = j.sz = 1;
    }
    return this.b;
  }
  /** base: twelve numbers, row by row, that put the figure into the world. out: the bone texture's numbers, from bone `first` on. */
  solve(base, out, first) {
    const { m, list, up, at } = this;
    for (let i = 0; i < this.n; i++) {
      const j = list[i],
        [px, py, pz] = at[i],
        p = up[i],
        M = p < 0 ? base : m,
        o = p < 0 ? 0 : p * 12,
        r = i * 12;
      const cx = Math.cos(j.rx),
        sx = Math.sin(j.rx),
        cy = Math.cos(j.ry),
        sy = Math.sin(j.ry),
        cz = Math.cos(j.rz),
        sz = Math.sin(j.rz); // turned about y, then x, then z
      const a = (cy * cz + sy * sx * sz) * j.sx,
        b = (sy * sx * cz - cy * sz) * j.sy,
        c = sy * cx * j.sz,
        d = cx * sz * j.sx,
        e = cx * cz * j.sy,
        f = -sx * j.sz,
        g = (cy * sx * sz - sy * cz) * j.sx,
        h = (sy * sz + cy * sx * cz) * j.sy,
        k = cy * cx * j.sz;
      const x = px + j.x - a * px - b * py - c * pz,
        y = py + j.y - d * px - e * py - f * pz,
        z = pz + j.z - g * px - h * py - k * pz;
      for (let q = 0; q < 3; q++) {
        const u = M[o + q * 4],
          v = M[o + q * 4 + 1],
          w = M[o + q * 4 + 2],
          s = r + q * 4;
        m[s] = u * a + v * d + w * g;
        m[s + 1] = u * b + v * e + w * h;
        m[s + 2] = u * c + v * f + w * k;
        m[s + 3] = u * x + v * y + w * z + M[o + q * 4 + 3];
      }
      const t = (first + i) * 16;
      out[t] = m[r];
      out[t + 1] = m[r + 4];
      out[t + 2] = m[r + 8];
      out[t + 4] = m[r + 1];
      out[t + 5] = m[r + 5];
      out[t + 6] = m[r + 9];
      out[t + 8] = m[r + 2];
      out[t + 9] = m[r + 6];
      out[t + 10] = m[r + 10];
      out[t + 12] = m[r + 3];
      out[t + 13] = m[r + 7];
      out[t + 14] = m[r + 11];
      out[t + 15] = 1;
    }
  }
  /** Where a point of the figure at rest is now, after solve(). */
  point(name, [x, y, z], out) {
    const r = this.names.indexOf(name) * 12,
      { m } = this;
    out[0] = m[r] * x + m[r + 1] * y + m[r + 2] * z + m[r + 3];
    out[1] = m[r + 4] * x + m[r + 5] * y + m[r + 6] * z + m[r + 7];
    out[2] = m[r + 8] * x + m[r + 9] * y + m[r + 10] * z + m[r + 11];
    return out;
  }
}

/** Nothing but matrices: there is no tree of bones to walk. */
class Bones extends Skeleton {
  constructor(n) {
    super([], []);
    const size = Math.max(4, Math.ceil(Math.sqrt(n * 4) / 4) * 4);
    this.count = n;
    this.fresh = true;
    this.boneMatrices = new Float32Array(size * size * 4);
    this.boneTexture = new DataTexture(this.boneMatrices, size, size, RGBAFormat, FloatType);
    this.boneTexture.needsUpdate = true;
  }
  update() {
    if (this.fresh) {
      this.fresh = false;
      this.boneTexture.needsUpdate = true;
    }
  }
}

export class Bodies {
  /** cast: [{ design, has, tone }], shapes: design id -> [geometry afar, near, at the nose]. heroes: how often each design exists in the finest detail. */
  constructor(ctx, cast, shapes, { material = ctx.mat.kit, sphere, name = 'parade', heroes = 2 }) {
    this.ctx = ctx;
    this.cast = cast;
    const designs = [...new Set(cast.map((c) => c.design))];
    let nv = 0,
      nb = 0,
      most = 0,
      least = 0;
    const lay = (g) => {
        const at = nv;
        nv += g.attributes.position.count;
        return at;
      },
      bones = (d) => {
        const at = nb;
        nb += Object.keys(d.bones).length;
        return at;
      };
    // which triangles somebody wears: everything but the things that only others carry
    const worn = (g, has) => {
      const out = [];
      let from = 0;
      for (const p of g.userData.parts || []) {
        if (p.start > from) out.push([from, p.start - from]);
        if (has[p.name]) out.push([p.start, p.count]);
        from = p.start + p.count;
      }
      if (g.index.count > from) out.push([from, g.index.count - from]);
      return out;
    };
    const total = (r) => r.reduce((a, [, n]) => a + n, 0);
    this.who = cast.map(({ design, has = {}, tone = null }) => {
      const g = shapes[design.id],
        w = {
          design,
          has,
          tone,
          first: bones(design),
          n: Object.keys(design.bones).length,
          at: [lay(g[0]), lay(g[1])],
          worn: [worn(g[0], has), worn(g[1], has), g[2] ? worn(g[2], has) : null],
          hero: null,
        };
      most += total(w.worn[1]);
      least += total(w.worn[0]);
      return w;
    });
    this.stars = new Map(
      designs
        .filter((d) => shapes[d.id][2])
        .map((d) => {
          const n = cast.filter((c) => c.design === d).length;
          return [
            d,
            Array.from({ length: Math.min(heroes, n) }, () => {
              most += shapes[d.id][2].index.count;
              return { first: bones(d), at: lay(shapes[d.id][2]), who: null };
            }),
          ];
        }),
    );
    this.shapes = shapes;
    this.level = new Int8Array(cast.length).fill(-1);
    this.want = new Int8Array(cast.length).fill(-1);
    const g = (this.geometry = new BufferGeometry()),
      arrays = KINDS.map(([n, T, s]) => [n, new T(nv * s), s]),
      si = new Uint16Array(nv * 4);
    const paint = arrays.find(([n]) => n === 'aColor')[1];
    // what glows or is pale keeps its colour
    this.dye = (src, at, tone) => {
      const c = src.attributes.aColor.array;
      paint.set(c, at * 4);
      if (tone)
        for (let i = 0; i < c.length; i += 4)
          if (!c[i + 3]) {
            const pale = smoothstep(70, 150, Math.max(c[i], c[i + 1], c[i + 2]));
            for (let j = 0; j < 3; j++) paint[at * 4 + i + j] = Math.min(255, c[i + j] * (tone[j] + (1 - tone[j]) * pale));
          }
    };
    const copy = (src, at, first, tone) => {
      for (const [n, a, s] of arrays) if (a !== paint) a.set(src.attributes[n].array, at * s);
      this.dye(src, at, tone);
      const b = src.attributes.skinIndex.array;
      for (let i = 0; i < b.length; i++) si[at * 4 + i] = b[i] + first;
    };
    this.who.forEach((w) => {
      const s = shapes[w.design.id];
      copy(s[0], w.at[0], w.first, w.tone);
      copy(s[1], w.at[1], w.first, w.tone);
    });
    for (const [d, l] of this.stars) for (const h of l) copy(shapes[d.id][2], h.at, h.first, null);
    KINDS.forEach(([n, , s, norm], i) => g.setAttribute(n, new BufferAttribute(arrays[i][1], s, norm)));
    g.setAttribute('skinIndex', new BufferAttribute(si, 4));
    this.index = new BufferAttribute(new Uint32Array(most), 1);
    g.setIndex(this.index);
    g.setDrawRange(0, 0);
    // afar: always the plain shapes of everybody. They cast the shadows, and they are what the lake sees
    const all = new Uint32Array(least),
      plain = () => {
        const p = new BufferGeometry();
        for (const n of Object.keys(g.attributes)) p.setAttribute(n, g.attributes[n]);
        p.setIndex(this.all);
        return p;
      };
    this.all = new BufferAttribute(all, 1);
    this.starts = [0];
    for (const w of this.who)
      this.starts.push(this.write(all, this.starts[this.starts.length - 1], shapes[w.design.id][0], w.worn[0], w.at[0]));
    this.bones = new Bones(nb);
    this.vertices = nv;
    this.triangles = 0;
    const make = (geo, tag) => {
      const m = new SkinnedMesh(geo, material);
      m.name = `${name}${tag}`;
      m.matrixAutoUpdate = false;
      m.boundingSphere = sphere;
      geo.boundingSphere = sphere;
      m.customDepthMaterial = material.depthMaterial;
      m.bind(this.bones, new Matrix4());
      m.visible = false;
      ctx.scene.add(m);
      return m;
    };
    this.mesh = make(g, '');
    this.mesh.receiveShadow = true;
    this.shade = make(plain(), ':shadow');
    this.shade.castShadow = true;
    this.shade.layers.set(LAYER.SHADOW);
    this.image = make(plain(), ':mirror');
    this.image.layers.set(LAYER.REFLECT);
  }
  write(out, n, g, ranges, at) {
    const src = g.index.array;
    for (const [from, count] of ranges) for (let i = from; i < from + count; i++) out[n++] = src[i] + at;
    return n;
  }
  /** Put this.want into force: -1 not drawn, 0 afar, 1 near, 2 at the nose. Returns whether anything changed. */
  arrange() {
    let changed = false;
    for (let i = 0; i < this.want.length; i++)
      if (this.want[i] !== this.level[i]) {
        changed = true;
        break;
      }
    if (!changed) return false;
    for (const [, l] of this.stars)
      for (const h of l)
        if (h.who && this.want[this.who.indexOf(h.who)] < 2) {
          h.who.hero = null;
          h.who = null;
        }
    let n = 0;
    const out = this.index.array;
    this.who.forEach((w, i) => {
      let d = (this.level[i] = this.want[i]);
      if (d < 0) return;
      if (d === 2 && !w.hero) {
        const h = this.stars.get(w.design)?.find((q) => !q.who);
        if (h) {
          h.who = w;
          w.hero = h;
          const src = this.shapes[w.design.id][2];
          this.dye(src, h.at, w.tone);
          this.geometry.attributes.aColor.addUpdateRange(h.at * 4, src.attributes.aColor.array.length);
          this.geometry.attributes.aColor.needsUpdate = true;
          this.bones.boneMatrices.copyWithin(h.first * 16, w.first * 16, (w.first + w.n) * 16);
        }
      }
      if (d === 2 && !w.hero) d = 1;
      n = this.write(out, n, this.shapes[w.design.id][d], w.worn[d], d === 2 ? w.hero.at : w.at[d]);
    });
    this.index.clearUpdateRanges();
    this.index.addUpdateRange(0, n);
    this.index.needsUpdate = true;
    this.geometry.setDrawRange(0, n);
    this.triangles = n / 3;
    return true;
  }
  /** Where somebody's joints are written, and once more for the fine shape he may be wearing. */
  pose(i, joints, base) {
    const w = this.who[i],
      a = this.bones.boneMatrices;
    joints.solve(base, a, w.first);
    if (w.hero) a.copyWithin(w.hero.first * 16, w.first * 16, (w.first + w.n) * 16);
    this.bones.fresh = true;
  }
  hide(i) {
    const w = this.who[i],
      a = this.bones.boneMatrices;
    a.fill(0, w.first * 16, (w.first + w.n) * 16);
    if (w.hero) a.fill(0, w.hero.first * 16, (w.hero.first + w.n) * 16);
    this.bones.fresh = true;
  }
  /** Only walkers a..b (in the order of the cast) are mirrored in the lake, or cast a shadow. */
  mirror(a, b) {
    this.stretch(this.image, a, b);
  }
  shadow(a, b) {
    this.stretch(this.shade, a, b);
  }
  stretch(m, a, b) {
    m.visible = b >= a && this.mesh.visible;
    if (m.visible) m.geometry.setDrawRange(this.starts[a], this.starts[b + 1] - this.starts[a]);
  }
  show(on) {
    this.mesh.visible = on;
    this.shade.visible = this.image.visible = false;
  }
  dispose() {
    for (const m of [this.mesh, this.shade, this.image]) {
      m.removeFromParent();
      m.geometry.dispose();
    }
    this.bones.dispose();
    for (const l of Object.values(this.shapes)) for (const g of l) g?.dispose();
  }
}
