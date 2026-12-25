import { READ, SHOW } from '../../core/ink.js';
import { makeRng } from '../../core/random.js';

// The type of the show poster, set the way a printer sets it: every line fills its measure, in letters of wood that are narrow or wide as they have to be.
//
//   set(w, h, { name, below }) -> { canvas, unit, bed, win }        w, h: the sheet in pixels   below: pixels at its foot that something else covers
//
// One canvas holds three plates at once: its red says where red ink lies, its green where blue ink lies, its blue where black ink lies.
// bed: the part of the sheet that rays may fill; win: where the picture goes. Both [left, bottom, width, height] in parts of the sheet, y up.
// All sizes below are in units: a sheet is about nine hundred of them high, lying down.
const RED = '#f00',
  BLUE = '#0f0',
  BLACK = '#00f',
  ALL = '#fff';
const BUT = { [RED]: '#0ff', [BLUE]: '#f0f', [BLACK]: '#ff0', [ALL]: '#000' }; // what takes the ink of one plate away again
const FACE = { show: `400 100px ${SHOW}`, read: `600 100px ${READ}` };
const SINGLE =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Common}\p{Script=Inherited}]+$/u; // in other scripts the letters of a word hold on to each other
const LONGEST = 2400; // pixels of canvas along the longer side

export const TITLE = ['The', 'Saddledome'],
  TOWN = ['Calgary,', 'Alberta'],
  ASIDE = [
    ['Snow', 'nightly'],
    ['Shake', 'well'],
  ];
export const WORDS = [...TITLE, ...TOWN, ...ASIDE.flat()].join(' ').toUpperCase();
const caps = (s) => s.toLocaleUpperCase();
const cut = (s) => (Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map((g) => g.segment) : [...s]);

