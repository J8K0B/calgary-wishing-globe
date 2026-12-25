import {
  BufferGeometry,
  BufferAttribute,
  Matrix4,
  Matrix3,
  Vector3,
  Euler,
  Quaternion,
  CatmullRomCurve3,
  ShapeUtils,
  Vector2,
  IcosahedronGeometry,
  Color,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { KINDS } from './material.js';
import { P } from './palette.js';
import { rng, noise3, clamp, TAU } from './random.js';

// Kit: build geometry in code and merge it as you go. One Kit becomes one mesh, one draw call.
//
//   const k = new Kit({ detail: 2, name: 'marquee' });
//   k.box(1, .1, .2, { kind: 'lacquer', color: 'signal', at: [0, 1, 0], bevel: .012 });
//   k.at([0, 2, 0], [0, .3, 0], () => { ...children in a moved frame... });
//   k.clay(clay, { kind: 'fur', cell: .012 });          // organic forms: see clay.js
//   const geometry = k.build();
//
// Every primitive takes one options object that mixes placement and substance:
//   at [x,y,z]  rot [x,y,z] radians (XYZ)  scale n | [x,y,z]
//   kind   a substance from KINDS (material.js)          color  palette name or sRGB hex
//   rough, metal   override the substance defaults       glow   0..1 constant self-light
//   snow   0..1 willingness to take snow on upward faces (default per kind)
//   wind   0..1 or (x,y,z)=>0..1 bend weight in LOCAL space before `at`; 0 where fixed, 1 at the free end
//   jingle 0..1 rattles when the globe is shaken          phase  0..1 per-object variation (default random)
//   aux    0..1 or (x, y, z) => 0..1, for kind 'snow': how far it sinks away when little snow has settled (x 0.25 units)
//   shade  (x,y,z)=>multiplier painted into the vertex colour (local space): hand-made occlusion
//   tint   (x,y,z)=>color name/hex/THREE.Color, replaces color per vertex
//   ink    a region from ctx.ink.region(): the surface carries run-time writing     engrave true: carved
//          box: on the +z face; quad/sheet: across u,v; cyl/lathe: wrapped once around, middle of the region at +z
//   grain  'x'|'y'|'z' force the grain direction (default: the longest axis)
//   wob    hand-made wobble amplitude in world units     flat true: faceted
//   bone   bone index (rig.js)                            skin  (x,y,z)=>[[bone,weight],...]
//
// detail: 2 = macro (you can press your nose to it), 1 = diorama, 0 = desk. Use k.d and k.seg(n).

const _m = new Matrix4(),
  _m2 = new Matrix4(),
  _q = new Quaternion(),
  _e = new Euler(),
  _p = new Vector3(),
  _s = new Vector3(),
  _n3 = new Matrix3();
const _v = new Vector3(),
  _v2 = new Vector3(),
  _c = new Color();
const DEFAULT = KINDS.paint;

class Grow {
  constructor(Type, size) {
    this.Type = Type;
    this.a = new Type(1024 * size);
    this.n = 0;
  }
  need(extra) {
    if (this.n + extra <= this.a.length) return;
    let len = this.a.length * 2;
    while (len < this.n + extra) len *= 2;
    const b = new this.Type(len);
    b.set(this.a);
    this.a = b;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}

const toByte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));

export class Kit {
  constructor({ detail = 2, name = 'kit', skinned = false } = {}) {
    this.d = detail;
    this.name = name;
    this.rng = rng(`${name}`);
    this.skinned = skinned;
    this.pos = new Grow(Float32Array, 3);
    this.nor = new Grow(Int8Array, 4);
    this.col = new Grow(Uint8Array, 4);
    this.uv = new Grow(Float32Array, 2);
    this.ink = new Grow(Uint16Array, 2);
    this.mat = new Grow(Uint8Array, 4);
    this.mov = new Grow(Uint8Array, 4);
    this.idx = new Grow(Uint32Array, 3);
    if (skinned) {
      this.si = new Grow(Uint8Array, 4);
      this.sw = new Grow(Uint8Array, 4);
    }
    this.count = 0;
    this.stack = [new Matrix4()];
    this.phaseSeq = 0;
  }
  get top() {
    return this.stack[this.stack.length - 1];
  }
  /** Segment count scaled by detail: full at 2, about half at 1, about a quarter at 0. */
  seg(n, min = 3) {
    return Math.max(min, Math.round(n * (this.d >= 2 ? 1 : this.d === 1 ? 0.55 : 0.28)));
  }
  /** Run fn in a moved frame. */
  at(at, rot, fn, scale) {
    if (typeof rot === 'function') {
      fn = rot;
      rot = null;
    }
    this.stack.push(new Matrix4().multiplyMatrices(this.top, compose(at, rot, scale)));
    try {
      fn(this);
    } finally {
      this.stack.pop();
    }
    return this;
  }
  /** Run fn under an arbitrary matrix. */
  matrix(m, fn) {
    this.stack.push(new Matrix4().multiplyMatrices(this.top, m));
    try {
      fn(this);
    } finally {
      this.stack.pop();
    }
    return this;
  }
  /** Run fn(sign) twice, the second time mirrored in x. Winding is corrected for you. */
  mirror(fn) {
    fn(1);
    this.stack.push(new Matrix4().multiplyMatrices(this.top, _m2.makeScale(-1, 1, 1)));
    try {
      fn(-1);
    } finally {
      this.stack.pop();
    }
    return this;
  }

