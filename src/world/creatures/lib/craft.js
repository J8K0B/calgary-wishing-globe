import { Kit, mixColor } from '../../../core/kit.js';
import { clamp, lerp, smoothstep, TAU } from '../../../core/random.js';
import { Flesh, mould } from './form.js';

// The puppet maker's bench: what all the figures of the night parade are made with, and how they walk.
//
// A figure is { id, bones, build(k, B), gait(b, f) }. It stands at the origin and looks along +z; y 0 is the snow.
//   bones: { name: [parent, [x, y, z]] }    parents first; the point it turns about, in the pose at rest
//   build: k is a Doll (a Kit), B the numbers of the bones
//   gait:  b the bones to be posed (x y z, rx ry rz, sx sy sz each), f how the walker is just now (see show.js)

/** Colours of the night: dark enough to be a shape, different enough that a lantern finds something to show. */
export const N = {
  ink: 0x12151f,
  night: 0x171b2c,
  indigo: 0x1c2440,
  wine: 0x33182a,
  teal: 0x16303a,
  plum: 0x2b2138,
  brown: 0x2c2220,
  moss: 0x223026,
  straw: 0x4a3c26,
  wood: 0x35261d,
  iron: 0x23262c,
  red: 0x6e1f18,
  tongue: 0xa8372a,
  blood: 0x4a1a1c,
  bone: 0xb9b3a2,
  cloth: 0xb4bccb,
  pale: 0x8f93a6,
  paper: 0xb9a37c,
  gold: 0xb98a3a,
  eye: 0xffe3a4,
  fire: 0xff9a3c,
  foxfire: 0x9fc6ff,
};

/** A Kit that knows which of its triangles belong to things only some of the walkers carry, and how to leave out what the distance hides. */
export class Doll extends Kit {
  constructor(o) {
    super({ ...o, skinned: true });
    this.parts = [];
  }
  /** What fn makes is worn by those who have `name`. */
  prop(name, fn) {
    const start = this.idx.n;
    fn();
    if (this.idx.n > start) this.parts.push({ name, start, count: this.idx.n - start });
    return this;
  }
  // small things get by with less: nobody counts the sides of a stud
  box(w, h, d, q) {
    return super.box(w, h, d, this.d === 1 && Math.min(w, h, d) < 0.016 ? { ...q, bevel: 0 } : q);
  }
  ball(r, q) {
    const big = r * Math.max(...(Array.isArray(q.scale) ? q.scale : [1])),
      most = this.d === 2 ? (big < 0.006 ? 0 : big < 0.022 ? 1 : 2) : this.d ? (big < 0.022 ? 1 : 2) : 3;
    return super.ball(r, { ...q, sub: Math.min(q.sub ?? 2, most) });
  }
  tube(p, r, q) {
    return super.tube(p, r, this.d === 1 && typeof r === 'number' && r < 0.004 ? { ...q, seg: 5 } : q);
  }
  build() {
    const g = super.build();
    g.userData.parts = this.parts;
    return g;
  }
}

/** Plain painted things: no snow settles on somebody who is walking. */
export const o = (color, bone = 0, more) => ({ kind: 'paint', color, bone, snow: 0, rough: 0.62, ...more });

const along = (pts, t) => {
  const f = t * (pts.length - 1),
    i = Math.min(pts.length - 2, Math.floor(f));
  return lerp(pts[i][3], pts[i + 1][3], f - i);
};
/** Something soft, given once as limbs and balls. Near by they are pressed into one skin; what is too thin for the facets of that distance, and
 *  everything far away, is a simple solid of its own. */
