import { SHOW, READ, fitText } from '../core/ink.js';
import { hashString, makeRng, TAU } from '../core/random.js';
import { INK, SOFT, enso, gold, grain, lucky, mist, sheet, sun, washi } from './print.js';

// The New Year card (nengajo), composed like a printed one: the globe stands on washi before the first sun, the greeting is
// brushed down the right side, and under it are the name with its seal, both dates, the stamps and the lottery number that
// every real New Year card carries. It never says anything about a wish: nothing here knows whether there is one.
export const FORMATS = {
  '4:5': { w: 1440, h: 1800, label: 'Post', tall: false },
  '9:16': { w: 1080, h: 1920, label: 'Story', tall: true },
};
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const dateText = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Where things are, in pixels of the card. globe: middle and width of what stands on the paper. hail: the box of the greeting. */
const PLAN = {
  '4:5': {
    m: 96,
    top: 150,
    globe: [614, 936, 1036],
    sun: [392, 456, 306],
    hail: [1230, 268, 1084],
    era: [1066, 34],
    foot: 1560,
    name: [600, 150],
    t: 46,
    mist: [
      [-60, 334, 330],
      [-60, 380, 560],
      [-60, 426, 420],
      [60, 472, 400],
    ],
    mist2: [
      [1130, 1236, 400],
      [980, 1282, 600],
      [1080, 1328, 500],
    ],
  },
  '9:16': {
    m: 78,
    top: 262,
    globe: [540, 1078, 924],
    sun: [262, 512, 250],
    hail: [814, 392, 400],
    era: [566, 30],
    foot: 1640,
    name: [430, 128],
    t: 42,
    mist: [
      [-60, 440, 210],
      [-60, 482, 390],
      [-60, 524, 290],
      [40, 566, 270],
    ],
    mist2: [
      [860, 1322, 400],
      [740, 1364, 500],
      [820, 1406, 400],
    ],
  },
};

