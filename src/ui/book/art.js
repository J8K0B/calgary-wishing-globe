import { SHOW } from '../../core/ink.js';
import { hashString, makeRng } from '../../core/random.js';
import { byId } from '../../eggs/catalog.js';
import { FORTUNE, GROUP_SEAL, HOUSE, SEEN, THREADS, VOW } from './words.js';
import { SHAPES } from './shapes.js';
import { PAD } from './press.js';
import { PICTURES } from './pictures.js';
import { blindJob, brushJob, drawHanko, lineJob, pen, sheet, stampJob, stampOf, toCanvas } from './seal.js';
import { work } from './work.js';

// The picture on a page, composed like a real goshuin (御朱印): one to three red seals first, then the brush over them. On the right
// the respectful word and the date, in the middle the large characters, on the left the name and the seal of the house.
// Drawn in two layers, so that the seal can be pressed before the writing dries. Sizes in CSS pixels; k: canvas pixels for each.
const INK = 'rgb(30 25 24 / .92)';

/** Pages that are not secrets are written like the others. */
const SPECIAL = {
  threads: { id: 'threads', seal: THREADS.brush.text, inside: THREADS.seal.text, shape: 'round', group: 'shrine', jp: '' },
  fortune: { id: 'fortune', seal: FORTUNE.brush.text, picture: 'omikuji', shape: 'hexagon', group: 'shrine', jp: '' },
};

/** Where everything stands on a page of w x h. The same secret always gets the same page. text: other characters for the brush. */
export function compose(id, w, h, text) {
  const e = byId[id] || SPECIAL[id],
    r = makeRng(hashString(`page:${id}`)),
    words = text || e.seal,
    n = [...words].length,
    tall = h / w > 1.35,
    wide = { sail: 1.06, hat: 1.12, fan: 1.1, cloud: 1.06, umbrella: 1.04, bamboo: 1.12, gourd: 1.08, bell: 1.06 }[e.shape] || 1;
  const main = Math.min(w * (tall ? 0.7 : 0.56), h * (n === 1 ? 0.47 : 0.52)),
    size = Math.min(main * wide, w * (tall ? 0.74 : 0.66)),
    cx = w * (0.485 + (r() - 0.5) * 0.03),
    cy = h * (0.487 + (r() - 0.5) * 0.03);
  const each = Math.min(w * (tall ? 0.6 : 0.5), (h * (n === 1 ? 0.46 : 0.95)) / Math.max(1, n + 0.2)),
    g = GROUP_SEAL[e.group];
  // a single character shares the page with a picture: one above, one below, touching. More of them run down over the seal
  const lone = n === 1 && (e.picture || PICTURES[id] || e.inside),
    high = Math.max(each * 0.62, h * 0.29),
    low = Math.min(h - size * 0.52 - 4, high + each * 0.36 + size * 0.4);
  return {
    e,
    r,
    tall,
    words,
    main: {
      ...stampOf(e),
      ...(e.inside && { text: e.inside }),
      ...(e.picture && { picture: e.picture }),
      x: cx + (r() - 0.5) * w * 0.05,
      y: lone ? low : cy,
      size,
      turn: (r() - 0.5) * 0.13,
    },
    brush: {
      text: words,
      x: cx + (lone ? (r() - 0.5) * w * 0.05 : 0),
      y: lone ? high : cy,
      w: each * 1.2,
      h: each * (n + 0.2),
      seed: hashString(`${id}:brush`),
      dry: 0.62 + r() * 0.4,
    },
    group: {
      shape: g.shape,
      text: g.text,
      x: w * (0.88 + r() * 0.015),
      y: h * 0.115,
      size: Math.min(w * 0.23, h * 0.17),
      seed: hashString(`${id}:group`),
      positive: true,
      turn: (r() - 0.5) * 0.12,
    },
    house: {
      shape: 'square',
      text: HOUSE.text,
      x: w * 0.135,
      y: h * (0.86 + r() * 0.02),
      size: Math.min(w * 0.18, h * 0.14),
      seed: hashString(`${id}:house`),
      positive: r() < 0.75,
      turn: (r() - 0.5) * 0.14,
    },
  };
}