export class Soft {
  constructor(d = {}) {
    this.d = { blend: 0.02, color: N.night, bone: 0, ...d };
    this.list = [];
    this.waves = null;
    this.hem = null;
  }
  ball(at, r, q = {}) {
    this.list.push({ at, r, q });
    return this;
  }
  limb(pts, q = {}) {
    this.list.push({ pts, q });
    return this;
  }
  both(fn) {
    fn(1);
    fn(-1);
    return this;
  }
  ripple(fn) {
    this.waves = fn;
    return this;
  }
  /** Cut everything off level at height y: the hem of a robe. */
  floor(y, reach = 0.2) {
    this.hem = [y, reach];
    return this;
  }
  /** cells: facets near by [detail 1, detail 2]. On a volume: far false leaves it out of the smallest figure, fine true keeps it for the closest look, big true makes it rounder afar. */
  into(k, { cells = [0.03, 0.0125], tint, dark = 0.6, near = 0.01, ...m } = {}) {
    const mat = { kind: 'paint', snow: 0, rough: 0.62, ...m },
      { d, list } = this,
      cell = [9, ...cells][k.d],
      name = (q) => {
        const { far, fine, big, ...r } = q;
        for (const n in r) if (r[n] === undefined) delete r[n];
        return r;
      };
    const thin = ({ at, r, pts, q }) =>
        !q.cut && (pts ? Math.min(...pts.map((p) => p[3])) < cell * 0.58 : r * Math.min(...(q.scale || [1])) < cell * 0.55),
      clay = [],
      solid = [];
    for (const v of list) {
      const { q } = v;
      if ((q.fine && k.d < 2) || (!k.d && (q.far === false || q.cut))) continue;
      (k.d < 2 && thin(v) ? solid : clay).push(v);
    }
    if (clay.length && k.d) {
      const c = new Flesh(d);
      for (const { at, r, pts, q } of clay) pts ? c.limb(pts, name(q)) : c.ball(at, r, name(q));
      if (this.waves && k.d === 2) c.ripple(this.waves);
      if (this.hem) {
        const [y0, R] = this.hem;
        c.shape((x, y) => y - y0, { bounds: [0, y0 - R, 0, R * 1.8], cut: true, blend: 0.003, color: 0x08080c });
      }
      mould(k, c, { cells: [0, ...cells], tint, dark, near, ...mat });
    }
    for (const { at, r, pts, q } of solid) {
      const own = {
        ...mat,
        color: q.color ?? d.color,
        bone: q.bone ?? q.bones?.[0] ?? d.bone,
        tint: tint && k.d ? (x, y, z) => tint(x, y, z, 1, q.color ?? d.color, 0) : undefined,
      };
      let p = pts && !k.d && pts.length > 3 ? [pts[0], pts[pts.length >> 1], pts[pts.length - 1]] : pts;
      if (p && this.hem && p[0][1] - p[0][3] < this.hem[0]) p = [[p[0][0], this.hem[0], p[0][2], p[0][3]], ...p.slice(1)];
      if (p) k.tube(p, (t) => along(p, t) * 1.06, { ...own, straight: true, seg: q.big ? 22 : k.d ? 11 : 13, caps: !!q.big && !this.hem });
      else k.ball(r, { ...own, tint: undefined, at, rot: q.rot, scale: q.scale, sub: q.big && !k.d && r > 0.045 ? 3 : k.d ? 1 : 2 });
    }
    return this;
  }
}

/** The front of a ball, looking along +z. */
const dome = (k, r, flat, rows, m) =>
  k.lathe(
    Array.from({ length: rows + 1 }, (_, i) => {
      const a = (i / rows) * Math.PI * 0.5;
      return [r * Math.cos(a), r * flat * Math.sin(a)];
    }),
    { ...m, rot: [Math.PI / 2, 0, 0], crease: 3 },
  );
/**
 * An eye that shines a little by itself, under a heavy lid. at: middle of the ball. lid, low: how far the upper and the lower lid come over it, 0..1;
 * slant: how the lids lean (> 0 lifts the outer end); slit: how narrow the pupil is. B.eyes shuts it, B.gaze moves the pupil.
 */
export function eye(
  k,
  B,
  at,
  r,
  {
    color = N.eye,
    glow = 0.2,
    pupil = 0.44,
    turn = 0,
    tip = 0,
    slit = 1,
    flat = 0.72,
    lid = 0.42,
    low = 0.12,
    slant = 0,
    skin = N.ink,
  } = {},
) {
  k.at(at, [tip, turn, 0], () => {
    const q = { kind: 'paint', snow: 0, rough: 0.35, phase: 0.5, bone: B.eyes };
    if (!k.d) {
      k.quad(r * 1.9, r * (1.9 - 0.8 * lid), { ...q, color, glow, at: [0, -r * 0.3 * lid, r * flat * 1.02] });
      return;
    }
    dome(k, r, flat, k.d === 2 ? 4 : 2, { ...q, color, glow, seg: 16 });
    k.at([0, 0, r * flat * 0.9], null, () =>
      dome(k, r * pupil, 0.42, k.d === 2 ? 2 : 1, { ...q, color: 0x07080c, rough: 0.2, bone: B.gaze, seg: 12, scale: [slit, 1, 1] }),
    );
    if (k.d === 2)
      k.quad(r * 0.17, r * 0.17, {
        ...q,
        color: 0xffffff,
        glow: 0.5,
        bone: B.gaze,
        at: [-r * 0.16, r * 0.17, r * flat * 1.33],
        rot: [-0.3, -0.2, 0.6],
      });
    const hood = (amount, up) =>
      k.at(null, [0, 0, slant], () =>
        k.sheet(
          (u, v) => {
            const a = (u - 0.5) * Math.PI * 1.06,
              e = lerp(Math.PI / 2 - amount * 1.62, Math.PI / 2, up ? v : 1 - v),
              R = r * 1.14;
            return [R * Math.cos(e) * Math.sin(a), (up ? 1 : -1) * R * Math.sin(e), R * flat * Math.cos(e) * Math.cos(a) + r * 0.05];
          },
          k.d === 2 ? 10 : 9,
          k.d === 2 ? 4 : 2,
          { ...q, color: skin, rough: 0.5 },
        ),
      );
    if (lid > 0.02) hood(lid, true);
    if (low > 0.02) hood(low, false);
  });
}