/** ctx: owner, clock, eggs, ink. shot: { picture, outline, box, whole }, whole: the globe on nothing; otherwise a view from inside. */
export async function composeCard(ctx, format, shot) {
  const { w, h, tall } = FORMATS[format],
    p = PLAN[format],
    { owner, clock, eggs } = ctx,
    name = owner.firstName,
    seed = owner.shareId || name,
    k = tall ? 0.8 : 1,
    date = clock.date();
  const [seal, { work }] = await Promise.all([import('../ui/book/seal.js'), import('../ui/book/work.js')]),
    brush = async (job) => seal.toCanvas(await work(job), job.w, job.h);
  await Promise.all([
    ctx.ink.loadGlyphs(`謹賀新年令和九元旦未富士お玉くじ組 ${name}${seal.initial(name)}`),
    document.fonts.load(`600 40px ${READ}`, 'A2組'),
  ]).catch(() => {});
  const card = washi(w, h, seed),
    c = card.getContext('2d'),
    { m, foot } = p,
    R = w - m;
  c.imageSmoothingQuality = 'high';
  c.textBaseline = 'alphabetic';

  sun(c, ...p.sun, { seed });
  mist(c, p.mist, p.t, 1);
  mist(c, p.mist2, p.t, 2);
  // no gold in the writing
  gold(c, w, h, {
    seed,
    many: 5200,
    s: k * 1.1,
    where: (x, y) =>
      0.55 * Math.max(0, 1 - (x + y * 1.1) * 1.75) ** 1.4 +
      0.5 * Math.max(0, 1 - (1 - x + (1 - y) * 1.5) * 1.8) ** 1.3 +
      near(p, x * w, y * h) -
      (y * h > foot - 80 * k && x * w < R + 12 && y * h < foot + 212 * k ? 9 : 0),
  });

  const [gx, gy, gw] = p.globe;
  if (shot.whole) {
    const g = sheet(shot.picture.width, shot.picture.height),
      d = g.getContext('2d');
    d.drawImage(shot.picture, 0, 0);
    d.globalCompositeOperation = 'destination-in';
    d.drawImage(shot.outline, 0, 0);
    const b = shot.box,
      z = gw / b.w,
      x = gx - (b.x + b.w / 2) * z,
      y = gy - (b.y + b.h / 2) * z,
      low = y + (b.y + b.h) * z;
    shade(c, gx + gw * 0.07, low - gw * 0.05, gw * 0.64, gw * 0.105, 0.36);
    shade(c, gx + gw * 0.01, low - gw * 0.045, gw * 0.5, gw * 0.06, 1); // the light comes from the window on the left
    c.drawImage(g, x, y, g.width * z, g.height * z);
    g.width = 0;
  } else {
    // from inside: a round window in the paper, and one turn of a brush about it
    const r = gw * 0.44,
      cx = gx - gw * 0.012,
      cy = gy - gw * 0.012;
    c.save();
    c.beginPath();
    c.arc(cx, cy, r, 0, TAU);
    c.clip();
    c.drawImage(shot.picture, cx - r, cy - r, r * 2, r * 2);
    const g = c.createRadialGradient(cx, cy, r * 0.9, cx, cy, r);
    g.addColorStop(0, 'rgba(20,14,10,0)');
    g.addColorStop(1, 'rgba(20,14,10,.34)');
    c.fillStyle = g;
    c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.restore();
    enso(c, cx, cy, r + gw * 0.012, gw * 0.05, { seed });
  }

  // the greeting, down the right side; beside it, small, the first day of the ninth year of Reiwa. All of it hangs from one line, and the ink itself ends at the margin
  const [, hw, hh] = p.hail,
    hail = await brush(tall ? block('謹賀新年', seal, hw, hh) : seal.brushJob('謹賀新年', { W: hw, H: hh, seed: 12, dry: 0.72 })),
    hb = inked(hail);
  c.drawImage(hail, R - hb.x - hb.w, p.top - hb.y);
  hail.width = 0;
  const [ex, es] = p.era;
  c.fillStyle = INK;
  const yy = p.top + es * 4;
  c.textBaseline = 'alphabetic';
  seal.drawStamp(c, { shape: 'square', text: '未', x: ex, y: yy + es * 1.75, size: es * 1.95, seed: 9, load: 1.1, turn: 0.03 });

  // under the globe: on the left what is printed, on the right who sends it
  const [nw, nh] = p.name,
    sealed = nh * 0.84,
    rtl = RTL.test(name),
    sign = await brush(signature(name, seal, nw, nh)),
    used = inked(sign),
    gap = 24 * k;
  c.drawImage(sign, rtl ? R - used.x - used.w : R - sealed - gap - used.x - used.w, foot + 4 * k - nh / 2);
  sign.width = 0;
  seal.drawHanko(c, { name, x: rtl ? R - used.w - gap - sealed / 2 : R - sealed / 2, y: foot + 4 * k, size: sealed });
  const left = R - used.w - sealed - gap - 56 * k - m,
    small = 27 * k,
    big = (tall ? 48 : 46) * k,
    title = '2027, the Year of the Sheep',
    wish = clock.turned ? 'A happy New Year to you.' : 'Come back when the year turns.';
  c.font = `600 ${big}px ${READ}`;
  const narrow = left < c.measureText(title).width * 0.72; // beside a long name everything takes two lines
  const lines = narrow
    ? [
        ['2027, the Year', big * 0.92, INK, 600, -44],
        ['of the Sheep', big * 0.92, INK, 600, 0],
        [dateText(date), small, SOFT, 400, 44],
        [wish, small, INK, 400, 117],
      ]
    : [
        [title, big, INK, 600, 0],
        [dateText(date), small, SOFT, 400, 45],
        [wish, small, INK, 400, 84],
      ];
  c.textAlign = 'left';
  for (const [t, size, tone, weight, dy] of lines) {
    c.fillStyle = tone;
    const q = Math.min(size, fitText(c, t, left, size, READ, weight));
    c.font = `${weight} ${q}px ${READ}`;
    c.fillText(t, m, foot + dy * k);
  }

  // the last line, as on every card from the post office: a number for the New Year lottery
  const y = foot + (narrow ? 193 : 160) * k;
  c.strokeStyle = 'rgba(29,26,24,.4)';
  c.lineWidth = 1.4 * k;
  c.beginPath();
  c.moveTo(m, y - 40 * k);
  c.lineTo(R, y - 40 * k);
  c.stroke();
  c.fillStyle = SOFT;
  c.font = `400 ${22 * k}px ${READ}`;
  c.fillText('お年玉くじ', m, y);
  const lot = c.measureText('お年玉くじ').width;
  c.font = `600 ${25 * k}px ${READ}`;
  c.fillText(`B2027組 ${lucky(seed)}`, m + lot + 16 * k, y);
  const count = `${eggs.count} of ${eggs.total}`,
    cw = c.measureText(count).width,
    mid = w / 2 + 40 * k;
  c.fillStyle = INK;
  c.fillText(count, mid - cw / 2 + 24 * k, y);
  seal.drawStamp(c, { shape: 'gourd', text: '福', x: mid - cw / 2 - 6 * k, y: y - 9 * k, size: 46 * k, seed: 3, load: 1.15 });
  c.fillStyle = SOFT;
  c.font = `400 ${22 * k}px ${READ}`;
  c.textAlign = 'right';
  c.fillText(ctx.site ?? location.host, R, y);
  grain(c, w, h, 0.32);
  return card;
}
/** Gold dust gathers along the mist. */
const near = (p, x, y) => {
  let best = 0;
  for (const rows of [p.mist, p.mist2])
    for (const [bx, by, bw] of rows) {
      const dx = Math.max(bx - x, 0, x - bx - bw),
        dy = Math.max(by - y, 0, y - by - p.t),
        d = Math.hypot(dx, dy);
      if (d > 0) best = Math.max(best, 0.75 * Math.max(0, 1 - d / (p.t * 2.2)) ** 2);
    }
  return best;
};
/** Four characters as a block of two columns, right to left. */
function block(text, seal, W, H) {
  const jobs = [text.slice(0, 2), text.slice(2)].map((t, i) => seal.brushJob(t, { W: Math.round(W / 2), H, seed: 12 + i, dry: 0.62 })),
    mask = new Uint8Array(W * H),
    boxes = [],
    half = Math.round(W / 2);
  jobs.forEach((j, i) => {
    const ox = i ? 0 : W - half;
    for (let y = 0; y < H; y++) mask.set(j.mask.subarray(y * j.w, y * j.w + Math.min(j.w, half)), y * W + ox);
    for (const b of j.boxes) boxes.push([b[0] + ox, b[1], b[2] + ox, b[3]]);
  });
  return { ...jobs[0], w: W, h: H, mask, boxes, dry: 0.56 };
}
const graphemes = (t) => {
  t = t.normalize('NFC');
  return typeof Intl !== 'undefined' && Intl.Segmenter
    ? [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(t)].map((g) => g.segment)
    : [...t];
};
/** A name in one breath: Latin letters stand closer than the brush font sets them, and none quite like its neighbour. */
function signature(name, seal, W, H) {
  if (!/^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{M}\s’'.-]+$/u.test(name))
    return seal.lineJob(name, { W, H, seed: 5, dry: 0.44 });
  const cv = sheet(W, H),
    c = cv.getContext('2d', { willReadFrequently: true }),
    letters = graphemes(name),
    r = makeRng(hashString(name)),
    F = 100;
  c.font = `400 ${F}px ${SHOW}`;
  c.fillStyle = c.strokeStyle = '#fff';
  c.lineJoin = 'round';
  const ink = letters.map((ch) => {
      const q = c.measureText(ch);
      return {
        l: q.actualBoundingBoxLeft,
        r: q.actualBoundingBoxRight,
        a: q.actualBoundingBoxAscent,
        d: q.actualBoundingBoxDescent,
        w: q.width,
      };
    }),
    air = 13;
  let x = 0;
  const at = ink.map((q, i) => {
    if (!letters[i].trim()) {
      x += 30;
      return x;
    }
    const p = x + q.l;
    x += q.l + q.r + air;
    return p;
  });
  const wide = x - air,
    a = Math.max(62, ...ink.map((q) => q.a)),
    d = Math.max(4, ...ink.map((q) => q.d)),
    z = Math.min((W * 0.95) / wide, (H * 0.8) / (a + d), (H * 0.8) / 88);
  c.translate(W / 2, H / 2);
  c.rotate(-0.028);
  c.scale(z, z);
  c.translate(-wide / 2, (a - d) / 2);
  c.lineWidth = 2.2;
  letters.forEach((ch, i) => {
    c.save();
    c.translate(at[i], (r() - 0.5) * 4);
    c.rotate((r() - 0.5) * 0.05);
    const q = 0.97 + r() * 0.07;
    c.scale(q, q);
    c.strokeText(ch, 0, 0);
    c.fillText(ch, 0, 0);
    c.restore();
  });
  const px = c.getImageData(0, 0, cv.width, cv.height).data,
    mask = new Uint8Array(px.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3];
  return {
    kind: 'write',
    w: cv.width,
    h: cv.height,
    mask,
    boxes: [[0, 0, cv.width, cv.height]],
    seed: 5,
    dry: Math.max(0.14, Math.min(0.5, 0.68 - letters.length * 0.03)),
    unit: Math.max(24, z * 70),
    across: true,
  };
}

/** A soft shadow on paper. */
function shade(c, x, y, rx, ry, a) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
  g.addColorStop(0, `rgba(52,33,22,${a})`);
  g.addColorStop(0.6, `rgba(52,33,22,${a * 0.45})`);
  g.addColorStop(1, 'rgba(52,33,22,0)');
  c.fillStyle = g;
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}
/** The box that holds everything drawn on a canvas. */
export function inked(cv, least = 20) {
  const q = Math.max(1, Math.floor(Math.max(cv.width, cv.height) / 256)),
    t = sheet(cv.width / q, cv.height / q),
    c = t.getContext('2d', { willReadFrequently: true });
  c.drawImage(cv, 0, 0, t.width, t.height);
  const px = c.getImageData(0, 0, t.width, t.height).data;
  let a = t.width,
    b = t.height,
    e = 0,
    f = 0;
  for (let y = 0, i = 3; y < t.height; y++)
    for (let x = 0; x < t.width; x++, i += 4)
      if (px[i] > least) {
        if (x < a) a = x;
        if (x > e) e = x;
        if (y < b) b = y;
        if (y > f) f = y;
      }
  return e < a ? { x: 0, y: 0, w: cv.width, h: cv.height } : { x: a * q, y: b * q, w: (e - a + 1) * q, h: (f - b + 1) * q };
}