  // ---- primitives -------------------------------------------------------------------------
  /** Box centred on the origin. `bevel` rounds the edges (world units). `base: true` puts its foot at y=0. `ink` writes on the +z face. */
  box(w, h, d, o = {}) {
    const b = this.d === 0 ? 0 : Math.min(o.bevel ?? Math.min(w, h, d) * 0.08, Math.min(w, h, d) * 0.49);
    const raw = chamferBox(w, h, d, b, o.grain, !!o.ink, o.kind === 'wood');
    if (o.base) shiftY(raw, h / 2);
    return this.emit(raw, o);
  }
  /** Cylinder or cone frustum along y, r0 at the bottom, r1 at the top. o.seg (24), o.bevel, o.open, o.base, o.rows. */
  cyl(r0, r1, h, o = {}) {
    const b = this.d === 0 ? 0 : (o.bevel ?? 0);
    const prof = [];
    if (!o.open) prof.push([0, -h / 2]);
    if (b > 0) prof.push([Math.max(0, r0 - b), -h / 2], [r0, -h / 2 + b]);
    else prof.push([r0, -h / 2]);
    const rows = this.d === 0 ? 1 : (o.rows ?? 1);
    for (let i = 1; i < rows; i++) prof.push([r0 + (r1 - r0) * (i / rows), -h / 2 + h * (i / rows)]);
    if (b > 0) prof.push([r1, h / 2 - b], [Math.max(0, r1 - b), h / 2]);
    else prof.push([r1, h / 2]);
    if (!o.open) prof.push([0, h / 2]);
    const raw = lathe(prof, this.seg(o.seg ?? 24, 5), o.crease ?? 0.6, o.arc, o.arcStart ?? (o.ink ? -Math.PI : 0), !!o.ink);
    // rings on the cut ends
    if (o.kind === 'wood')
      for (let i = 0; i < raw.n.length / 3; i++)
        if (Math.abs(raw.n[i * 3 + 1]) > 0.8) {
          raw.g[i * 2] = 0.3;
          raw.g[i * 2 + 1] = Math.hypot(raw.p[i * 3], raw.p[i * 3 + 2]) * 1.6;
        }
    if (o.base) shiftY(raw, h / 2);
    return this.emit(raw, o);
  }
  /** Surface of revolution around y. profile: [[radius, y], ...] bottom to top, outside facing out. Sharp corners stay sharp (o.crease radians). */
  lathe(profile, o = {}) {
    return this.emit(lathe(profile, this.seg(o.seg ?? 28, 5), o.crease ?? 0.6, o.arc, o.arcStart ?? (o.ink ? -Math.PI : 0), !!o.ink), o);
  }
  /** Tube along points (array of [x,y,z]) or a THREE.Curve. r: number or t=>radius. o.seg around (10), o.steps along, o.closed, o.caps (true), o.tension, o.straight. */
  tube(points, r, o = {}) {
    const steps = o.steps != null ? this.seg(o.steps, 1) : undefined;
    return this.emit(tube(points, r, this.seg(o.seg ?? 10, 3), steps, { ...o, d: this.d }), o);
  }
  /** Twisted three-strand rope along points. o.twist turns per unit length, o.strands. At detail 0 a plain tube. */
  rope(points, r, o = {}) {
    const mo = { kind: 'straw', color: 'straw', ...o };
    if (this.d === 0) return this.tube(points, r, { steps: 40, ...mo, seg: 16 });
    const curve = toCurve(points, o);
    const len = curve.getLength();
    const rad = typeof r === 'function' ? r : () => r;
    const strands = o.strands ?? 3,
      twist = o.twist ?? 1 / (6.2 * rad(0.5));
    const steps = Math.max(8, Math.round(len * twist * (this.d === 2 ? 14 : 7)));
    const frames = sweepFrames(curve, steps, o.closed);
    for (let s = 0; s < strands; s++) {
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps,
          a = t * len * twist * TAU + (s / strands) * TAU,
          R = rad(t) * 0.52;
        const f = frames[i];
        pts.push(
          _v
            .copy(f.p)
            .addScaledVector(f.n, Math.cos(a) * R)
            .addScaledVector(f.b, Math.sin(a) * R)
            .toArray(),
        );
      }
      this.emit(
        tube(pts, (t) => rad(t) * 0.56, this.d === 2 ? 9 : 6, steps, { straight: true, caps: true, d: this.d }),
        { phase: s / strands, ...mo },
      );
    }
    return this;
  }
  /** Parametric surface fn(u,v)->[x,y,z], u and v in 0..1. o.thick gives it a body, o.two draws both sides, o.grain 'u'|'v'. Counter-clockwise when u runs right and v runs up. */
  sheet(fn, nu, nv, o = {}) {
    return this.emit(sheet(fn, o.exact ? nu : this.seg(nu, 1), o.exact ? nv : this.seg(nv, 1), o), o);
  }
  /** Flat rectangle facing +z. Handy for writing: pass `ink`. */
  quad(w, h, o = {}) {
    return this.emit(
      sheet((u, v) => [(u - 0.5) * w, (v - 0.5) * h, 0], 1, 1, o),
      o,
    );
  }
  /** Extrude a 2D outline [[x,y],...] (counter-clockwise) along z, centred. o.bevel, o.holes, o.smooth (soft side normals). */
  extrude(outline, depth, o = {}) {
    return this.emit(extrude(outline, depth, this.d === 0 ? 0 : (o.bevel ?? 0), o), o);
  }
  /** Sphere or ellipsoid. o.scale stretches it; o.lump {amp, freq, seed} makes it organic; o.sub subdivisions (default 3). */
  ball(r, o = {}) {
    const sub = Math.max(0, (o.sub ?? 3) - (2 - this.d));
    return this.emit(ball(r, sub, o.lump), o);
  }
  /** Mesh a Clay sculpture (clay.js). o.cell: facet size at detail 2; details 1 and 0 use o.cells = [d0, d1, d2] or 3.4x and 1.9x. */
  clay(c, o = {}) {
    const cell = o.cells ? o.cells[this.d] : (o.cell ?? 0.012) * [3.4, 1.9, 1][this.d];
    const { raw, colors, bones } = c.mesh(cell);
    let i = 0,
      j = 0;
    return this.emit(raw, { ...o, tint: o.color ? undefined : () => colors[i++], skin: this.skinned ? () => bones[j++] : undefined });
  }

  // ---- the sink ---------------------------------------------------------------------------
  /** Append raw {p,n,g,i} arrays (positions, normals, grain/ink uv, indices). */
  emit(raw, o = {}) {
    if (o.flat) raw = facet(raw);
    const kind = KINDS[o.kind ?? 'paint'] || DEFAULT;
    if (o.kind && !KINDS[o.kind]) console.warn(`[kit] unknown kind "${o.kind}" in ${this.name}`);
    const local = compose(o.at, o.rot, o.scale, _m);
    const full = _m2.multiplyMatrices(this.top, local);
    _n3.getNormalMatrix(full);
    const flip = full.determinant() < 0;
    const nv = raw.p.length / 3;
    const { pos, nor, col, uv, ink, mat, mov, idx } = this;
    pos.need(nv * 3);
    nor.need(nv * 4);
    col.need(nv * 4);
    uv.need(nv * 2);
    ink.need(nv * 2);
    mat.need(nv * 4);
    mov.need(nv * 4);
    const base = this.count;
    const rgb = colorBytes(o.color ?? 'canvas');
    const phase = o.phase ?? this.rng();
    const kindByte = kind[0] + (o.ink ? 64 : 0) + (o.ink && o.engrave ? 128 : 0);
    const rough = toByte(o.rough ?? kind[1]),
      metal = toByte(o.metal ?? kind[2]),
      snow = toByte(o.snow ?? kind[3]);
    const glow = toByte(o.glow ?? 0),
      jingle = toByte(o.jingle ?? 0),
      ph = toByte(phase),
      auxF = typeof o.aux === 'function' ? o.aux : null,
      aux = auxF ? 0 : toByte(o.aux ?? 0);
    const windF = typeof o.wind === 'function' ? o.wind : null,
      windC = toByte(typeof o.wind === 'number' ? o.wind : 0);
    const gs = o.gs ?? 1,
      wob = this.d === 0 ? 0 : (o.wob ?? 0);
    const region = o.ink;
    for (let i = 0; i < nv; i++) {
      const lx = raw.p[i * 3],
        ly = raw.p[i * 3 + 1],
        lz = raw.p[i * 3 + 2];
      _v.set(lx, ly, lz).applyMatrix4(full);
      if (wob) {
        _v.x += (noise3(_v.x * 9 + 3, _v.y * 9, _v.z * 9) - 0.5) * 2 * wob;
        _v.y += (noise3(_v.x * 9, _v.y * 9 + 7, _v.z * 9) - 0.5) * 2 * wob;
        _v.z += (noise3(_v.x * 9, _v.y * 9, _v.z * 9 + 11) - 0.5) * 2 * wob;
      }
      const a = pos.n;
      pos.a[a] = _v.x;
      pos.a[a + 1] = _v.y;
      pos.a[a + 2] = _v.z;
      pos.n += 3;
      _v2
        .set(raw.n[i * 3], raw.n[i * 3 + 1], raw.n[i * 3 + 2])
        .applyMatrix3(_n3)
        .normalize();
      const b = nor.n;
      nor.a[b] = Math.round(_v2.x * 127);
      nor.a[b + 1] = Math.round(_v2.y * 127);
      nor.a[b + 2] = Math.round(_v2.z * 127);
      nor.n += 4;
      let cr = rgb[0],
        cg = rgb[1],
        cb = rgb[2];
      if (o.tint) {
        const t = o.tint(lx, ly, lz);
        if (t != null) {
          const tb = colorBytes(t);
          cr = tb[0];
          cg = tb[1];
          cb = tb[2];
        }
      }
      if (o.shade) {
        const f = Math.pow(Math.max(0, o.shade(lx, ly, lz)), 1 / 2.2);
        cr = Math.min(255, cr * f);
        cg = Math.min(255, cg * f);
        cb = Math.min(255, cb * f);
      }
      const c = col.n;
      col.a[c] = cr;
      col.a[c + 1] = cg;
      col.a[c + 2] = cb;
      col.a[c + 3] = glow;
      col.n += 4;
      const u = uv.n;
      uv.a[u] = raw.g[i * 2] * gs;
      uv.a[u + 1] = raw.g[i * 2 + 1] * gs;
      uv.n += 2;
      let iu = 0,
        iv = 0;
      if (region) {
        const U = raw.t ? raw.t[i * 2] : 0,
          V = raw.t ? raw.t[i * 2 + 1] : 0;
        if (U >= 0) {
          iu = region.u0 + (region.u1 - region.u0) * U;
          iv = region.v0 + (region.v1 - region.v0) * V;
        }
      }
      ink.a[ink.n] = Math.round(iu * 65535);
      ink.a[ink.n + 1] = Math.round(iv * 65535);
      ink.n += 2;
      const m = mat.n;
      // faces of a written box that carry no writing keep the plain substance
      mat.a[m] = region && raw.t && raw.t[i * 2] < 0 ? kind[0] : kindByte;
      mat.a[m + 1] = rough;
      mat.a[m + 2] = metal;
      mat.a[m + 3] = snow;
      mat.n += 4;
      const w = mov.n;
      mov.a[w] = windF ? toByte(clamp(windF(lx, ly, lz))) : windC;
      mov.a[w + 1] = ph;
      mov.a[w + 2] = jingle;
      mov.a[w + 3] = auxF ? toByte(clamp(auxF(lx, ly, lz))) : aux;
      mov.n += 4;
      if (this.skinned) {
        this.si.need(4);
        this.sw.need(4);
        const s = this.si.n;
        let list = o.skin ? o.skin(lx, ly, lz) : [[o.bone ?? 0, 1]];
        let sum = 0;
        for (const e of list) sum += e[1];
        for (let j = 0; j < 4; j++) {
          const e = list[j];
          this.si.a[s + j] = e ? e[0] : 0;
          this.sw.a[s + j] = e ? toByte(e[1] / (sum || 1)) : 0;
        }
        let whole = 0,
          most = 0;
        for (let j = 0; j < 4; j++) {
          whole += this.sw.a[s + j];
          if (this.sw.a[s + j] > this.sw.a[s + most]) most = j;
        }
        this.sw.a[s + most] += 255 - whole; // rounded one by one they may not add up, and that would move the vertex
        this.si.n += 4;
        this.sw.n += 4;
      }
    }
    const ni = raw.i.length;
    idx.need(ni);
    for (let i = 0; i < ni; i += 3) {
      const A = raw.i[i] + base,
        B = raw.i[i + 1] + base,
        C = raw.i[i + 2] + base;
      idx.a[idx.n++] = A;
      idx.a[idx.n++] = flip ? C : B;
      idx.a[idx.n++] = flip ? B : C;
    }
    this.count += nv;
    return this;
  }
  get triangles() {
    return this.idx.n / 3;
  }
  build() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(this.pos.done(), 3));
    g.setAttribute('normal', new BufferAttribute(this.nor.done(), 4, true));
    g.setAttribute('aColor', new BufferAttribute(this.col.done(), 4, true));
    g.setAttribute('aUv', new BufferAttribute(this.uv.done(), 2));
    g.setAttribute('aInk', new BufferAttribute(this.ink.done(), 2, true));
    g.setAttribute('aMat', new BufferAttribute(this.mat.done(), 4, true));
    g.setAttribute('aMove', new BufferAttribute(this.mov.done(), 4, true));
    if (this.skinned) {
      g.setAttribute('skinIndex', new BufferAttribute(this.si.done(), 4));
      g.setAttribute('skinWeight', new BufferAttribute(this.sw.done(), 4, true));
    }
    const idx = this.idx.done();
    g.setIndex(new BufferAttribute(this.count < 65536 ? new Uint16Array(idx) : idx, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    g.name = this.name;
    return g;
  }
}

