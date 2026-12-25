import { SHOW } from '../../core/ink.js';
import { hashString, makeRng, clamp } from '../../core/random.js';
import { SHAPES, finest } from './shapes.js';
import { PICTURES } from './pictures.js';
import { PAD, distance, press, emboss, write } from './press.js';

// Seals. Stone, ink and paper are worked out in press.js, outlines and ornaments are in shapes.js; here they meet the writing.
//
//   drawHanko(c, { name, x, y, size, seed })      somebody's own seal, cut from their initial. x, y: its MIDDLE. size: its width.
//                                                 The same name always gives the same seal. Any script. Load the glyphs first (ctx.ink.loadGlyphs(name))
//   drawStamp(c, { shape, text, x, y, size, seed, positive, turn })   one of the shapes with characters cut into it. x, y: its middle
// All of them look at the canvas's present scale and are cut as fine as it can show. `*Job` give the work without doing it, for the worker.
const FIELD = 208,
  fields = new Map(),
  KEPT = 24,
  kept = new Map();
export const sheet = (w, h = w) => {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  return cv;
};
/** A canvas kept in ordinary memory: for reading back, and for pictures that are painted once and then only looked at. One that lives on the
 *  graphics card stays blank in Safari when it was painted before it was first shown. */
export const pen = (cv) => cv.getContext('2d', { willReadFrequently: true });

/** Distances to the edge of a shape, made once. */
export function fieldOf(shape) {
  let f = fields.get(shape);
  if (f) return f;
  const c = pen(sheet(FIELD)),
    k = FIELD / 2 / PAD;
  c.translate(FIELD / 2, FIELD / 2);
  c.scale(k, k);
  c.beginPath();
  SHAPES[shape].path(c);
  c.fill();
  const px = c.getImageData(0, 0, FIELD, FIELD).data,
    a = new Uint8Array(FIELD * FIELD);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
  f = distance(a, FIELD);
  for (let i = 0; i < f.length; i++) f[i] /= k;
  fields.set(shape, f);
  return f;
}