const at = (c, cv, m) => {
  const s = m.size * PAD;
  c.save();
  c.translate(m.x, m.y);
  c.rotate(m.turn || 0);
  c.drawImage(cv, -s / 2, -s / 2, s, s);
  c.restore();
};
const stampPicture = async (m, k) => {
  const S = Math.max(24, Math.min(900, Math.round(m.size * PAD * k)));
  return toCanvas(await work(stampJob({ ...m, S })), S);
};
export function clean(cv, { w, h, k }) {
  const W = Math.round(w * k),
    H = Math.round(h * k),
    c = pen(cv);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  } else {
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, W, H);
  }
  c.setTransform(k, 0, 0, k, 0, 0);
  c.imageSmoothingQuality = 'high';
  return c;
}

/** The red layer: returns what lays down the first `n` of its three stamps, the large one first. */
export async function seals(id, o, text) {
  const q = compose(id, o.w, o.h, text),
    all = [q.main, q.group, q.house],
    pics = await Promise.all(all.map((m) => stampPicture(m, o.k)));
  return {
    q,
    lay(cv, n = 3) {
      const c = clean(cv, o);
      c.globalCompositeOperation = 'multiply';
      pics.slice(0, n).forEach((p, i) => at(c, p, all[i]));
      if (q.e.shape === 'bowl') mend(c, q.main);
      c.globalCompositeOperation = 'source-over';
    },
  };
}
/** The black layer: large characters by brush, small ones in a column on either side. when: null writes no date. */
export async function brush(id, when, o, text) {
  const { w, h, k } = o,
    q = compose(id, w, h, text),
    b = q.brush,
    job = brushJob(b.text, { W: Math.round(b.w * k), H: Math.round(b.h * k), seed: b.seed, dry: b.dry }),
    pic = toCanvas(await work(job), job.w, job.h),
    cv = sheet(1),
    c = clean(cv, o);
  c.drawImage(pic, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
  const seen = q.e.group === 'shrine' ? SEEN.shrine : SEEN.other,
    s = Math.min(w * 0.095, h * 0.072),
    x = w * 0.885;
  c.fillStyle = INK;
  let y = column(c, seen.text, x, h * 0.225, s, q.r);
  y += s * 0.3;
  if (when != null) column(c, dayText(new Date(when)), x, y, Math.min(s * 0.76, (h * 0.955 - y) / 11.4), q.r);
  const name = q.e.jp && q.e.jp !== q.e.seal && [...q.e.jp].length <= 8 ? q.e.jp : HOUSE.text,
    m = [...name].length,
    z = Math.min(s * 0.92, (h * 0.56) / (m + 0.4));
  column(c, name, w * 0.125, Math.max(h * 0.1, h * 0.8 - (m + 0.2) * z), z, q.r);
  return {
    q,
    cv,
    lay(to) {
      const d = clean(to, o);
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.drawImage(cv, 0, 0);
    },
    /** As it is being written: t runs over the large characters, one each, and one more for the columns. */
    grow(to, t) {
      const d = clean(to, o),
        n = [...b.text].length,
        e = b.h / (n + 0.2);
      d.save();
      d.beginPath();
      // the hand moves down and to the right
      for (let i = 0; i < n; i++) {
        const u = Math.min(1, Math.max(0, t - i));
        if (!u) break;
        const y0 = b.y - b.h / 2 + i * e,
          x0 = b.x - b.w / 2,
          L = u * 1.5;
        if (u >= 1) d.rect(x0, i ? y0 : y0 - 2, b.w, e * 1.2);
        else {
          d.moveTo(x0, y0);
          d.lineTo(x0 + b.w * Math.min(1.4, L * 1.25), y0);
          d.lineTo(x0 + b.w * Math.max(0, L * 1.25 - 0.55), y0 + e * 1.2 * Math.min(1, L));
          d.lineTo(x0, y0 + e * 1.2 * Math.min(1, L * 0.92));
          d.closePath();
        }
      }
      const c0 = Math.min(1, Math.max(0, t - n * 0.72));
      if (c0) {
        d.rect(w * 0.8, h * 0.2, w * 0.2, h * 0.8 * c0);
        d.rect(0, h * 0.08, w * 0.2, h * 0.75 * Math.max(0, c0 * 1.4 - 0.4));
      }
      d.clip();
      d.setTransform(1, 0, 0, 1, 0, 0);
      d.drawImage(cv, 0, 0);
      d.restore();
    },
  };
}
function column(c, text, x, y, s, r) {
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `${s}px ${SHOW}`;
  for (const ch of text) {
    const small = 'ゃゅょっャュョッ'.includes(ch),
      long = ch === 'ー';
    c.save();
    c.translate(x + (r() - 0.5) * s * 0.09 + (small ? s * 0.1 : 0), y + s * 0.5);
    c.rotate(long ? Math.PI / 2 : (r() - 0.55) * 0.06);
    c.globalAlpha = 0.86 + r() * 0.14;
    c.scale(1.02 + r() * 0.05, 1 - r() * 0.04);
    c.fillText(ch, 0, small ? -s * 0.08 : 0);
    c.restore();
    y += s * (small ? 0.82 : 1.01);
  }
  c.restore();
  return y;
}
/** Kintsugi: the bowl's cracks, filled with gold. */
function mend(c, m) {
  const s = m.size / 2;
  c.save();
  c.globalCompositeOperation = 'source-over';
  c.translate(m.x, m.y);
  c.rotate(m.turn || 0);
  c.scale(s, s);
  c.lineJoin = c.lineCap = 'round';
  for (const [style, width, dx] of [
    ['#7a5316', 0.062, 0.008],
    ['#c9973a', 0.05, 0],
    ['#f3d98c', 0.016, -0.008],
  ]) {
    c.strokeStyle = style;
    c.lineWidth = width;
    for (const pts of SHAPES.bowl.gold) {
      c.beginPath();
      pts.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dx) : c.moveTo(x + dx, y + dx)));
      c.stroke();
    }
  }
  c.restore();
}

