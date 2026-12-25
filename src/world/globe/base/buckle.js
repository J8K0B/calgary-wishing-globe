import { OF, BRASS, GOLDEN, SILVER, work } from './stuff.js';
import { inSlices, edgeField, fieldTexture, graverField, paper } from './sdf.js';
import { scrollwork } from './tooling.js';
import { READ, SHOW, fitText } from '../../../core/ink.js';
import { possessive } from '../../../../shared/names.js';
import { TAU, clamp, lerp, smoothstep } from '../../../core/random.js';

// The trophy buckle in front: a scalloped rim and a rope of brass round a field of silver, chased with scrolls; two ribbons with whose globe this is, two turquoises,
// and above them, higher than everything, the head of a bull (bull.js).
//
// It is drawn flat, X to the right, Y up, h toward the reader, and bent round the belt; the belly of the base makes it lean back a little.
export const BUCKLE = { y: -5.86, a: 2.86, b: 1.43 };
const N = 2.7, //             between an ellipse and a rectangle
  RR = 10.6,
  TOP = 10.42,
  LOW = 10.95,
  RIM = 0.3; //              how wide rim and rope are together
export const LEAN = -Math.atan((LOW - TOP) / (2 * BUCKLE.b));

/** The outline, walked once at an even pace. Counter-clockwise from the right. */
const WALK = (() => {
  const { a, b } = BUCKLE,
    n = 4800,
    P = [],
    e = (v) => Math.sign(v) * Math.abs(v) ** (2 / N);
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * TAU,
      x = a * e(Math.cos(t)),
      y = b * e(Math.sin(t));
    if (i) s += Math.hypot(x - P[i - 1][0], y - P[i - 1][1]);
    P.push([x, y, s]);
  }
  const m = 1600,
    out = [];
  for (let k = 0, i = 0; k <= m; k++) {
    const at = (k / m) * s;
    while (i < n - 1 && P[i + 1][2] < at) i++;
    const f = (at - P[i][2]) / (P[i + 1][2] - P[i][2]);
    out.push([lerp(P[i][0], P[i + 1][0], f), lerp(P[i][1], P[i + 1][1], f)]);
  }
  return { P: out, m, long: s };
})();
/** A point of the outline (u 0..1), moved inward by d. */
function rim(u, d) {
  const { a, b } = BUCKLE,
    q = clamp(u) * WALK.m,
    i = Math.min(WALK.m - 1, Math.floor(q)),
    [p, r] = [WALK.P[i], WALK.P[i + 1]],
    x = lerp(p[0], r[0], q - i),
    y = lerp(p[1], r[1], q - i),
    nx = (Math.sign(x) * Math.abs(x / a) ** (N - 1)) / a,
    ny = (Math.sign(y) * Math.abs(y / b) ** (N - 1)) / b,
    l = Math.hypot(nx, ny);
  return [x - (nx / l) * d, y - (ny / l) * d];
}
/** How high the silver stands at X, Y: it is hammered out into a shallow dome. */
export function dome(X, Y) {
  const q = Math.abs(X / (BUCKLE.a - RIM)) ** N + Math.abs(Y / (BUCKLE.b - RIM)) ** N;
  return 0.05 + 0.11 * (1 - Math.min(1, q) ** 0.8);
}
/** From the drawing into the world. */
export function onBuckle(X, Y, h) {
  const r = lerp(LOW, TOP, (Y + BUCKLE.b) / (2 * BUCKLE.b)) + h,
    a = X / RR;
  return [Math.sin(a) * r, BUCKLE.y + Y, Math.cos(a) * r];
}
const along = (pts, v) => {
  const q = clamp(v) * (pts.length - 1),
    i = Math.min(pts.length - 2, Math.floor(q));
  return pts[i].map((p, k) => lerp(p, pts[i + 1][k], q - i));
};