export function set(w, h, { name, below = 0 }) {
  const unit = Math.min(h, w * 1.35) / 900,
    k = Math.min(1, LONGEST / Math.max(w, h)) * unit, // canvas pixels per unit
    W = w / unit,
    H = h / unit,
    foot = H - below / unit; // everything is set above this line
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(W * k), height: Math.round(H * k) }),
    c = canvas.getContext('2d'),
    r = makeRng(`poster:${name}`);
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(k, k);
  c.lineJoin = 'round';
  c.textBaseline = 'alphabetic';

  const add = (ink) => {
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = c.strokeStyle = ink;
    },
    take = (ink) => {
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = c.strokeStyle = BUT[ink];
    };

  /** One line of type in the box x, y, w, h. thin, wide: how far a letter may be squeezed or stretched. Returns the box it really fills. */
  function line(
    text,
    x,
    y,
    w,
    h,
    { face = 'read', ink = BLACK, thin = 0.4, wide = 1.6, loose = 0, shade = null, deep = 6, gap = 1.6, off = false } = {},
  ) {
    c.font = FACE[face];
    const one = SINGLE.test(text) ? cut(text) : [text],
      m = c.measureText(text),
      up = m.actualBoundingBoxAscent,
      high = up + m.actualBoundingBoxDescent,
      long = m.width + loose * 100 * (one.length - 1);
    let sx = w / long,
      sy = h / high;
    if (sx > wide * sy) sx = wide * sy;
    if (sx < thin * sy) sy = sx / thin;
    const x0 = x + (w - long * sx) / 2,
      y0 = y + (h - high * sy) / 2 + up * sy;
    let before = '';
    const letters = one.map((ch, i) => {
      const at = c.measureText(before).width + loose * 100 * i;
      before += ch;
      return { ch, x: x0 + at * sx, y: y0 + r.range(-0.7, 0.7), a: r.range(-0.004, 0.004), sy: sy * r.range(0.994, 1.006) }; // no two blocks are quite level
    });
    const each = (dx, dy, wide = 0) => {
      for (const l of letters) {
        c.save();
        c.translate(l.x + dx, l.y + dy);
        c.rotate(l.a);
        c.scale(sx, l.sy);
        c.fillText(l.ch, 0, 0);
        if (wide) {
          c.lineWidth = (2 * wide) / Math.sqrt(sx * sy);
          c.strokeText(l.ch, 0, 0);
        }
        c.restore();
      }
    };
    if (shade) {
      // letters with a side to them: the shade is on a plate of its own, and a hair of paper is left between the two
      add(shade);
      for (let d = 1; d <= deep; d++) each(d, d);
      take(shade);
      each(0, 0, gap);
    }
    if (off) take(ink);
    else add(ink);
    each(0, 0);
    return { x: x0, w: long * sx, y: y0 - up * sy, h: high * sy };
  }
  /** A strip of brass or wood, never quite straight. */
  function rule(x0, x1, y, thick, ink) {
    add(ink);
    c.beginPath();
    const n = Math.max(2, Math.round((x1 - x0) / 70)),
      edge = (i, s) => c.lineTo(x0 + ((x1 - x0) * i) / n, y + (s * thick) / 2 + r.range(-0.35, 0.35));
    for (let i = 0; i <= n; i++) edge(i, -1);
    for (let i = n; i >= 0; i--) edge(i, 1);
    c.fill();
  }
  function star(x, y, size, ink, { off = false, turn = 0 } = {}) {
    if (off) take(ink);
    else add(ink);
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 + turn,
        q = size * (i % 2 ? 0.42 : 1);
      c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q);
    }
    c.fill();
  }
  /** Two short lines, a little askew, like something the printer had room for. */
  function aside([a, b], x, y, size, turn, ink = BLACK) {
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    const w = size * 5;
    line(caps(a), -w / 2, -size * 1.12, w, size, { ink, thin: 0.8, wide: 1.05, loose: 0.04 });
    line(caps(b), -w / 2, size * 0.12, w, size, { ink, thin: 0.8, wide: 1.05, loose: 0.04 });
    c.restore();
  }

  // ---- the frame: a stout line and a fine one, hollowed at the corners round a star
  const M = 22;
  const frame = (m, thick, ink, hollow) => {
    add(ink);
    c.lineWidth = thick;
    const x0 = m,
      y0 = m,
      x1 = W - m,
      y1 = foot - m,
      q = hollow;
    c.beginPath();
    c.moveTo(x0 + q, y0);
    c.lineTo(x1 - q, y0);
    c.arc(x1, y0, q, Math.PI, Math.PI / 2, true);
    c.lineTo(x1, y1 - q);
    c.arc(x1, y1, q, -Math.PI / 2, Math.PI, true);
    c.lineTo(x0 + q, y1);
    c.arc(x0, y1, q, 0, -Math.PI / 2, true);
    c.lineTo(x0, y0 + q);
    c.arc(x0, y0, q, Math.PI / 2, 0, true);
    c.closePath();
    c.stroke();
  };
  frame(M, 7, BLUE, 30);
  frame(M + 10, 2, RED, 27);
  for (const [x, y] of [
    [M + 3, M + 3],
    [W - M - 3, M + 3],
    [M + 3, foot - M - 3],
    [W - M - 3, foot - M - 3],
  ])
    star(x, y, 13, RED);

  const who = caps(name),
    tall = W < H * 1.2,
    x0 = M + 28,
    x1 = W - x0,
    wide = x1 - x0;
  let bed, win;
  if (tall) {
    // ---- standing: the picture between the house above and the star of the evening below
    const mid = W / 2;
    let y = M + 26;
    const the = line(caps(TITLE[0]), mid - 70, y, 140, 34, { face: 'show', ink: BLACK, thin: 0.8, wide: 1.3, loose: 0.12 });
    for (const s of [-1, 1]) {
      const a = mid + s * (the.w / 2 + 26);
      star(a, y + 17, 12, RED);
      rule(Math.min(a + s * 20, s < 0 ? x0 + 34 : x1 - 34), Math.max(a + s * 20, s < 0 ? x0 + 34 : x1 - 34), y + 13, 5, BLUE);
      rule(Math.min(a + s * 20, s < 0 ? x0 + 34 : x1 - 34), Math.max(a + s * 20, s < 0 ? x0 + 34 : x1 - 34), y + 21, 2, BLUE);
    }
    y += 46;
    const tower = Math.min(190, H * 0.142);
    line(caps(TITLE[1]), x0, y, wide - 5, tower, { face: 'show', ink: RED, thin: 0.3, shade: BLUE, deep: 5 });
    y += tower + 20;
    rule(x0, x1, y, 5, BLUE);
    rule(x0, x1, y + 8, 2, RED);
    y += 14;
    const top = y;
    // from the foot up
    let b = foot - M - 38;
    const bar = 56;
    add(RED);
    c.beginPath();
    c.rect(x0, b - bar, wide, bar);
    c.fill();
    const town = line(TOWN.map(caps).join(' '), x0 + 62, b - bar + 13, wide - 124, bar - 26, {
      ink: RED,
      off: true,
      thin: 0.7,
      wide: 1.25,
      loose: 0.05,
    });
    for (const s of [-1, 1]) star(mid + s * (town.w / 2 + 34), b - bar / 2, 15, RED, { off: true });
    b -= bar + 14;
    const big = Math.min(150, H * 0.11);
    line(who, x0, b - big, wide - 5, big, { face: 'show', ink: BLUE, thin: 0.42, wide: 1.5, shade: RED, deep: 5 });
    b -= big + 16;
    rule(x0, x1, b, 2, RED);
    rule(x0, x1, b - 8, 5, BLUE);
    b -= 14;
    bed = [x0, top, wide, b - top];
    win = [x0, top + 10, wide, b - top - 14];
    const q = Math.min(1, (b - top) / 620);
    aside(ASIDE[0], x0 + 74, top + 70 * q, 21, -0.13);
    aside(ASIDE[1], x1 - 74, top + 70 * q, 21, 0.13);
  } else {
    // ---- lying down: the picture in the middle, who and where on either side
    const y = M + 28,
      high = 172,
      side = 126;
    const the = line(caps(TITLE[0]), x0 + 6, y + 62, side - 26, 48, { face: 'show', ink: BLACK, thin: 0.6, wide: 1.4 });
    for (const [q, thick] of [
      [the.y - 14, 5],
      [the.y - 22, 2],
      [the.y + the.h + 14, 5],
      [the.y + the.h + 22, 2],
    ])
      rule(x0 + 6, x0 + side - 20, q, thick, BLUE);
    star(x0 + side / 2 - 7, the.y - 44, 15, RED);
    star(x0 + side / 2 - 7, the.y + the.h + 44, 15, RED);
    line(caps(TITLE[1]), x0 + side, y, wide - side - 7, high, {
      face: 'show',
      ink: RED,
      thin: 0.42,
      wide: 1.9,
      shade: BLUE,
      deep: 7,
      gap: 2,
    });
    const top = y + high + 34;
    rule(x0, x1, top - 14, 5, BLUE);
    rule(x0, x1, top - 6, 2, RED);
    const b = foot - M - 20;
    bed = [x0 - 10, top, wide + 20, b - top];
    const space = Math.min((b - top) * 1.12, wide * 0.52), // for the picture
      room = Math.min(430, (wide - space) / 2 - 26),
      mid = top + (b - top) * 0.45;
    win = [W / 2 - space / 2, top + 8, space, b - top - 10];
    const left = (x0 + W / 2 - space / 2) / 2,
      right = W - left;
    const block = (x, rows, small) => {
      const gap = 14,
        sum = rows.reduce((a, q) => a + q.h + gap, 0);
      let at = mid - sum / 2;
      rule(x - room / 2, x + room / 2, at - 14, 5, RED);
      rule(x - room / 2, x + room / 2, at - 22, 2, RED);
      star(x, at - 52, 20, BLUE);
      for (const q of rows) {
        line(q.text, x - room / 2, at, room - 6, q.h, { face: q.face, ink: BLUE, thin: 0.42, wide: 1.5, shade: RED, deep: 5 });
        at += q.h + gap;
      }
      rule(x - room / 2, x + room / 2, at, 5, RED);
      rule(x - room / 2, x + room / 2, at + 8, 2, RED);
      line(small.map(caps).join(' '), x - room / 2, at + 26, room, 25, { ink: BLACK, thin: 0.8, wide: 1.1, loose: 0.1 });
    };
    block(left, [{ text: who, h: 150, face: 'show' }], ASIDE[0]);
    block(right, [{ text: caps(TOWN[0]), h: 68, face: 'show' }, { text: caps(TOWN[1]), h: 68, face: 'show' }], ASIDE[1]); // prettier-ignore
  }
  const part = ([x, y, w, h]) => [x / W, 1 - (y + h) / H, w / W, h / H];
  return { canvas, unit, bed: part(bed), win: part(win) };
}