/** Not found yet: the shape alone, pressed into the paper without ink, where its stamp will come down. */
export async function blind(cv, id, o) {
  const { main } = compose(id, o.w, o.h),
    S = Math.min(900, Math.round(main.size * PAD * o.k)),
    pic = toCanvas(await work(blindJob({ shape: main.shape, S, seed: main.seed, depth: 1.15 })), S);
  at(clean(cv, o), pic, main);
}
/** The last page: 満願, once everything has been found. Until then an empty place for it. */
export async function vow(cv, done, when, o) {
  const { w, h, k } = o,
    m = { shape: 'round', text: VOW.text, x: w * 0.45, y: h * 0.48, size: Math.min(w * 0.72, h * 0.58), seed: 41, turn: -0.05 },
    S = Math.min(900, Math.round(m.size * PAD * k));
  const pic = toCanvas(await work(done ? stampJob({ ...m, S }) : blindJob({ ...m, S })), S),
    over = done
      ? brushJob(VOW.text, { W: Math.round(w * 0.6 * k), H: Math.round(h * 0.94 * k), seed: 7, dry: 0.55, ink: [150, 104, 24] })
      : null,
    ink = over && toCanvas(await work(over), over.w, over.h),
    c = clean(cv, o);
  at(c, pic, m);
  if (!ink) return;
  c.drawImage(ink, w * 0.15, h * 0.03, w * 0.6, h * 0.94);
  c.fillStyle = INK;
  column(c, dayText(new Date(when)), w * 0.9, h * 0.2, Math.min(w * 0.07, h * 0.06), makeRng(3));
}
const dayText = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const EAST = /^[\u3005-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\s・ー]+$/;
/** The first page: whose book it is, by brush, signed with their seal, and the first day at the side. */
export async function ownerArt(cv, { name, since }, o) {
  const { w, h, k } = o,
    stands = EAST.test(name) && [...name].length <= 5,
    W = Math.round(w * (stands ? 0.62 : 0.9) * k),
    H = Math.round(h * (stands ? 0.74 : 0.44) * k);
  const job = stands
      ? brushJob(name, { W, H, seed: hashString(name), dry: 0.5 })
      : lineJob(name, { W, H, seed: hashString(name), dry: 0.62 }),
    pic = toCanvas(await work(job), job.w, job.h),
    c = clean(cv, o),
    size = Math.min(w * 0.3, h * 0.24);
  const cx = w * (stands ? 0.47 : 0.5),
    cy = h * (stands ? 0.42 : 0.33);
  drawHanko(c, { name, x: stands ? w * 0.4 : w * 0.7, y: stands ? h * 0.855 : h * 0.68, size });
  c.drawImage(pic, cx - W / k / 2, cy - H / k / 2, W / k, H / k);
  if (since) {
    c.fillStyle = INK;
    const t = eraDate(new Date(since)),
      z = Math.min(w * 0.062, (h * (stands ? 0.8 : 0.45)) / [...t].length);
    column(c, t, stands ? w * 0.885 : w * 0.12, stands ? h * 0.1 : h * 0.96 - z * [...t].length * 1.01, z, makeRng(5));
  }
}