// The silver's own picture: one half of it, in texels
const SW = 768,
  SH = 672,
  WIDE = 2.56,
  TALL = (WIDE * SH) / SW;
const onSilver = (X, Y) => [2 + Math.abs(X) / WIDE, 0.5 - Y / TALL];

// The engraving: a row for the name, one for the place, one for the initials on the small buckle (gifts.js)
export const TW = 1024;
const ROWS = { name: [0, 160], place: [160, 128], letters: [288, 160] },
  TH = 448;
/** Where a point of a ribbon (u, v 0..1, v up) lies in the engraving. */
export const onRow = (row, u, v) => [u, (ROWS[row][0] + ROWS[row][1] * (1 - v)) / TH];
export const LETTERS_WIDE = ROWS.letters[1] / TW; // the initials stand in a square in the middle of their row

function ribbon(k, { y, bend, half, long, text, row, tail }) {
  const Y = (X, o) => y + bend * X * X + o,
    lift = (X) => 0.035 - 0.05 * smoothstep(0.8, 1, Math.abs(X) / long) ** 2,
    at = (X, o, h) => onBuckle(X, Y(X, o), dome(X, clamp(Y(X, 0), -1, 1)) + lift(X) + h),
    H = half,
    metal = { kind: OF.metal, color: GOLDEN, rough: 0.24, exact: true, phase: 0 };
  // the tails come out from behind, a step lower, cut like a swallow's
  for (const s of [-1, 1])
    k.sheet(
      (u, v) => {
        const w = v * 2 - 1,
          end = tail - 0.13 * (1 - Math.abs(w)),
          X = s > 0 ? lerp(long - 0.22, long + end, u) : lerp(-long - end, -long + 0.22, u),
          q = Math.abs(X);
        return onBuckle(
          X,
          Y(X, w * H * 0.86) - H * 0.42,
          Math.max(0.02, dome(X, clamp(Y(X, 0) - H * 0.42, -1, 1))) + 0.018 + 0.03 * Math.sin((q - long) * 9),
        );
      },
      6,
      2,
      {
        ...metal,
        rough: 0.32,
        ao: (x) => 0.42 + 0.5 * smoothstep(long - 0.02, long + tail * 0.6, Math.abs(Math.asin(clamp(x / 10.7, -1, 1)) * RR)),
      },
    );
  const edge = [[-H, -0.09], [-H, 0.036], [-H + 0.012, 0.052], [-H + 0.046, 0.054], [-H + 0.06, 0.044], [-H + 0.07, 0.036]]; // prettier-ignore
  for (const s of [-1, 1])
    k.sheet(
      (u, v) => {
        const [o, h] = along(s < 0 ? edge : edge.map(([q, z]) => [-q, z]).reverse(), v);
        return at(lerp(-long, long, u), o, h);
      },
      30,
      edge.length - 1,
      { ...metal, rough: 0.2 },
    );
  k.sheet((u, v) => at(lerp(-long, long, u), lerp(-H + 0.07, H - 0.07, v), 0.036), 30, 2, {
    ...metal,
    rough: 0.27,
    t: (x, _, z, i) => {
      const u = (i % 31) / 30,
        v = Math.floor(i / 31) / 2,
        q = (lerp(-long, long, u) / text + 1) / 2;
      return onRow(row, q, v);
    },
    ao: () => 1,
  });
  for (const s of [-1, 1])
    k.sheet((u, v) => at(s * long, lerp(-H, H, s > 0 ? u : 1 - u), lerp(-0.09, 0.036, v)), 2, 1, { ...metal, ao: () => 0.6 }); // prettier-ignore
}
export const NAME = { y: -0.115, bend: 0.045, half: 0.375, long: 2.14, text: 2.02, row: 'name', tail: 0.26 };
export const PLACE = { y: -0.79, bend: 0.045, half: 0.235, long: 1.62, text: 1.52, row: 'place', tail: 0.24 };
const STONES = [1.84, 0.6, 0.15];