/** An eyelid line, a mouth, a moustache: a stroke of the brush laid over a surface. */
export const stroke = (k, pts, r, color, bone, more) => {
  if (k.d)
    k.tube(pts, (t) => r * (0.35 + 0.65 * Math.sin(Math.PI * clamp(0.06 + 0.88 * t))), { ...o(color, bone), seg: 5, steps: 7, ...more });
};

/** A wooden sandal (下駄, geta) under a foot whose sole is at y. */
export function geta(k, bone, at, { l = 0.062, w = 0.028, h = 0.02 } = {}) {
  if (!k.d && h < 0.018) return;
  k.at(at, null, () => {
    const q = { kind: 'wood', color: N.wood, bone, snow: 0, phase: 0.3 };
    k.box(w, h * 0.34, l, { ...q, at: [0, -h * 0.17, 0], bevel: 0.0022 });
    if (k.d) for (const s of [0.24, -0.26]) k.box(w * 0.94, h * 0.7, h * 0.36, { ...q, at: [0, -h * 0.68, s * l], bevel: 0.0014 });
    if (k.d === 2)
      k.mirror(() =>
        k.tube(
          [
            [w * 0.42, 0, -l * 0.12],
            [w * 0.26, 0.012, l * 0.08],
            [0, 0.002, l * 0.3],
          ],
          0.0022,
          { ...o(N.red, bone), seg: 5, steps: 5 },
        ),
      );
  });
}

/** A thin arm or leg of one bone with a hand of three fingers. */
export function arm(k, bone, pts, { color = N.ink, fingers = 3, spread = 0.011, reach = 0.016, dir = [0, -0.4, 1], ...m } = {}) {
  const q = { ...o(color, bone), kind: 'skin', ...m },
    e = pts[pts.length - 1],
    n = Math.hypot(...dir),
    D = dir.map((v) => v / n);
  k.tube(pts, (t) => along(pts, t), { ...q, seg: k.d === 2 ? 8 : 9, steps: k.d === 2 ? 7 : 4, caps: false });
  if (!k.d) return;
  k.ball(e[3] * 1.5, { ...q, at: [e[0] + D[0] * e[3], e[1] + D[1] * e[3], e[2] + D[2] * e[3]], sub: 1 });
  const side = [D[2], 0, -D[0]],
    l = Math.hypot(...side) || 1;
  for (let i = 0; i < fingers; i++) {
    const f = fingers > 1 ? (i / (fingers - 1)) * 2 - 1 : 0,
      s = side.map((v) => (v / l) * f * spread),
      b = (t, up) => [0, 1, 2].map((j) => e[j] + D[j] * (e[3] + reach * t) + s[j] * (0.5 + t * 0.7) + (j === 1 ? up : 0));
    if (k.d === 2) k.tube([b(0.1, 0), b(0.9, 0.003), b(1.5, -0.004)], (t) => e[3] * lerp(0.62, 0.34, t), { ...q, seg: 5, steps: 4 });
  }
}

/** A lantern of paper on a stick or a hook: hangs from `at`. Its light belongs to lights.js. */
export function lamp(k, bone, at, r = 0.03, { h = 1.35, color = 0xffc070, glow = 0.55 } = {}) {
  k.at(at, null, () => {
    const q = { kind: 'paint', snow: 0, phase: 0.2 },
      H = r * h,
      n = k.d === 2 ? 8 : 4;
    k.lathe(
      k.d
        ? Array.from({ length: n + 1 }, (_, i) => {
            const t = i / n;
            return [r * (0.52 + 0.48 * Math.sin(Math.PI * (0.1 + 0.8 * t))), -H * 2 + 0.004 + t * (H * 2 - 0.008)];
          })
        : [
            [r * 0.6, -H * 2],
            [r, -H],
            [r * 0.6, 0],
          ],
      {
        ...q,
        color,
        glow,
        bone,
        seg: 14,
        crease: 3,
        shade: (x, y) => 0.7 + 0.42 * Math.sin(Math.PI * clamp(-y / (H * 2))) - (k.d === 2 ? 0.1 * Math.abs(Math.sin(y * 420)) : 0),
      },
    );
    for (const y of k.d ? [0, -H * 2] : []) k.cyl(r * 0.6, r * 0.6, r * 0.24, { ...o(N.ink, bone), rough: 0.35, seg: 12, at: [0, y, 0] });
    if (k.d)
      k.tube(
        [
          [0, r * 0.1, 0],
          [0, r * 0.75, 0],
        ],
        0.0016,
        { ...o(N.ink, bone), seg: 4, steps: 1 },
      );
  });
}