/** Red thread, twisted from two strands. Loose while no wish has met another; afterwards it goes once round the character and is tied. */
export function redThread(cv, n, { w, h, k }) {
  const c = pen(cv),
    P = n
      ? [
          [w * 1.02, h * 0.3],
          [w * 0.8, h * 0.2, w * 0.66, h * 0.34, w * 0.6, h * 0.47],
          [w * 0.5, h * 0.68, w * 0.16, h * 0.66, w * 0.2, h * 0.44],
          [w * 0.23, h * 0.28, w * 0.55, h * 0.28, w * 0.62, h * 0.46],
          [w * 0.68, h * 0.62, w * 0.3, h * 0.86, -w * 0.02, h * 0.74],
        ]
      : [
          [w * 0.74, -4],
          [w * 0.7, h * 0.12, w * 0.9, h * 0.2, w * 0.8, h * 0.33],
          [w * 0.68, h * 0.52, w * 0.36, h * 0.42, w * 0.42, h * 0.58],
          [w * 0.47, h * 0.72, w * 0.7, h * 0.62, w * 0.6, h * 0.76],
          [w * 0.55, h * 0.83, w * 0.44, h * 0.8, w * 0.37, h * 0.85],
        ];
  const path = (x = 0, y = 0) => {
      c.beginPath();
      c.moveTo(P[0][0] + x, P[0][1] + y);
      for (const q of P.slice(1)) c.bezierCurveTo(q[0] + x, q[1] + y, q[2] + x, q[3] + y, q[4] + x, q[5] + y);
    },
    t = Math.max(1.7, w * 0.0088);
  c.save();
  c.setTransform(k, 0, 0, k, 0, 0);
  c.lineCap = c.lineJoin = 'round';
  const strand = (style, width, dash, x, y) => {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.setLineDash(dash);
    path(x, y);
    c.stroke();
  };
  const all = () => {
    strand('rgb(60 30 10 / .22)', t * 1.5, [], t * 0.5, t * 1.1);
    strand('#8f1a1b', t * 1.15, [], 0, 0);
    strand('#c23330', t * 0.86, [], -t * 0.06, -t * 0.08);
    strand('rgb(255 196 176 / .55)', t * 0.4, [t * 0.7, t * 0.95], -t * 0.1, -t * 0.16);
  };
  all();
  if (n) {
    c.translate(w * 0.62, h * 0.47);
    c.rotate(-0.25);
    const s = w * 0.05;
    for (const [style, width] of [
      ['rgb(60 30 10 / .22)', t * 1.6],
      ['#8f1a1b', t * 1.2],
      ['#c23330', t * 0.85],
    ]) {
      c.strokeStyle = style;
      c.lineWidth = width;
      c.setLineDash([]);
      const o = width > t * 1.5 ? t : 0;
      for (const q of [
        [-2.2, -1.9, -3, 0.4, 0, 0],
        [2.2, -1.9, 3, 0.4, 0, 0],
      ]) {
        c.beginPath();
        c.moveTo(o, o);
        c.bezierCurveTo(q[0] * s + o, q[1] * s + o, q[2] * s + o, q[3] * s + o, o, o);
        c.stroke();
      }
      for (const q of [
        [-0.6, 1.2, -1.3, 2.3],
        [0.5, 1.3, 1.1, 2.6],
      ]) {
        c.beginPath();
        c.moveTo(o, o);
        c.quadraticCurveTo(q[0] * s + o, q[1] * s + o, q[2] * s + o, q[3] * s + o);
        c.stroke();
      }
    }
    c.fillStyle = '#a82424';
    c.beginPath();
    c.ellipse(0, 0, t * 1.4, t * 1.15, 0.2, 0, 7);
    c.fill();
  }
  c.restore();
}