export function buildBuckle(k) {
  const SHELLS = 64,
    COLS = SHELLS * 5,
    swell = (u) => {
      const s = (((u * SHELLS) % 1) + 1) % 1;
      return Math.sqrt(Math.max(0, 1 - (2 * s - 1) ** 2));
    };
  // back and scalloped rim
  const RIB = [[0.12, -0.3], [0, 0], [0.008, 0.045], [0.05, 0.075], [0.11, 0.066], [0.17, 0.048], [0.185, 0.02]]; // prettier-ignore
  k.sheet(
    (u, v) => {
      const [d, h] = along(RIB, v),
        c = swell(u),
        out = smoothstep(0.17, 0, d) * smoothstep(-0.2, 0, h);
      return onBuckle(...rim(u, d + 0.03 * (1 - c) * out), h + (h > 0.03 ? 0.05 * c * smoothstep(0.18, 0.06, d) : 0));
    },
    COLS,
    RIB.length - 1,
    {
      exact: true,
      kind: OF.metal,
      color: SILVER,
      rough: 0.2,
      phase: 0,
      ao: (() => {
        let i = 0;
        return () => {
          const u = (i % (COLS + 1)) / COLS,
            j = Math.floor(i++ / (COLS + 1));
          return [0.12, 0.45, 0.75, 1, 1, 0.6, 0.15][j] * (0.45 + 0.55 * swell(u) ** 0.6);
        };
      })(),
    },
  );
  k.sheet((u, v) => onBuckle(...rim(u, lerp(0.165, 0.335, v)), 0.03), 96, 1, { exact: true, kind: OF.metal, color: SILVER, rough: 0.5, phase: 0, ao: () => 0.12 }); // prettier-ignore
  // the rope
  const R = 0.06;
  k.sheet(
    (u, v) => {
      const f = lerp(-0.25, Math.PI + 0.25, v);
      return onBuckle(...rim(u, 0.243 - Math.cos(f) * R), 0.052 + Math.sin(f) * R);
    },
    132,
    7,
    { exact: true, kind: OF.cord, color: BRASS, rough: 0.24, phase: 0, g: (x, y, z, i) => [((i % 133) / 132) * WALK.long, (Math.floor(i / 133) / 7) * 0.22], ao: () => 1 }, // prettier-ignore
  );
  // the silver
  k.sheet(
    (u, v) => {
      if (v < 0.04) return onBuckle(...rim(u, 0.3), 0.01 + v * 1.0);
      const [x, y] = rim(u, 0.306),
        s = 1 - ((v - 0.04) / 0.96) ** 1.15;
      return onBuckle(x * s, y * s, dome(x * s, y * s));
    },
    96,
    8,
    {
      exact: true,
      kind: OF.metal,
      color: SILVER,
      rough: 0.23,
      phase: 0,
      g: (x, y, z) => [Math.atan2(x, z) * RR, y - BUCKLE.y],
      t: (x, y, z) => onSilver(Math.atan2(x, z) * RR, y - BUCKLE.y),
      ao: () => 1,
    },
  );
  ribbon(k, PLACE);
  ribbon(k, NAME);
  // turquoise in a collar of small beads
  for (const s of [-1, 1]) {
    const [X, Y, r] = STONES;
    k.at(onBuckle(s * X, Y, dome(X, Y)), [LEAN, (s * X) / RR, 0], () => {
      const o = { kind: OF.metal, color: SILVER, rough: 0.22, phase: 0 };
      k.lathe([[r + 0.055, -0.03], [r + 0.05, 0.02], [r + 0.012, 0.03], [r + 0.008, 0.05], [r - 0.012, 0.055], [r - 0.02, 0.03]], { ...o, seg: 30, rot: [Math.PI / 2, 0, 0], ao: (x, y) => (y < 0.032 ? 0.45 : 1) }); // prettier-ignore
      for (let i = 0; i < 16; i++)
        k.ball(0.024, { ...o, sub: 0, at: [Math.cos((i / 16) * TAU) * (r + 0.032), Math.sin((i / 16) * TAU) * (r + 0.032), 0.026] });
      k.ball(1, {
        kind: OF.stone,
        sub: 2,
        phase: 0,
        rough: 0.5,
        at: [0, 0, 0.022],
        scale: [r, r, 0.085],
        ao: (x, y, z) => (z > 0.1 ? 1 : 0.4),
      });
    });
  }
}

