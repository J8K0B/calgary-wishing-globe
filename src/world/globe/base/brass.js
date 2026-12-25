import { Mesh, Group } from 'three';
import { RoomKit, SUB } from './roomkit.js';
import { bodyAt } from './profile.js';
import { text, madeOf } from './things.js';
import { fieldTexture, paper } from './sdf.js';
import { READ, fitText } from '../../../core/ink.js';
import { possessive } from '../../../../shared/names.js';
import { TAU, clamp, smoothstep, lerp } from '../../../core/random.js';

// The brass: a name plate that follows the curve of the body, held by the heads of four screws in its notched corners,
// and at the back a butterfly key on a chrysanthemum washer (菊座, kikuza).
export const PLATE = { y: -5.72, a: 2.65, b: 0.58 }; // centre height, half width along the curve, half height
const NOTCH = 0.15,
  FIELD = 0.155,
  UP = 0.085; // radius of the notched corners, inset and height of the engraved field
const top = bodyAt(PLATE.y + PLATE.b).r + 0.004,
  low = bodyAt(PLATE.y - PLATE.b).r + 0.004,
  lean = (low - top) / (2 * PLATE.b);
/** Radius of the plate's back at height y. It touches the hollow body along its upper and lower edge, so it leans back a little toward the reader. */
const back = (y) => lerp(low, top, (y - (PLATE.y - PLATE.b)) / (2 * PLATE.b));
const onPlate = (X, y, h) => {
  const r = back(y) + h,
    a = X / 10.25;
  return [Math.sin(a) * r, y - h * 0, Math.cos(a) * r];
};