// ---- helpers --------------------------------------------------------------------------------
export function compose(at, rot, scale, out = new Matrix4()) {
  _p.set(at?.[0] ?? 0, at?.[1] ?? 0, at?.[2] ?? 0);
  if (rot?.isQuaternion) _q.copy(rot);
  else _q.setFromEuler(_e.set(rot?.[0] ?? 0, rot?.[1] ?? 0, rot?.[2] ?? 0));
  if (typeof scale === 'number') _s.setScalar(scale);
  else _s.set(scale?.[0] ?? 1, scale?.[1] ?? 1, scale?.[2] ?? 1);
  return out.compose(_p, _q, _s);
}
const byteCache = new Map();
function colorBytes(c) {
  if (c?.isColor) {
    const h = c.getHex();
    return [(h >> 16) & 255, (h >> 8) & 255, h & 255];
  }
  let b = byteCache.get(c);
  if (!b) {
    let h = typeof c === 'string' ? P[c] : c;
    if (h == null) {
      console.warn(`[kit] unknown colour "${c}"`);
      h = 0xff00ff;
    }
    b = [(h >> 16) & 255, (h >> 8) & 255, h & 255];
    byteCache.set(c, b);
  }
  return b;
}
/** Mix two palette colours in sRGB; returns a THREE.Color usable as `color` or from `tint`. */
export function mixColor(a, b, t) {
  const A = colorBytes(a),
    B = colorBytes(b);
  return new Color(
    ((Math.round(A[0] + (B[0] - A[0]) * t) << 16) | (Math.round(A[1] + (B[1] - A[1]) * t) << 8) | Math.round(A[2] + (B[2] - A[2]) * t)) >>>
      0,
  );
}
function shiftY(raw, dy) {
  for (let i = 1; i < raw.p.length; i += 3) raw.p[i] += dy;
}