/** "Riley’s" and under it "Saddledome · 2027". */
export const plaqueText = (name) => [possessive(name), 'Saddledome · 2027'];
/** For the small buckle: R, W·J, ÐQ */
export function initials(name) {
  const parts = name.split(/[\s’'ʼ‐‑·・-]+/u).filter(Boolean),
    seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null,
    first = (p) => (seg ? [...seg.segment(p)][0].segment : [...p][0]);
  return parts.slice(0, 3).map(first).join('').toLocaleUpperCase('en');
}

/** The engraver. */
export function buildEngraving(ctx) {
  const u = work.uText.value;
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
  work.tText.value = blank();
  work.tWork.value = blank();
  u.y = (2 * NAME.text) / TW;

  function engrave() {
    if (!name) return;
    const c = paper(TW, TH),
      [whose, what] = plaqueText(name);
    c.fillStyle = c.strokeStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.lineJoin = 'round';
    const put = (line, [top, high], wide, tall, face, weight, bold) => {
      let size = fitText(c, line, wide, tall * 1.25, face, weight),
        m = c.measureText(line);
      const need = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      if (need > tall) {
        size = fitText(c, line, wide, (size * tall) / need, face, weight); // accents above, tails below: all of it has to stay on the ribbon
        m = c.measureText(line);
      }
      const y = top + high / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      c.fillText(line, TW / 2, y);
      c.lineWidth = Math.max(1.2, size * bold);
      c.strokeText(line, TW / 2, y); // a graver cannot cut a hairline: give the thin strokes some width
    };
    put(whose, ROWS.name, TW * 0.95, ROWS.name[1] * 0.84, SHOW, 400, 0.022);
    put(what, ROWS.place, TW * 0.95, ROWS.place[1] * 0.8, READ, 700, 0.03);
    put(initials(name), ROWS.letters, ROWS.letters[1] * 0.81, ROWS.letters[1] * 0.72, SHOW, 400, 0.03);
    const px = c.getImageData(0, 0, TW, TH).data,
      ink = new Float32Array(TW * TH).map((_, i) => px[i * 4 + 3] / 255),
      d = graverField(ink, TW, TH),
      out = new Float32Array(TW * TH * 2).map((_, i) => (i & 1 ? ink : d)[i >> 1]);
    work.tText.value.dispose();
    work.tText.value = fieldTexture(out, TW, TH, 2);
  }
  return {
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
    /** All of it at once: for pictures. */
    now() {
      if (next) name = next;
      next = null;
      engrave();
      cut = target = u.x = 1;
    },
    /** The scrolls on the silver: slow work, done while the glass is still frosted. */
    async chase(pause) {
      const cover = scrollwork(SW, SH, SW / WIDE);
      await pause();
      const d = await inSlices(edgeField(cover, SW, SH, 40), pause),
        out = new Float32Array(SW * SH * 2);
      for (let i = 0; i < SW * SH; i++) {
        out[i * 2] = d[i];
        out[i * 2 + 1] = cover[i];
      }
      await pause();
      work.tWork.value.dispose();
      work.tWork.value = fieldTexture(out, SW, SH, 2);
    },
    /** A light runs over the letters. */
    glint() {
      glint = -0.25;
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
    },
    dispose() {
      work.tText.value.dispose();
      work.tWork.value.dispose();
    },
  };
}