/** Outline inset by d: straight sides, concave quarter circles at the corners. Counter-clockwise, always the same number of points. */
function outline(d) {
  const { a, b } = PLATE,
    R = NOTCH + d,
    s = Math.sqrt(R * R - d * d),
    pts = [];
  const line = (x0, y0, x1, y1, n) => {
    for (let i = 0; i < n; i++) pts.push([lerp(x0, x1, i / n), lerp(y0, y1, i / n)]);
  };
  const notch = (sx, sy, flip) => {
    for (let i = 0; i < 7; i++) {
      const t = i / 7,
        k = flip ? 1 - t : t,
        g = lerp(Math.atan2(d, s), Math.atan2(s, d), k);
      pts.push([sx * (a - Math.cos(g) * R), sy * (b - Math.sin(g) * R)]);
    }
  };
  line(-(a - s), -(b - d), a - s, -(b - d), 28);
  notch(1, -1, false);
  line(a - d, -(b - s), a - d, b - s, 3);
  notch(1, 1, true);
  line(a - s, b - d, -(a - s), b - d, 28);
  notch(-1, 1, false);
  line(-(a - d), b - s, -(a - d), -(b - s), 3);
  notch(-1, -1, true);
  return pts;
}
function plate(k) {
  // inset, height
  const RINGS = [
    [0, 0],
    [0, 0.088],
    [0.032, 0.122],
    [0.108, 0.122],
    [0.124, 0.106],
    [0.132, 0.066],
    [FIELD, 0.066],
    [FIELD, UP],
  ];
  const raw = { p: [], n: [], g: [], i: [] },
    ao = [],
    uv = [];
  const out = outline(0).map((q, i, all) => {
    const a = all[(i + all.length - 1) % all.length],
      b = all[(i + 1) % all.length],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy);
    return [dy / l, -dx / l];
  });
  const put = (X, y, h, nx, ny, nh, shade, t = null) => {
    const a = X / 10.25,
      l = Math.hypot(1, lean);
    raw.p.push(...onPlate(X, PLATE.y + y, h));
    const nr = nh / l,
      up = ny - (nh * lean) / l;
    raw.n.push(Math.sin(a) * nr + Math.cos(a) * nx, up, Math.cos(a) * nr - Math.sin(a) * nx);
    raw.g.push(X, y);
    ao.push(shade);
    uv.push(t);
    return raw.p.length / 3 - 1;
  };
  for (let r = 0; r < RINGS.length - 1; r++) {
    // each band has its own normals, so the bevels stay crisp
    const [d0, h0] = RINGS[r],
      [d1, h1] = RINGS[r + 1],
      l = Math.hypot(d1 - d0, h1 - h0),
      nh = (d1 - d0) / l,
      no = (h1 - h0) / l,
      A = outline(d0),
      B = outline(d1),
      n = A.length,
      first = raw.p.length / 3;
    const sh = r === 0 ? 0.55 : r >= 4 ? 0.42 : 1;
    for (let i = 0; i < n; i++) {
      put(...A[i], h0, out[i][0] * no, out[i][1] * no, nh, sh);
      put(...B[i], h1, out[i][0] * no, out[i][1] * no, nh, sh);
    }
    for (let i = 0; i < n; i++) {
      const a = first + i * 2,
        b = first + ((i + 1) % n) * 2;
      raw.i.push(a, b, b + 1, a, b + 1, a + 1);
    }
  }
  // the field: columns across the inner outline
  const F = outline(FIELD),
    w = PLATE.a - FIELD,
    h = PLATE.b - FIELD,
    cols = [];
  for (let i = 0; i < F.length; i++) if (F[i][1] < -0.02) cols.push(F[i]);
  cols.sort((p, q) => p[0] - q[0]);
  const ids = cols.map(([X, y]) =>
    [-1, -0.8, 0.8, 1].map((s) =>
      put(X, y * -s, UP, 0, 0, 1, Math.abs(s) === 1 || Math.abs(X) > w - 0.02 ? 0.62 : 1, [
        (X / w) * 0.5 + 0.5,
        ((y * -s) / h) * 0.5 + 0.5,
      ]),
    ),
  );
  for (let i = 0; i < ids.length - 1; i++)
    for (let j = 0; j < 3; j++) {
      const [a, b, c, d] = [ids[i][j], ids[i + 1][j], ids[i][j + 1], ids[i + 1][j + 1]];
      raw.i.push(a, b, d, a, d, c);
    }
  let n = 0;
  k.emit(raw, { kind: SUB.brass, rough: 0.3, phase: 0.2, ao: () => ao[n++], t: (x, y, z, i) => uv[i] });
}
/** A slotted screw head, seen from +z, slot along x: two halves of a dome with a cut between them. */
function screw(k, R, H) {
  const raw = { p: [], n: [], g: [], i: [] },
    ao = [],
    s = R * 0.13,
    dome = (r) => H * (0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - (r / R) ** 2)));
  const row = (y, h, n, sh, half = Math.sqrt(Math.max(1e-6, R * R - y * y))) => {
    for (let i = 0; i <= 12; i++) {
      const x = (i / 6 - 1) * half,
        r = Math.hypot(x, y),
        z = h ?? dome(Math.min(r, R * 0.995));
      raw.p.push(x, y, z);
      const g = h == null ? (0.38 * H * r) / (R * R * Math.sqrt(Math.max(0.12, 1 - (r / R) ** 2))) : 0;
      const q = n || [(g * x) / (r || 1), (g * y) / (r || 1), 1],
        l = Math.hypot(...q);
      raw.n.push(q[0] / l, q[1] / l, q[2] / l);
      raw.g.push(x, y);
      ao.push(sh);
    }
  };
  const strip = (rows) => {
    const b = raw.p.length / 3;
    rows.forEach((r) => row(...r));
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < 12; i++) {
        const a = b + j * 13 + i;
        raw.i.push(a, a + 1, a + 14, a, a + 14, a + 13);
      }
  };
  const Y = [0.995, 0.9, 0.7, 0.45, 0.2].map((q) => s + (R - s) * q);
  strip([...Y.map((y) => [-y, null, null, 1]), [-s, null, null, 1]]);
  strip(
    [
      [-s, null, null, 0.5],
      [-s, H * 0.42, [0, 1, 0], 0.12],
    ].map((r, i) => (i ? r : [-s, H * 0.98, [0, 1, 0], 0.5])),
  );
  strip([
    [-s, H * 0.42, [0, 0, 1], 0.1],
    [s, H * 0.42, [0, 0, 1], 0.1],
  ]);
  strip([
    [s, H * 0.42, [0, -1, 0], 0.12],
    [s, H * 0.98, [0, -1, 0], 0.5],
  ]);
  strip([
    [s, null, null, 1],
    ...Y.slice()
      .reverse()
      .map((y) => [y, null, null, 1]),
  ]);
  let n = 0;
  k.emit(raw, { kind: SUB.brass, rough: 0.26, ao: () => ao[n++] });
  k.lathe(
    [
      [R, -H],
      [R, H * 0.62],
    ],
    { seg: 24, rot: [Math.PI / 2, 0, 0], kind: SUB.brass, rough: 0.28, ao: () => 0.6 },
  );
}
export const KEY_AT = [0, PLATE.y, -bodyAt(PLATE.y).r];
/** Local space: +z out of the lacquer. */
function washer(k) {
  const N = 16,
    R = 0.6;
  k.sheet(
    (u, v) => {
      // sixteen petals, each a small dome
      const a = u * TAU,
        p = Math.abs(Math.cos(a * N * 0.5)),
        rim = R * (0.93 + 0.07 * p),
        w = 1 - v,
        r = lerp(0.24, rim, w),
        e = smoothstep(1, 0.72, w) * smoothstep(0, 0.2, w);
      return [Math.cos(a) * r, Math.sin(a) * r, 0.02 + 0.055 * (0.35 + 0.65 * Math.sqrt(p)) * Math.sqrt(Math.max(0, e)) + 0.03];
    },
    128,
    7,
    {
      exact: true,
      kind: SUB.brass,
      rough: 0.3,
      ao: (x, y) => {
        const a = Math.atan2(y, x),
          p = Math.abs(Math.cos(a * N * 0.5));
        return 0.35 + 0.65 * Math.min(1, p * 1.8);
      },
    },
  );
  k.lathe(
    [
      [R * 1.0, -0.12],
      [R * 1.0, 0.03],
      [R * 0.9, 0.05],
    ],
    { seg: 48, rot: [Math.PI / 2, 0, 0], kind: SUB.brass, rough: 0.34, ao: () => 0.5 },
  );
  k.lathe(
    [
      [0.29, 0.03],
      [0.29, 0.1],
      [0.265, 0.125],
      [0.2, 0.13],
      [0.17, 0.11],
    ],
    { seg: 32, rot: [Math.PI / 2, 0, 0], kind: SUB.brass, rough: 0.24 },
  );
}
function butterfly(k) {
  k.lathe(
    [
      [0.125, -0.06],
      [0.125, 0.24],
      [0.165, 0.27],
      [0.2, 0.31],
      [0.2, 0.36],
      [0.16, 0.4],
      [0.15, 0.46],
      [0.11, 0.5],
    ],
    { seg: 24, rot: [Math.PI / 2, 0, 0], kind: SUB.brass, rough: 0.24, ao: (x, y) => smoothstep(-0.05, 0.25, y) * 0.6 + 0.4 },
  );
  const wing = (a) => 0.235 + 0.72 * Math.abs(Math.cos(a)) ** 1.75 * (1 - 0.06 * Math.sin(a)),
    at = 0.66,
    pts = [],
    hole = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU,
      r = wing(a);
    pts.push([Math.cos(a) * r, Math.sin(a) * r * (Math.sin(a) > 0 ? 0.98 : 0.9)]);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU,
      r = 0.175 * (1 + 0.28 * Math.cos(a));
    hole.push([0.55 + Math.cos(a) * r, 0.015 + Math.sin(a) * r * 0.95]);
  }
  const holes = [hole, hole.map(([x, y]) => [-x, y])];
  k.at([0, 0, at], [Math.PI / 2, 0, 0], () => {
    // the plate of the wings holds the shaft in its plane
    const o = { kind: SUB.brass, rough: 0.27, smooth: true, ao: (x, y) => 0.55 + 0.45 * smoothstep(0.1, 0.35, Math.hypot(x, y)) };
    k.extrude(pts, 0.15, { ...o, holes, bevel: 0.045 });
  });
  k.ball(0.13, { at: [0, 0, 0.93], kind: SUB.brass, rough: 0.22, scale: [1, 1, 0.8] });
}