function facet(raw) {
  const o = { p: [], n: [], g: [], i: [], t: raw.t ? [] : undefined };
  for (let f = 0; f < raw.i.length; f += 3) {
    const [a, b, c] = [raw.i[f], raw.i[f + 1], raw.i[f + 2]];
    const P3 = [a, b, c].map((i) => [raw.p[i * 3], raw.p[i * 3 + 1], raw.p[i * 3 + 2]]);
    _v.set(P3[1][0] - P3[0][0], P3[1][1] - P3[0][1], P3[1][2] - P3[0][2]);
    _v2.set(P3[2][0] - P3[0][0], P3[2][1] - P3[0][1], P3[2][2] - P3[0][2]);
    _v.cross(_v2).normalize();
    [a, b, c].forEach((i, j) => {
      o.i.push(o.p.length / 3);
      o.p.push(...P3[j]);
      o.n.push(_v.x, _v.y, _v.z);
      o.g.push(raw.g[i * 2], raw.g[i * 2 + 1]);
      if (raw.t) o.t.push(raw.t[i * 2], raw.t[i * 2 + 1]);
    });
  }
  return o;
}

// Timber has one grain all through it. In wood the grain is a function of position, so it runs on round the planed edges; everything else
// gets a stretch of its own on every face.
function chamferBox(w, h, d, b, grain, inked, wood) {
  const hx = w / 2,
    hy = h / 2,
    hz = d / 2;
  const L = grain ? 'xyz'.indexOf(grain) : w >= h && w >= d ? 0 : h >= d ? 1 : 2;
  const o = { p: [], n: [], g: [], i: [], t: inked ? [] : undefined };
  const H = [hx, hy, hz];
  const faces = [
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [2, 1],
    [2, -1],
  ];
  const corner = {}; // `${face}:${sx}${sy}${sz}` -> vertex index
  faces.forEach(([ax, s], f) => {
    const u = (ax + 1) % 3,
      v = (ax + 2) % 3;
    const quad = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([su, sv]) => {
      const P3 = [0, 0, 0];
      P3[ax] = s * H[ax];
      P3[u] = su * (H[u] - b);
      P3[v] = sv * (H[v] - b);
      const N = [0, 0, 0];
      N[ax] = s;
      const sg = [0, 0, 0];
      sg[ax] = s;
      sg[u] = su;
      sg[v] = sv;
      const id = o.p.length / 3;
      o.p.push(...P3);
      o.n.push(...N);
      const other = [0, 1, 2].filter((k) => k !== ax && k !== L);
      const cross = other.length === 2 ? other[1] : other[0];
      const along = ax === L ? other[0] : L;
      if (wood) {
        const p = P3[(L + 1) % 3],
          q = P3[(L + 2) % 3];
        o.g.push(P3[L] + (p + q) * 0.12, p * 0.94 + q * 1.06);
      } else o.g.push(P3[along], P3[cross] + f * 0.137 + H[ax]);
      if (inked) {
        if (ax === 2 && s === 1) o.t.push(P3[0] / w + 0.5, P3[1] / h + 0.5);
        else o.t.push(-1, -1);
      }
      corner[`${f}:${sg.join()}`] = id;
      return id;
    });
    if (s > 0) o.i.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
    else o.i.push(quad[0], quad[2], quad[1], quad[0], quad[3], quad[2]);
  });
  if (b > 0) {
    const F = (ax, s) => faces.findIndex((q) => q[0] === ax && q[1] === s);
    const tri = (a, bb, c, N) => {
      _v.set(o.p[bb * 3] - o.p[a * 3], o.p[bb * 3 + 1] - o.p[a * 3 + 1], o.p[bb * 3 + 2] - o.p[a * 3 + 2]);
      _v2.set(o.p[c * 3] - o.p[a * 3], o.p[c * 3 + 1] - o.p[a * 3 + 1], o.p[c * 3 + 2] - o.p[a * 3 + 2]);
      if (_v.cross(_v2).dot(N) < 0) o.i.push(a, c, bb);
      else o.i.push(a, bb, c);
    };
    for (let e = 0; e < 3; e++) {
      // edges running along axis e
      const a = (e + 1) % 3,
        c = (e + 2) % 3;
      for (const sa of [-1, 1])
        for (const sc of [-1, 1]) {
          const k0 = [0, 0, 0],
            k1 = [0, 0, 0];
          k0[e] = -1;
          k1[e] = 1;
          k0[a] = k1[a] = sa;
          k0[c] = k1[c] = sc;
          const A0 = corner[`${F(a, sa)}:${k0.join()}`],
            A1 = corner[`${F(a, sa)}:${k1.join()}`];
          const C0 = corner[`${F(c, sc)}:${k0.join()}`],
            C1 = corner[`${F(c, sc)}:${k1.join()}`];
          const N = new Vector3().setComponent(a, sa).setComponent(c, sc);
          tri(A0, A1, C1, N);
          tri(A0, C1, C0, N);
        }
    }
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1]) {
          const k = [sx, sy, sz].join();
          tri(corner[`${F(0, sx)}:${k}`], corner[`${F(1, sy)}:${k}`], corner[`${F(2, sz)}:${k}`], new Vector3(sx, sy, sz));
        }
  }
  return o;
}