/** Tongues of flame drawn as the old painters did: a curl with a pointed end. at: root, dir: where it streams, l: length. */
export function flame(k, bone, at, dir, l, { w = 0.36, curl = 0.5, from = N.fire, to = 0xd8321a, turn = 0, phase } = {}) {
  const n = k.d === 2 ? 7 : k.d ? 4 : 2,
    D = Math.hypot(...dir),
    d = dir.map((v) => v / D),
    s = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [d[2] * Math.cos(turn), Math.sin(turn), -d[0] * Math.cos(turn)];
  const c = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]],
    pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      b = curl * l * (0.42 * Math.sin(t * 3.6) * t);
    pts.push([0, 1, 2].map((j) => at[j] + d[j] * l * t + c[j] * b));
  }
  k.tube(pts, (t) => l * w * 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.93 + 0.07), 0.6)), 1.1) + 0.0004, {
    kind: 'flame',
    bone,
    snow: 0,
    seg: k.d === 2 ? 8 : k.d ? 7 : 11,
    straight: true,
    caps: false,
    phase,
    wind: 0,
    tint: (x, y, z) => mixColor(from, to, smoothstep(0.15, 0.95, ((x - at[0]) * d[0] + (y - at[1]) * d[1] + (z - at[2]) * d[2]) / l)),
  });
}

// ---- how they go ------------------------------------------------------------------------------------------------------
/** One foot of a walk, ph in turns: [how far forward -1..1, how high 0..1]. It stands for the first `stand` of the turn and swings through the rest. */
export function foot(ph, stand = 0.56, out = [0, 0]) {
  ph -= Math.floor(ph);
  if (ph < stand) {
    out[0] = 1 - (2 * ph) / stand;
    out[1] = 0;
  } else {
    const u = (ph - stand) / (1 - stand);
    out[0] = -Math.cos(Math.PI * u);
    out[1] = Math.sin(Math.PI * u);
  }
  return out;
}
const F = [0, 0];
/** Swing a leg of one bone: a the widest angle, lift how much shorter it gets in the air. */
export function leg(b, ph, a, lift = 0.35, stand) {
  foot(ph, stand, F);
  b.rx -= a * F[0];
  b.sy *= 1 - lift * F[1];
  return F;
}

/** A hop, ph in turns: { y height 0..1, z how far ahead of an even pace (turns), q squash -1 (flat) .. 1 (long) }. It crouches for the first c of the turn. */
const H = { y: 0, z: 0, q: 0 },
  KEYS = [
    [0, 0.2],
    [0.13, -1],
    [0.27, -0.75],
    [0.42, 0.8],
    [0.7, 0],
    [1, 0.2],
  ];
export function hop(ph, c = 0.42) {
  ph -= Math.floor(ph);
  const u = ph < c ? 0 : (ph - c) / (1 - c);
  H.y = 4 * u * (1 - u);
  H.z = u - ph;
  const t = ph < c ? (ph / c) * 0.42 : 0.42 + u * 0.58;
  let i = 1;
  while (i < KEYS.length - 1 && t > KEYS[i][0]) i++;
  const [a, p] = KEYS[i - 1],
    [b, r] = KEYS[i];
  H.q = lerp(p, r, smoothstep(a, b, t));
  return H;
}
/** Squash and stretch about the ground, the volume stays. */
export const squash = (b, q) => {
  b.sy *= 1 + q;
  const w = 1 / Math.sqrt(Math.max(0.3, 1 + q));
  b.sx *= w;
  b.sz *= w;
};
/** The head and the eyes find what the walker looks at. most: how far the neck turns. */
export function look(head, gaze, f, { most = 1.1, r = 0.012, share = 1 } = {}) {
  const y = clamp(f.yaw * share, -most, most),
    p = clamp(f.pitch, -0.5, 0.6);
  if (head) {
    head.ry += y;
    head.rx -= p * 0.7;
  }
  if (gaze) {
    const left = clamp(f.yaw - y + f.dart, -1, 1);
    gaze.x += r * left * 0.7;
    gaze.y += r * clamp(f.pitch * 0.8 + f.nod, -0.7, 0.7);
  }
}
export { clamp, lerp, smoothstep, TAU, mixColor };