/** How far each texel lies from the edge of the letters, in texels, positive inside. The edge is drawn as fine straight pieces between the texels, where the ink covers one half: measured to those,
 *  the two walls of a slanted stroke are flat. (Counted from texel to texel they come out ribbed like a screw.) cover: 0..1 per texel. */
export function groove(cover, w, h) {
  const n = w * h,
    ink = cover.slice(),
    piece = [],
    near = new Int32Array(n).fill(-1),
    FAR = 8,
    d = new Float32Array(n);
  // softened a little, or the edge would show the grid it was painted on; any more, and letters that nearly touch would run together
  for (const s of [1, w]) {
    const was = ink.slice();
    for (let i = s; i < n - s; i++) ink[i] = was[i] * 0.8 + (was[i - s] + was[i + s]) * 0.1;
  }
  for (let i = 0; i < n; i++) d[i] = ink[i] > 0.5 ? 1e6 : FAR * FAR; // squared until the end. Out on the plain brass nobody asks how far it is: the search stops soon
  const even = (v) => Math.log((v + 1e-3) / (1.001 - v)); // soft ink rises like an S: pulled straight, it crosses one half exactly where the edge is, and not a little to and fro along a slanted stroke
  const ask = (i, x, y, s) => {
    if (s < 0 || s === near[i]) return;
    const a = piece[s + 2],
      b = piece[s + 3],
      u = x - piece[s],
      v = y - piece[s + 1],
      t = clamp((u * a + v * b) / (a * a + b * b || 1)),
      q = (u - a * t) ** 2 + (v - b * t) ** 2;
    if (q < d[i]) {
      d[i] = q;
      near[i] = s;
    }
  };
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x,
        A = ink[i] > 0.5,
        B = ink[i + 1] > 0.5,
        C = ink[i + w + 1] > 0.5,
        E = ink[i + w] > 0.5;
      if (A === B && B === C && C === E) continue;
      const a = even(ink[i]),
        b = even(ink[i + 1]),
        c = even(ink[i + w + 1]),
        e = even(ink[i + w]),
        P = [];
      if (A !== B) P.push(x + a / (a - b), y);
      if (B !== C) P.push(x + 1, y + b / (b - c));
      if (E !== C) P.push(x + e / (e - c), y + 1);
      if (A !== E) P.push(x, y + a / (a - e));
      for (let k = 0; k < P.length; k += 4) {
        const s = piece.push(P[k], P[k + 1], P[k + 2] - P[k], P[k + 3] - P[k + 1]) - 4;
        ask(i, x, y, s);
        ask(i + 1, x + 1, y, s);
        ask(i + w, x, y + 1, s);
        ask(i + w + 1, x + 1, y + 1, s);
      }
    }
  // the news of the nearest piece travels over the sheet: down and back up, along every row both ways
  for (const m of [1, -1])
    for (let r = 0; r < h; r++) {
      const y = m > 0 ? r : h - 1 - r,
        o = y * w,
        from = r ? o - m * w : -1;
      for (let x = 0; x < w; x++) {
        const i = o + x;
        if (from >= 0) {
          ask(i, x, y, near[from + x]);
          if (x) ask(i, x, y, near[from + x - 1]);
          if (x < w - 1) ask(i, x, y, near[from + x + 1]);
        }
        if (x) ask(i, x, y, near[i - 1]);
      }
      for (let x = w - 2; x >= 0; x--) ask(o + x, x, y, near[o + x + 1]);
    }
  for (let i = 0; i < n; i++) d[i] = Math.sqrt(d[i]) * (ink[i] > 0.5 ? 1 : -1);
  const was = d.slice(); // the shader reads this through a spline, which lowers a narrow ridge of metal between two cuts until they meet: it gets that height beforehand
  for (let i = w; i < n - w; i++) if (was[i] < 0) d[i] -= Math.max(0, was[i - 1] + was[i + 1] + was[i - w] + was[i + w] - 4 * was[i]) / 6;
  return d;
}