function lathe(profile, seg, crease = 0.6, arc = TAU, start = 0, inked = false) {
  // split the profile where it turns sharply so edges stay crisp
  const rows = []; // {r,y,nr,ny,s}
  const segN = [];
  for (let i = 0; i < profile.length - 1; i++) {
    const dr = profile[i + 1][0] - profile[i][0],
      dy = profile[i + 1][1] - profile[i][1];
    const l = Math.hypot(dr, dy) || 1e-9;
    segN.push([dy / l, -dr / l, l]);
  }
  let s = 0;
  const strips = [[]];
  profile.forEach(([r, y], i) => {
    const a = segN[i - 1],
      b = segN[i];
    const cur = strips[strips.length - 1];
    if (a && b) {
      const ang = Math.acos(clamp(a[0] * b[0] + a[1] * b[1], -1, 1));
      if (ang > crease) {
        cur.push({ r, y, nr: a[0], ny: a[1], s });
        strips.push([{ r, y, nr: b[0], ny: b[1], s }]);
      } else {
        const nr = a[0] + b[0],
          ny = a[1] + b[1],
          l = Math.hypot(nr, ny) || 1;
        cur.push({ r, y, nr: nr / l, ny: ny / l, s });
      }
    } else {
      const q = a || b;
      cur.push({ r, y, nr: q[0], ny: q[1], s });
    }
    if (b) s += b[2];
  });
  const o = { p: [], n: [], g: [], i: [], t: inked ? [] : undefined };
  let rm = 0;
  for (const [r] of profile) rm = Math.max(rm, r);
  const full = Math.abs(arc - TAU) < 1e-6;
  for (const st of strips) {
    const base = o.p.length / 3;
    for (const row of st)
      for (let j = 0; j <= seg; j++) {
        const a = start + (j / seg) * arc,
          ca = Math.sin(a),
          sa = Math.cos(a); // angle 0 faces +z
        o.p.push(row.r * ca, row.y, row.r * sa);
        o.n.push(row.nr * ca, row.ny, row.nr * sa);
        o.g.push(row.s, (j / seg) * arc * rm);
        if (inked) o.t.push(Math.abs(row.ny) > 0.9 ? -1 : j / seg, row.s / s);
      }
    for (let i = 0; i < st.length - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j,
          b = a + 1,
          c = a + seg + 1,
          d = c + 1;
        if (st[i].r > 1e-6) o.i.push(a, b, d);
        if (st[i + 1].r > 1e-6) o.i.push(a, d, c);
      }
  }
  void full;
  void rows;
  return o;
}