const FACE = (weight = 400) => `${weight} 100px ${SHOW}`;
/** Stretch one character until its strokes fill a cell, as a seal cutter would. */
function fill(c, ch, [x, y, w, h, turn = 0], { bold = 0, most = 1.34 } = {}) {
  c.save();
  c.font = FACE();
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  const m = c.measureText(ch),
    gw = Math.max(8, m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
    gh = Math.max(8, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  let sx = w / gw,
    sy = h / gh;
  if (sx > sy * most) sx = sy * most;
  else if (sy > sx * most) sy = sx * most;
  c.translate(x + w / 2, y + h / 2);
  if (turn) c.rotate(turn);
  c.scale(sx, sy);
  c.translate((m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  if (bold) {
    c.lineWidth = (bold * 2) / Math.sqrt(sx * sy);
    c.lineJoin = 'round';
    c.strokeText(ch, 0, 0);
  }
  c.fillText(ch, 0, 0);
  c.restore();
}
/** Where the characters of a text stand in a shape. */
export function cellsOf(shape, chars) {
  const s = SHAPES[shape],
    [x, y, w, h] = s.box,
    n = chars.length,
    gap = 0.05;
  if (s.cells && n > 1) return chars.map((_, i) => s.cells[i % s.cells.length]);
  if (n === 1) {
    const q = Math.min(w, h) * 1.06;
    return [[x + (w - Math.min(w, q)) / 2, y + (h - Math.min(h, q)) / 2, Math.min(w, q), Math.min(h, q)]];
  }
  // two columns, right to left
  if (n >= 4) {
    const r = Math.ceil(n / 2);
    return chars.map((_, i) => [i < r ? x + w / 2 + gap / 2 : x, y + ((i % r) * (h + gap)) / r, (w - gap) / 2, (h + gap) / r - gap]);
  }
  if (s.rows === 'h') return chars.map((_, i) => [x + ((n - 1 - i) * (w + gap)) / n, y, (w + gap) / n - gap, h]);
  return chars.map((_, i) => [x, y + (i * (h + gap)) / n, w, (h + gap) / n - gap]);
}

/** What the knife takes away (or, for a positive seal, leaves): the ornament, then the writing in a clearing of its own. */
function cuts(shape, text, S, { positive = false, plain = false, bold, picture } = {}) {
  const c = pen(sheet(S)),
    s = SHAPES[shape],
    chars = picture ? [] : [...text],
    k = S / 2 / PAD,
    fat = bold ?? (positive ? 0.012 : 0.008);
  c.translate(S / 2, S / 2);
  c.scale(k, k);
  c.fillStyle = c.strokeStyle = '#fff';
  c.lineCap = c.lineJoin = 'round';
  finest(2.6 / k); // nothing thinner than the knife
  if (s.cut && !plain) s.cut(c);
  if (picture) PICTURES[picture](c);
  const cells = cellsOf(shape, chars);
  if (s.cut && !plain && chars.length) {
    c.globalCompositeOperation = 'destination-out';
    chars.forEach((ch, i) => fill(c, ch, cells[i], { bold: 0.085 }));
    c.globalCompositeOperation = 'source-over';
  }
  chars.forEach((ch, i) => fill(c, ch, cells[i], { bold: fat }));
  if (s.sides && !plain) s.sides.forEach((ch, i) => fill(c, ch, [i ? -0.79 : 0.4, -0.2, 0.39, 0.4], { bold: fat * 0.6 }));
  const px = c.getImageData(0, 0, S, S).data,
    a = new Uint8Array(S * S);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
  return a;
}

/** The stamp of a secret (an entry of the catalog), the same one everywhere: a picture if its seal has only one character. */
export const stampOf = (e) => ({
  shape: e.id === 'tengu' ? 'yatsude' : e.shape,
  text: e.seal,
  picture: [...e.seal].length === 1 && PICTURES[e.id] ? e.id : undefined,
  seed: hashString(e.id),
});
/** Everything press() needs for one stamp of S pixels. */
export function stampJob({ shape, text = '', S, seed = 1, positive = false, load, rough, plain, bold, tone, picture }) {
  const s = SHAPES[shape],
    frames = s.frames || (s.frame ? [s.frame] : positive ? [[0, 0.06]] : []);
  return {
    kind: 'press',
    size: S,
    field: fieldOf(shape),
    n: FIELD,
    cuts: cuts(shape, text, S, { positive, plain, bold, picture }),
    positive,
    frames,
    seed,
    load,
    rough,
    tone,
  };
}
export const blindJob = ({ shape, S, seed = 1, depth = 1 }) => ({
  kind: 'emboss',
  size: S,
  field: fieldOf(shape),
  n: FIELD,
  frames: SHAPES[shape].frames || (SHAPES[shape].frame ? [SHAPES[shape].frame] : []),
  seed,
  depth,
});

/** Characters for write(): large, each a little different in size, place and lean, as a hand sets them down. */
export function brushJob(text, { W, H, seed = 1, dry = 0.6, rows = 'v', ink }) {
  const c = pen(sheet(W, H)),
    chars = [...text],
    n = chars.length,
    r = makeRng(seed),
    boxes = [],
    v = rows === 'v';
  c.fillStyle = c.strokeStyle = '#fff';
  const long = v ? H : W,
    wide = v ? W : H,
    each = Math.min(long / (n + 0.2), wide / 1.2),
    used = each * n,
    unit = each; // room at the edges for a stroke that runs out
  chars.forEach((ch, i) => {
    const k = i === 0 ? 0.97 : 0.86 + r() * 0.1,
      q = each * k,
      along = (long - used) / 2 + each * (i + 0.5),
      across = wide / 2 + (r() - 0.5) * each * 0.09,
      x = v ? across : W - along,
      y = v ? along : across;
    c.save();
    c.translate(x, y);
    c.rotate((r() - 0.55) * 0.075);
    c.transform(1, -0.03 - r() * 0.03, 0, 1, 0, 0); // a right-handed brush climbs a little
    fill(c, ch, [-q / 2, -q / 2, q, q], { bold: q * 0.0075, most: 1.14 });
    c.restore();
    boxes.push([x - each * 0.56, y - each * 0.56, x + each * 0.56, y + each * 0.56]);
  });
  const px = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data,
    mask = new Uint8Array(px.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3];
  return { kind: 'write', w: c.canvas.width, h: c.canvas.height, mask, boxes, seed, dry, ink, unit };
}

/** A whole word in one go, for scripts whose letters lean on one another: as large as the box allows, climbing a little. A long
 *  name that has a joint is written in two lines. The brush face knows Greek and Cyrillic only at the width of a kanji, so those
 *  come from a sloping book face; the brush does the rest. */
export function lineJob(text, { W, H, seed = 1, dry = 0.6, ink }) {
  const c = pen(sheet(W, H)),
    book = /[\u0370-\u052f\u1f00-\u1fff]/.test(text),
    lines = halves(text);
  c.fillStyle = c.strokeStyle = '#fff';
  c.font = book ? 'italic 400 100px Georgia, "Noto Serif", "DejaVu Serif", "Times New Roman", serif' : FACE();
  if (/^[\p{Script=Latin}\p{M}\p{P}\s]+$/u.test(text)) c.letterSpacing = '-5px';
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  const all = lines.map((t) => {
    const m = c.measureText(t);
    return {
      t,
      l: m.actualBoundingBoxLeft,
      w: Math.max(20, m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
      a: m.actualBoundingBoxAscent,
      d: m.actualBoundingBoxDescent,
    };
  });
  const gap = 96,
    w = Math.max(...all.map((m) => m.w)),
    top = all[0].a,
    t = Math.max(30, top + all.at(-1).d + gap * (all.length - 1)),
    k = Math.min((W * 0.94) / w, (H * 0.84) / t, H / 95),
    right = RTL.test(text);
  c.translate(W / 2, H / 2);
  c.rotate(-0.035);
  c.scale(k, k);
  c.lineWidth = book ? 3.4 : 1.2;
  c.lineJoin = 'round';
  all.forEach((m, i) => {
    const x = (all.length > 1 ? (i ? w / 2 - m.w : -w / 2) : -m.w / 2) + m.l,
      y = -t / 2 + top + gap * i;
    c.strokeText(m.t, x, y);
    c.fillText(m.t, x, y);
  });
  const px = c.getImageData(0, 0, c.canvas.width, c.canvas.height).data,
    mask = new Uint8Array(px.length / 4);
  for (let i = 0; i < mask.length; i++) mask[i] = px[i * 4 + 3];
  return {
    kind: 'write',
    w: c.canvas.width,
    h: c.canvas.height,
    mask,
    boxes: [[0, 0, W, H]],
    seed,
    dry,
    ink,
    unit: Math.max(24, k * 70),
    across: right ? -1 : 1,
  };
}
const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
/** In two at the joint nearest to the middle, if the name is long enough to deserve it. */
function halves(t) {
  if ([...t].length < 11) return [t];
  let at = -1;
  for (const m of t.matchAll(/[\s-]/g)) if (Math.abs(m.index - t.length / 2) < Math.abs(at - t.length / 2)) at = m.index;
  return at > 1 && at < t.length - 2 ? [t.slice(0, at + 1).trim(), t.slice(at + 1).trim()] : [t];
}

/** Do a job here and now. */
export function run(job) {
  return { press, emboss, write }[job.kind](job);
}
export function toCanvas(pixels, w, h = w) {
  const cv = sheet(w, h);
  cv.getContext('2d').putImageData(new ImageData(pixels, w, h), 0, 0);
  return cv;
}

const scaleOf = (c) => {
  const m = c.getTransform();
  return Math.hypot(m.a, m.b) || 1;
};
/** The last few seals stay cut; every one is asked for several times a page. */
function once(key, make) {
  let v = kept.get(key);
  if (v) {
    kept.delete(key);
    kept.set(key, v);
    return v;
  }
  v = make();
  kept.set(key, v);
  if (kept.size > KEPT) kept.delete(kept.keys().next().value);
  return v;
}
const loaded = (text) => {
  try {
    return document.fonts.check('20px "Sancreek"', text);
  } catch {
    return true;
  }
};
function lay(c, cv, x, y, w, turn) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.imageSmoothingQuality = 'high';
  c.drawImage(cv, -w / 2, -w / 2, w, w);
  c.restore();
}

export function drawStamp(
  c,
  { shape, text = '', x = 0, y = 0, size, seed = 1, positive = false, turn, load, rough, plain, bold, tone, picture },
) {
  const s = typeof seed === 'string' ? hashString(seed) : seed >>> 0,
    w = size * PAD,
    S = clamp(Math.round(w * scaleOf(c)), 20, 900);
  const cv = once(`${shape}|${text}|${S}|${s}|${positive}|${load}|${plain}|${picture}|${loaded(text)}`, () =>
    toCanvas(run(stampJob({ shape, text, S, seed: s, positive, load, rough, plain, bold, tone, picture })), S),
  );
  lay(c, cv, x, y, w, turn ?? (makeRng(s ^ 0x5ea1)() - 0.5) * 0.16);
}

// ---- somebody's own seal ------------------------------------------------------------------------------------------------
const graphemes = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('en', { granularity: 'grapheme' }) : null;
/** What a name's seal says: one character of a Japanese, Chinese or Korean name, else its first letter. */
export function initial(name) {
  const t = String(name ?? '')
      .normalize('NFC')
      .trim(),
    first = (graphemes ? [...graphemes.segment(t)].map((g) => g.segment) : [...t]).find((g) => /\p{L}/u.test(g)) || '福';
  const up = first.toLocaleUpperCase();
  return [...up.normalize('NFC')].length > [...first].length ? first : up;
}
/** Which stone a name was given: round, square or oval, cut away or left standing. Written the same way in capitals, it is the same name. */
export function stoneOf(name, seed = name) {
  const id = String(seed ?? '')
      .normalize('NFKC')
      .trim()
      .toLowerCase(),
    h = hashString(`hanko:${id || '福'}`),
    r = makeRng(h),
    text = initial(name),
    cjk = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff]/.test(text);
  return {
    text,
    seed: h,
    shape: r.pick(cjk ? ['square', 'round', 'square', 'oval'] : ['square', 'round', 'square', 'round']),
    positive: r() < 0.42,
    turn: (r() - 0.5) * 0.1,
  };
}
export function drawHanko(c, { name, x = 0, y = 0, size = 48, seed, turn }) {
  const s = stoneOf(name, seed ?? name);
  drawStamp(c, {
    shape: s.shape,
    text: s.text,
    x,
    y,
    size,
    seed: s.seed,
    positive: s.positive,
    turn: turn ?? s.turn,
    load: 1.12,
    bold: s.positive ? 0.03 : 0.022,
  });
}