export const plaqueText = (name) => `${possessive(name)} Fuji · 2027`;

export function buildBrass(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'brass' });
  plate(k);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const X = sx * (PLATE.a - 0.012),
        y = PLATE.y + sy * (PLATE.b - 0.012),
        p = onPlate(X, y, 0.118),
        turn = [0.4, -0.9, 1.2, 0.15][sx + 1 + (sy + 1) / 2]; // nobody lines up the slots by hand
      k.at(p, [-lean * 0.9, X / 10.25, 0], () => k.at([0, 0, 0], [0, 0, turn], () => screw(k, 0.165, 0.055)));
    }
  k.at(KEY_AT, [0, Math.PI, 0], () => washer(k));
  const still = new Mesh(k.build(), material);
  still.name = 'brass';
  const kk = new RoomKit({ detail: 2, name: 'key' });
  butterfly(kk);
  // the wings are pillowed by years of thumbs
  {
    const { p, n } = kk.v;
    for (let i = 0; i < p.length; i += 3)
      if (Math.abs(n[i + 1]) > 0.95 && Math.abs(p[i]) > 0.16) {
        const x = (p[i] - Math.sign(p[i]) * 0.55) * 0.5,
          z = (p[i + 2] - 0.66) * 0.8,
          l = Math.hypot(x, n[i + 1], z);
        n[i] = x / l;
        n[i + 1] /= l;
        n[i + 2] = z / l;
      }
  }
  const key = new Mesh(kk.build(), material);
  key.name = 'key';
  madeOf(material, still, key);
  const holder = new Group();
  holder.position.set(...KEY_AT);
  holder.rotation.y = Math.PI;
  holder.add(key);
  const REST = 1.13; // resting aslant, so that its wings can be read from beside and behind
  key.rotation.z = REST;
  ctx.room.add(still, holder);

  // ---- the engraving
  const W = 1024,
    H = Math.round((W * (PLATE.b - FIELD)) / (PLATE.a - FIELD)),
    u = text.uText.value;
  u.y = (2 * (PLATE.a - FIELD)) / W;
  let name = null,
    next = null,
    cut = 0,
    target = 0,
    glint = -1;
  const blank = () => {
    const d = new Float32Array(4 * 4 * 2);
    for (let i = 0; i < 16; i++) d[i * 2] = -20;
    return fieldTexture(d, 4, 4, 2);
  };
  text.tText.value = blank();
  function engrave() {
    if (!name) return;
    const c = paper(W, H),
      line = plaqueText(name);
    c.fillStyle = c.strokeStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    const size = fitText(c, line, W * 0.945, H * 0.74, READ, 600);
    const m = c.measureText(line),
      y = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    c.fillText(line, W / 2, y);
    c.lineWidth = Math.max(1.2, size * 0.026);
    c.strokeText(line, W / 2, y); // a graver cannot cut a hairline: give the thin strokes some width
    const px = c.getImageData(0, 0, W, H).data,
      ink = new Float32Array(W * H).map((_, i) => px[i * 4 + 3] / 255),
      d = groove(ink, W, H),
      out = new Float32Array(W * H * 2).map((_, i) => (i & 1 ? ink : d)[i >> 1]);
    text.tText.value.dispose();
    text.tText.value = fieldTexture(out, W, H, 2);
  }
  // ---- the key
  let job = null,
    turn = REST,
    shown = REST,
    clock = 0,
    phase = 'rest',
    stroke = -1,
    done = null;
  const TURNS = 3,
    STROKES = TURNS * 2,
    STROKE = 0.55,
    TUNE = 46;
  return {
    still,
    key,
    holder,
    /** Engrave a name. A name already there is polished away first. */
    name(n) {
      if (!n || n === (next ?? name)) return;
      glint = -1;
      if (name && cut > 0) {
        next = n;
        target = 0;
      } else {
        name = n;
        engrave();
        cut = 0;
        target = 1;
      }
    },
    repaint: engrave,
    /** A light runs over the letters. */
    glint() {
      glint = -0.25;
    },
    get playing() {
      return phase === 'run';
    },
    /** Six half turns of the hand, then the spring runs down while the music box plays. Resolves when the key is still again. */
    wind() {
      // a little more spring
      if (job) {
        if (phase === 'run') {
          clock = Math.max(0, clock - 8);
          ctx.audio.play('key.wind', { at: KEY_AT, rate: 1.15 });
        }
        return job;
      }
      phase = 'wind';
      clock = 0;
      stroke = -1;
      job = new Promise((r) => {
        done = r;
      });
      return job;
    },
    update(dt) {
      if (cut < target) cut = Math.min(target, cut + dt / (ctx.calm ? 0.8 : 1.9));
      else if (cut > target) {
        cut = Math.max(target, cut - dt / 0.7);
        if (cut === 0 && next) {
          name = next;
          next = null;
          engrave();
          target = 1;
        }
      }
      u.x = cut;
      if (cut > 0 && cut < 1) {
        u.z = cut;
        u.w = 0.9;
      } else if (glint > -1) {
        glint += dt * 0.95;
        u.z = glint;
        u.w = 1;
        if (glint > 1.3) glint = -1;
      } else u.w = 0;
      if (phase === 'rest') return;
      clock += dt;
      if (phase === 'wind') {
        const s = Math.floor(clock / STROKE);
        if (s >= STROKES) {
          phase = 'run';
          clock = 0;
          turn = REST - TURNS * TAU;
          ctx.audio.play('musicbox.tune', { at: KEY_AT });
        } else {
          if (s !== stroke) {
            stroke = s;
            ctx.audio.play('key.wind', { at: KEY_AT, rate: 1 + s * 0.03 });
          }
          const f = clamp((clock / STROKE - s) / 0.74),
            e = f * f * (3 - 2 * f),
            teeth = 9; // the pawl drops into nine teeth per half turn
          turn = REST - (s + lerp(e, Math.floor(e * teeth) / teeth, 0.35)) * Math.PI;
        }
      }
      if (phase === 'run') {
        const f = clamp(clock / TUNE),
          e = 1 - (1 - f) ** 1.45;
        turn = REST - TURNS * TAU * (1 - e) + Math.sin(clock * 9.2) * 0.006 * (1 - f);
        if (f >= 1) {
          phase = 'rest';
          turn = REST;
          const r = done;
          job = done = null;
          r?.();
        }
      }
      shown += (turn - shown) * (1 - Math.exp(-dt * (phase === 'wind' ? 38 : 9)));
      if (phase === 'rest') shown = turn;
      key.rotation.z = shown;
    },
    dispose() {
      still.geometry.dispose();
      key.geometry.dispose();
      still.removeFromParent();
      holder.removeFromParent();
      text.tText.value.dispose();
    },
  };
}