function toCurve(points, o = {}) {
  if (points.getPointAt) return points;
  return new CatmullRomCurve3(
    points.map((q) => (q.isVector3 ? q : new Vector3(...q))),
    !!o.closed,
    'catmullrom',
    o.tension ?? 0.5,
  );
}
/** Parallel-transport frames along a curve. */
function sweepFrames(curve, steps, closed) {
  const out = [];
  let n = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      p = curve.getPointAt(t),
      tan = curve.getTangentAt(t).normalize();
    if (!n) {
      n = Math.abs(tan.y) < 0.92 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    }
    n = n.clone().addScaledVector(tan, -n.dot(tan)).normalize();
    out.push({ p, t: tan, n, b: new Vector3().crossVectors(tan, n).normalize() });
  }
  void closed;
  return out;
}
function tube(points, r, seg, steps, o) {
  const rad = typeof r === 'function' ? r : () => r;
  let frames, len;
  if (o.straight && !points.getPointAt) {
    const pts = points.map((q) => (q.isVector3 ? q.clone() : new Vector3(...q)));
    steps = pts.length - 1;
    len = 0;
    frames = [];
    let n = null;
    for (let i = 0; i <= steps; i++) {
      const t = new Vector3().subVectors(pts[Math.min(steps, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (!n) n = Math.abs(t.y) < 0.92 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
      n = n.clone().addScaledVector(t, -n.dot(t)).normalize();
      frames.push({ p: pts[i], t, n, b: new Vector3().crossVectors(t, n).normalize() });
      if (i) len += pts[i].distanceTo(pts[i - 1]);
    }
  } else {
    const curve = toCurve(points, o);
    len = curve.getLength();
    if (steps == null) steps = Math.max(2, Math.round(((points.length ?? 8) - 1) * (o.d >= 2 ? 6 : o.d === 1 ? 3 : 1.5)));
    frames = sweepFrames(curve, steps, o.closed);
  }
  const raw = { p: [], n: [], g: [], i: [], t: o.ink ? [] : undefined };
  const caps = o.caps !== false && !o.closed;
  const ring = (f, R, along, slope) => {
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU,
        c = Math.cos(a),
        s = Math.sin(a);
      const nx = f.n.x * c + f.b.x * s,
        ny = f.n.y * c + f.b.y * s,
        nz = f.n.z * c + f.b.z * s;
      raw.p.push(f.p.x + nx * R, f.p.y + ny * R, f.p.z + nz * R);
      _v.set(nx - f.t.x * slope, ny - f.t.y * slope, nz - f.t.z * slope).normalize();
      raw.n.push(_v.x, _v.y, _v.z);
      raw.g.push(along, (j / seg) * TAU * Math.max(R, 1e-4));
      if (o.ink) raw.t.push(j / seg, along / len);
    }
  };
  for (let i = 0; i <= steps; i++) {
    const t = i / steps,
      e = 0.5 / steps;
    const slope = (rad(Math.min(1, t + e)) - rad(Math.max(0, t - e))) / Math.max(1e-6, len * (Math.min(1, t + e) - Math.max(0, t - e)));
    ring(frames[i], rad(t), t * len, slope);
  }
  for (let i = 0; i < steps; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + 1,
        c = a + seg + 1,
        d = c + 1;
      raw.i.push(a, b, d, a, d, c);
    }
  if (caps)
    for (const end of [0, 1]) {
      const f = frames[end ? steps : 0],
        R = rad(end);
      if (R < 1e-5) continue;
      const s = end ? 1 : -1,
        base = raw.p.length / 3;
      // a slightly domed cap: one centre vertex, one ring
      raw.p.push(f.p.x + f.t.x * s * R * 0.25, f.p.y + f.t.y * s * R * 0.25, f.p.z + f.t.z * s * R * 0.25);
      raw.n.push(f.t.x * s, f.t.y * s, f.t.z * s);
      raw.g.push(0, 0);
      if (o.ink) raw.t.push(-1, -1);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * TAU,
          c = Math.cos(a),
          q = Math.sin(a);
        const nx = f.n.x * c + f.b.x * q,
          ny = f.n.y * c + f.b.y * q,
          nz = f.n.z * c + f.b.z * q;
        raw.p.push(f.p.x + nx * R, f.p.y + ny * R, f.p.z + nz * R);
        _v.set(f.t.x * s * 2 + nx, f.t.y * s * 2 + ny, f.t.z * s * 2 + nz).normalize();
        raw.n.push(_v.x, _v.y, _v.z);
        raw.g.push(R * c, R * q);
        if (o.ink) raw.t.push(-1, -1);
      }
      for (let j = 0; j < seg; j++) {
        if (end) raw.i.push(base, base + 1 + j, base + 2 + j);
        else raw.i.push(base, base + 2 + j, base + 1 + j);
      }
    }
  return raw;
}

function sheet(fn, nu, nv, o) {
  const raw = { p: [], n: [], g: [], i: [], t: o.ink ? [] : undefined };
  const P3 = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P3.push(new Vector3(...fn(i / nu, j / nv)));
  const at = (i, j) => P3[j * (nu + 1) + i];
  const N = [];
  const E = 1e-3;
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv;
      const a = new Vector3(...fn(Math.min(1, u + E), v)).sub(_v.set(...fn(Math.max(0, u - E), v)));
      const b = new Vector3(...fn(u, Math.min(1, v + E))).sub(_v.set(...fn(u, Math.max(0, v - E))));
      const nn = a.cross(b);
      if (nn.lengthSq() < 1e-30) nn.set(0, 1, 0); // tiny things have tiny cross products
      N.push(nn.normalize());
    }
  // arc-length grain coordinates
  const gu = [],
    gv = [];
  for (let j = 0; j <= nv; j++) {
    let s = 0;
    for (let i = 0; i <= nu; i++) {
      if (i) s += at(i, j).distanceTo(at(i - 1, j));
      gu[j * (nu + 1) + i] = s;
    }
  }
  for (let i = 0; i <= nu; i++) {
    let s = 0;
    for (let j = 0; j <= nv; j++) {
      if (j) s += at(i, j).distanceTo(at(i, j - 1));
      gv[j * (nu + 1) + i] = s;
    }
  }
  const alongV = o.grain === 'v';
  const layer = (offset, sign) => {
    const base = raw.p.length / 3;
    for (let k = 0; k < P3.length; k++) {
      const q = P3[k],
        m = N[k];
      raw.p.push(q.x + m.x * offset, q.y + m.y * offset, q.z + m.z * offset);
      raw.n.push(m.x * sign, m.y * sign, m.z * sign);
      raw.g.push(alongV ? gv[k] : gu[k], alongV ? gu[k] : gv[k]);
      if (o.ink) {
        const i = k % (nu + 1),
          j = Math.floor(k / (nu + 1));
        if (sign > 0) raw.t.push(i / nu, j / nv);
        else raw.t.push(-1, -1);
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i,
          b = a + 1,
          c = a + nu + 1,
          d = c + 1;
        if (sign > 0) raw.i.push(a, b, d, a, d, c);
        else raw.i.push(a, d, b, a, c, d);
      }
    return base;
  };
  if (o.thick) {
    const t = o.thick / 2;
    layer(t, 1);
    layer(-t, -1);
    const rim = (list) => {
      // a wall around the edge with its own normals
      for (let k = 0; k < list.length - 1; k++) {
        const A = list[k],
          B = list[k + 1],
          a = P3[A],
          b = P3[B],
          na = N[A],
          nb = N[B],
          base = raw.p.length / 3;
        const pts = [
          a.clone().addScaledVector(na, -t),
          b.clone().addScaledVector(nb, -t),
          b.clone().addScaledVector(nb, t),
          a.clone().addScaledVector(na, t),
        ];
        const nn = _v.subVectors(pts[1], pts[0]).cross(_v2.subVectors(pts[3], pts[0])).normalize().clone();
        pts.forEach((q, i) => {
          raw.p.push(q.x, q.y, q.z);
          raw.n.push(nn.x, nn.y, nn.z);
          raw.g.push(k * 0.1 + (i === 1 || i === 2 ? 0.1 : 0), i > 1 ? o.thick : 0);
          if (o.ink) raw.t.push(-1, -1);
        });
        raw.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    };
    const bottom = [],
      right = [],
      top = [],
      left = [];
    for (let i = 0; i <= nu; i++) {
      bottom.push(i);
      top.push(nv * (nu + 1) + (nu - i));
    }
    for (let j = 0; j <= nv; j++) {
      right.push(j * (nu + 1) + nu);
      left.push((nv - j) * (nu + 1));
    }
    rim(bottom);
    rim(right);
    rim(top);
    rim(left);
  } else {
    layer(0, 1);
    if (o.two) layer(0, -1);
  }
  return raw;
}

function extrude(outline, depth, bevel, o) {
  const raw = { p: [], n: [], g: [], i: [], t: o.ink ? [] : undefined };
  let pts = outline.map(([x, y]) => new Vector2(x, y));
  if (ShapeUtils.isClockWise(pts)) pts = pts.reverse();
  const holes = (o.holes || []).map((h) => {
    const q = h.map(([x, y]) => new Vector2(x, y));
    return ShapeUtils.isClockWise(q) ? q : q.reverse();
  });
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (const q of pts) {
    x0 = Math.min(x0, q.x);
    x1 = Math.max(x1, q.x);
    y0 = Math.min(y0, q.y);
    y1 = Math.max(y1, q.y);
  }
  const alongX = o.grain ? o.grain === 'x' : x1 - x0 >= y1 - y0,
    alongZ = o.grain ? o.grain === 'z' : depth > 1.5 * Math.max(x1 - x0, y1 - y0),
    mx = (x0 + x1) / 2,
    my = (y0 + y1) / 2; // a board has its grain in the outline, a post along its length
  const inset = (ring, b) =>
    ring.map((q, i) => {
      const a = ring[(i + ring.length - 1) % ring.length],
        c = ring[(i + 1) % ring.length];
      const d1 = new Vector2().subVectors(q, a).normalize(),
        d2 = new Vector2().subVectors(c, q).normalize();
      const n1 = new Vector2(-d1.y, d1.x),
        n2 = new Vector2(-d2.y, d2.x);
      const m = n1.clone().add(n2);
      const l = m.length();
      if (l < 1e-4) return q.clone();
      m.divideScalar(l);
      const k = Math.min(b / Math.max(0.35, m.dot(n1)), b * 2.2);
      return q.clone().addScaledVector(m, k);
    });
  const hz = depth / 2;
  const face = bevel > 0 ? inset(pts, bevel) : pts,
    fh = bevel > 0 ? holes.map((h) => inset(h, bevel)) : holes;
  const tris = ShapeUtils.triangulateShape(face, fh);
  const all = [...face, ...fh.flat()];
  for (const s of [1, -1]) {
    const base = raw.p.length / 3;
    for (const q of all) {
      raw.p.push(q.x, q.y, s * hz);
      raw.n.push(0, 0, s);
      if (alongZ && o.kind === 'wood') raw.g.push(0.3, Math.hypot(q.x - mx, q.y - my) * 1.6);
      else raw.g.push(alongX ? q.x : q.y, alongX ? q.y : q.x);
      if (o.ink) {
        if (s > 0) raw.t.push((q.x - x0) / (x1 - x0), (q.y - y0) / (y1 - y0));
        else raw.t.push(-1, -1);
      }
    }
    for (const [a, b, c] of tris) {
      if (s > 0) raw.i.push(base + a, base + b, base + c);
      else raw.i.push(base + a, base + c, base + b);
    }
  }
  const wall = (outer, inner) => {
    const n = outer.length;
    let run = 0;
    const en = outer.map((q, i) => {
      const c = outer[(i + 1) % n];
      const d = new Vector2().subVectors(c, q).normalize();
      return new Vector2(d.y, -d.x);
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        len = outer[i].distanceTo(outer[j]);
      const pv = en[(i + n - 1) % n],
        nx = en[j],
        me = en[i];
      const na = o.smooth && pv.dot(me) > 0.5 ? pv.clone().add(me).normalize() : me,
        nb = o.smooth && nx.dot(me) > 0.5 ? nx.clone().add(me).normalize() : me;
      const rows =
        bevel > 0
          ? [
              [inner, -hz, -0.7],
              [outer, -hz + bevel, 0],
              [outer, hz - bevel, 0],
              [inner, hz, 0.7],
            ]
          : [
              [outer, -hz, 0],
              [outer, hz, 0],
            ];
      const base = raw.p.length / 3;
      for (const [ring, z, tilt] of rows) {
        const k = Math.sqrt(1 - tilt * tilt);
        raw.p.push(ring[i].x, ring[i].y, z);
        raw.n.push(na.x * k, na.y * k, tilt);
        raw.g.push(alongZ ? z : run, alongZ ? run : z);
        raw.p.push(ring[j].x, ring[j].y, z);
        raw.n.push(nb.x * k, nb.y * k, tilt);
        raw.g.push(alongZ ? z : run + len, alongZ ? run + len : z);
        if (o.ink) raw.t.push(-1, -1, -1, -1);
      }
      for (let r = 0; r < rows.length - 1; r++) {
        const a = base + r * 2;
        raw.i.push(a, a + 1, a + 3, a, a + 3, a + 2);
      }
      run += len;
    }
  };
  wall(pts, face);
  holes.forEach((h, i) => wall(h, fh[i]));
  return raw;
}

const ballCache = new Map();
function ball(r, sub, lump) {
  const key = Math.min(6, sub);
  if (!ballCache.has(key)) {
    let g = new IcosahedronGeometry(1, [0, 1, 3, 6, 10, 16, 24][key]);
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-5);
    ballCache.set(key, { p: Array.from(g.attributes.position.array), i: Array.from(g.index.array) });
  }
  const src = ballCache.get(key);
  const raw = { p: [], n: [], g: [], i: src.i.slice() };
  const disp = lump
    ? (x, y, z) => 1 + lump.amp * 2 * (noise3(x * lump.freq + (lump.seed ?? 0) * 7.1 + 50, y * lump.freq + 50, z * lump.freq + 50) - 0.5)
    : null;
  for (let i = 0; i < src.p.length; i += 3) {
    const x = src.p[i],
      y = src.p[i + 1],
      z = src.p[i + 2];
    let k = 1,
      nx = x,
      ny = y,
      nz = z;
    if (disp) {
      k = disp(x, y, z);
      const e = 0.04;
      const gx = disp(x + e, y, z) - k,
        gy = disp(x, y + e, z) - k,
        gz = disp(x, y, z + e) - k;
      const dot = gx * x + gy * y + gz * z;
      nx = x * k - (gx - dot * x) / e;
      ny = y * k - (gy - dot * y) / e;
      nz = z * k - (gz - dot * z) / e;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
    }
    raw.p.push(x * r * k, y * r * k, z * r * k);
    raw.n.push(nx, ny, nz);
    raw.g.push(Math.acos(clamp(y, -1, 1)) * r, Math.atan2(x, z) * r);
  }
  return raw;
}
