import { canvas, pen, toCanvas } from './burn.js';
import { C, L, O, P, R, S, all, star5 } from './cuts.js';
import { work } from './work.js';

// The saddler's part of the Brand Book: hides for the stylesheet (--hide, --hide-tan), the carved cover and the brass button on its strap.
const { sin, cos, PI, round, max, min } = Math;
const TAU = PI * 2;
let ready = null;
/** Tiles of leather, made once and handed to the stylesheet. Until they are there everything has its plain colour. */
export function hides() {
  return (ready ??= Promise.all(
    ['saddle', 'tan'].map(async (tone) => {
      const c = toCanvas(await work({ kind: 'hide', tone, k: 2 }), 512),
        b = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.9));
      if (b) document.documentElement.style.setProperty(tone === 'tan' ? '--hide-tan' : '--hide', `url("${URL.createObjectURL(b)}")`);
    }),
  ));
}
export const concho = async (S) => toCanvas(await work({ kind: 'concho', S }), S);

/** The carving of the cover, w x h pixels: a border like a rope, the title on smooth ground, the Dome in a ring of flowers, and the owner's name in gold. */
export async function cover(w, h, { name = '' } = {}) {
  const U = w / 100, // everything is drawn on a sheet 100 wide
    HH = h / U,
    sheet = () => {
      const c = pen(canvas(w, h));
      c.scale(U, U);
      c.lineCap = c.lineJoin = 'round';
      return c;
    },
    up = sheet(),
    cut = sheet(),
    mat = sheet(),
    gold = sheet();
  const draw = (c, shape, how = 'fill', lw = 1) => {
      c.beginPath();
      shape(c);
      c.lineWidth = lw;
      c[how]();
    },
    rub = (c, shape, grow) => {
      c.globalCompositeOperation = 'destination-out';
      draw(c, shape);
      if (grow) draw(c, shape, 'stroke', grow * 2);
      c.globalCompositeOperation = 'source-over';
    };
  let height = 1;
  /** A raised form: freed all round, with the cut of the knife along its edge. */
  const form = (shape, gap = 0.7, knife = 0.55) => {
    rub(up, shape, gap);
    rub(cut, shape, gap);
    up.globalAlpha = height;
    draw(up, shape);
    up.globalAlpha = 1;
    rub(mat, shape, gap * 0.9);
    draw(cut, shape, 'stroke', knife);
  };
  const vein = (shape, lw = 0.6) => draw(cut, shape, 'stroke', lw);
  const at = (x, y, turn, sx, sy, fn) => {
    for (const c of [up, cut, mat]) {
      c.save();
      c.translate(x, y);
      c.rotate(turn);
      c.scale(sx, sy);
    }
    fn();
    for (const c of [up, cut, mat]) c.restore();
  };

  // ---- the ground, and the rope that runs round it
  const e = 4.2,
    band = 6.4,
    a = e + band + 2.4;
  draw(mat, R(a, a, 100 - 2 * a, HH - 2 * a, 5));
  height = 0.8;
  const lay = (x0, y0, x1, y1) => {
    const n = round(max(Math.abs(x1 - x0), Math.abs(y1 - y0)) / 4.7),
      t = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      at(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, t, 1, 1, () =>
        form(S([-3.6, 2.3], [-1.6, 2.6], [1.4, 0.4], [3.6, -2.3], [1.6, -2.6], [-1.4, -0.4]), 0.36),
      );
    }
  };
  const m = e + band / 2;
  lay(m + 5, m, 95 - m, m);
  lay(100 - m, m + 5, 100 - m, HH - m - 5);
  lay(95 - m, HH - m, m + 5, HH - m);
  lay(m, HH - m - 5, m, m + 5);
  height = 1;
  for (const [x, y] of [
    [m, m],
    [100 - m, m],
    [100 - m, HH - m],
    [m, HH - m],
  ]) {
    form(O(x, y, 3.9), 0.6);
    vein(O(x, y, 2.4), 0.5);
    vein(star5(x, y, 2.1), 0.45);
  }
  for (const q of [e - 1.2, e + band + 0.8]) vein(R(q, q, 100 - 2 * q, HH - 2 * q, 3), 0.62);

  // ---- flowers and leaves
  const leaf = (x, y, t, s, bend = 1) =>
    at(x, y, t, s, s * bend, () => {
      form(S([0, 0, 1], [0.14, -0.17], [0.3, -0.13], [0.42, -0.27], [0.6, -0.18], [0.72, -0.26], [0.84, -0.1], [1.04, 0.1, 1], [0.8, 0.12], [0.68, 0.24], [0.52, 0.14], [0.36, 0.25], [0.22, 0.11]), 0.7 / s, 1 / s); // prettier-ignore
      vein(C([0.04, 0], [0.4, -0.05], [0.94, 0.08]), 0.7 / s);
      for (const k of [0.26, 0.46, 0.66]) (vein(C([k, -0.03], [k + 0.1, -0.12]), 0.5 / s), vein(C([k, -0.03], [k + 0.12, 0.09]), 0.5 / s));
    });
  const rose = (x, y, r, turn = 0) =>
    at(x, y, turn, r, r, () => {
      const petal = (i, n, q, k) => {
        const t = (i / n) * TAU,
          c0 = cos(t),
          s0 = sin(t),
          p = (u, v) => [c0 * u - s0 * v, s0 * u + c0 * v];
        form(S(p(0.2 * k, 0), p(0.42 * k, -0.36 * q), p(0.8 * k, -0.44 * q), p(1.0 * k, -0.2 * q), p(0.9 * k, 0), p(1.0 * k, 0.2 * q), p(0.8 * k, 0.44 * q), p(0.42 * k, 0.36 * q)), 0.5 / r, 0.8 / r); // prettier-ignore
        for (const v of [-0.16, 0, 0.16]) vein(C(p(0.42 * k, v * 0.6 * q), p(0.74 * k, v * q)), 0.45 / r);
      };
      for (let i = 0; i < 5; i++) petal(i, 5, 1, 1);
      for (let i = 0; i < 5; i++) petal(i + 0.5, 5, 0.72, 0.62);
      form(O(0, 0, 0.2), 0.5 / r, 0.7 / r);
      vein(O(0, 0, 0.1), 0.5 / r);
    });
  const mid = HH * 0.5 + 6,
    ring = 27,
    panelLow = a + 38.5,
    plateTop = HH - a - 17.5;
  const both = (fn) => {
    fn();
    for (const c of [up, cut, mat]) {
      c.save();
      c.translate(100, 0);
      c.scale(-1, 1);
    }
    fn();
    for (const c of [up, cut, mat]) c.restore();
  };
  /** A flower with leaves all round it: [angle, length, 1 or -1 for the side its tip swings to]. */
  const bunch = (x, y, r, leaves) => {
    for (const [t, s, k = 1] of leaves) leaf(x + cos(t) * r * 0.62, y + sin(t) * r * 0.62, t, s, k);
    rose(x, y, r, x);
  };
  const curl = (x, y, s, way = 1) => {
    form(
      L(
        Array.from({ length: 9 }, (_, i) => {
          const t = i / 8,
            q = s * (1 - t * 0.8);
          return [x + cos(t * 5.2 * way) * q * way, y - sin(t * 5.2) * q, 0.95 - t * 0.35];
        }),
      ),
      0.5,
    );
  };
  // above the ring and below it, and what is left at its sides
  const above = (panelLow + mid - ring) / 2,
    below = (plateTop + mid + ring) / 2,
    room = mid - ring - panelLow; // little on a small cover, much on a tall one
  const tall = room > 14;
  both(() => {
    if (tall) {
      bunch(31, above, min(8.6, room * 0.36), [[-2.5, 12, -1], [2.7, 13], [-1.2, 9], [-0.4, 11], [0.5, 12, -1], [1.35, 9], [1.95, 11, -1]]); // prettier-ignore
      bunch(31, below, min(8.6, room * 0.36), [[-2.6, 13, -1], [2.5, 12], [-1.35, 9], [-0.5, 12], [0.4, 11, -1], [1.2, 9], [-1.95, 11]]); // prettier-ignore
      leaf(17, mid - 1, -1.75, 13, -1);
      leaf(17, mid + 1, 1.75, 13);
      curl(19.5, mid - 19, 3.2);
      curl(19.5, mid + 21, 3.2);
    } else {
      bunch(23.4, mid - ring * 0.93, 7.2, [[-0.42, 12, -1], [1.75, 13, -1], [2.5, 7], [-2.4, 7, -1], [-1.4, 5]]); // prettier-ignore
      bunch(23.4, mid + ring * 0.93, 7.2, [[0.42, 12], [-1.75, 13], [-2.5, 7, -1], [2.4, 7], [1.4, 5, -1]]); // prettier-ignore
      leaf(18.6, mid, -1.62, 10, -1);
      leaf(18.6, mid, 1.62, 10);
    }
  });
  if (tall) {
    rose(50, above, min(6, room * 0.25));
    rose(50, below, min(6, room * 0.25), 0.6);
  }

  // ---- the ring with the Dome in it
  rub(mat, O(50, mid, ring + 1), 0.4);
  height = 0.7;
  const beads = round(ring * 1.55);
  for (let i = 0; i < beads; i++) {
    const t = (i / beads) * TAU;
    at(50 + cos(t) * ring, mid + sin(t) * ring, t + PI / 2, 1, 1, () =>
      form(S([-2.4, 1.5], [-1, 1.7], [1, 0.3], [2.4, -1.5], [1, -1.7], [-1, -0.3]), 0.3),
    );
  }
  for (const q of [-2.7, 2.7]) vein(O(50, mid, ring + q), 0.6);
  height = 1;
  const D = ring * 0.76,
    y0 = mid + ring * 0.3,
    rim = (t) => y0 - D * (0.34 + 0.27 * t * t),
    far = (t) => y0 - D * (0.62 + 0.03 * t * t),
    run = (f, p, q, n = 14) => Array.from({ length: n + 1 }, (_, i) => [50 + (p + ((q - p) * i) / n) * D, f(p + ((q - p) * i) / n)]);
  form(P(...run(rim, -1, 1), [50 + D * 0.88, y0], [50 - D * 0.88, y0]), 0.6);
  for (let i = -6; i <= 6; i++) {
    const t = sin((i / 7) * 1.42);
    vein(C([50 + t * D * 0.98, rim(t) + D * 0.09], [50 + t * D * 0.9, y0 - D * 0.05]), 0.7);
  }
  height = 0.75;
  form(P(...run(far, -0.97, 0.97), ...run((t) => rim(t) - D * 0.035, 0.97, -0.97)), 0.5);
  for (const k of [0.36, 0.7]) vein(C(...run((t) => far(t) + (rim(t) - far(t)) * k, -0.92, 0.92)), 0.5);
  for (let i = -4; i <= 4; i++) vein(C([50 + (i / 5) * D * 0.97, far(i / 5) + 0.5], [50 + (i / 5) * D, rim(i / 5) - 1.4]), 0.45);
  height = 1;
  form(P(...run((t) => rim(t) - D * 0.045, -1.03, 1.03), ...run((t) => rim(t) + D * 0.05, 1.03, -1.03)), 0.4);
  // mountains behind it, snow before it
  height = 0.5;
  for (const [x, t, s] of [
    [-0.62, 0.86, 0.3],
    [0.7, 0.92, 0.28],
    [-0.1, 1.06, 0.34],
    [0.36, 0.98, 0.3],
  ])
    form(P([50 + (x - s) * D, y0 - D * 0.72], [50 + x * D, y0 - D * t], [50 + (x + s) * D, y0 - D * 0.72]), 0.4);
  height = 0.6;
  form(S([50 - D * 1.12, y0 + D * 0.1], [50 - D * 0.4, y0 + D * 0.04], [50 + D * 0.4, y0 + D * 0.08], [50 + D * 1.12, y0 + D * 0.04], [50 + D * 0.72, y0 + D * 0.56], [50, y0 + D * 0.72], [50 - D * 0.72, y0 + D * 0.56]), 0.5); // prettier-ignore
  height = 1;
  form(star5(50, mid - ring * 0.68, ring * 0.13), 0.5);

  // ---- the title
  const words = (c, t, y, size, how = 'fillText', face = "'Sancreek', serif") => {
    c.font = `${size}px ${face}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const wide = c.measureText(t).width;
    c.save();
    c.translate(50, y);
    c.scale(min(1, 62 / wide), 1);
    c[how](t, 0, 0);
    c.restore();
    return wide;
  };
  const ty = a + 14.5,
    panel = R(a + 3, a + 3.2, 100 - 2 * a - 6, 34, 4);
  rub(mat, panel, 0.5);
  rub(up, panel, 0);
  rub(cut, panel, 0);
  vein(panel, 0.7);
  vein(R(a + 4.6, a + 4.8, 100 - 2 * a - 9.2, 30.8, 3), 0.42);
  for (const [t, y] of [
    ['Brand', ty - 1.6],
    ['Book', ty + 13],
  ]) {
    words(up, t, y, 18);
    words(up, t, y, 18); // twice: letters stand higher than leaves
    cut.lineWidth = 0.7;
    words(cut, t, y, 18, 'strokeText');
  }
  // ---- whose it is
  if (name) {
    const y = HH - a - 9.5,
      plate = R(a + 6, y - 7.2, 100 - 2 * a - 12, 14.4, 3.4);
    rub(mat, plate, 0.6);
    rub(up, plate, 0);
    rub(cut, plate, 0);
    vein(plate, 0.7);
    const face = "'Caveat', cursive",
      size = 14.5;
    gold.font = `600 ${size}px ${face}`;
    words(gold, name, y + 0.6, size, 'fillText', face);
  }
  const bits = (c) => {
    const d = c.getImageData(0, 0, w, h).data,
      q = new Uint8Array(w * h);
    for (let i = 0; i < q.length; i++) q[i] = d[i * 4 + 3];
    return q;
  };
  const px = await work({ kind: 'tool', w, h, unit: U, up: bits(up), cut: bits(cut), mat: bits(mat), gold: bits(gold) });
  return toCanvas(px, w, h);
}
export { all };
