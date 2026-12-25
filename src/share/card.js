import { HAND, READ, SHOW, wrapText } from '../core/ink.js';
import { useById } from '../../shared/uses.js';
import { WEIGHT, lay, ownBrand } from '../ui/book/brands.js';
import { letterOf } from '../ui/book/burn.js';
import { sheet, shade, tooth } from './print.js';
import { massif, spruce, wood } from '../ui/postcard/cuts.js';
import { Press } from '../ui/postcard/press.js';
import { Word } from './letters.js';

// The card one sends: "Greetings from CALGARY", printed from nine blocks, and before the mountains, in the snow, the visitor's own globe as it stands on the desk
// now. A line in their own words under it, their name, and if they like a ticket that says what they voted for.
export const FORMATS = {
  '4:5': { w: 1440, h: 1800, label: 'Post', note: '4 to 5' },
  '9:16': { w: 1080, h: 1920, label: 'Story', note: '9 to 16' },
  '3:2': { w: 1800, h: 1200, label: 'Print', note: '6 by 4 inches' },
};
/** How the card begins. `year` is what it says by itself in the first two weeks of January. */
export const HAILS = { greetings: 'Greetings from', christmas: 'Merry Christmas from', year: 'Happy New Year from' };
export const LINE = 'Wish you were here.';

/** Where things are. A card is 900 wide here, whatever its size. globe: its middle, its top, its width. word: see letters.js. */
export const PLAN = {
  '4:5': {
    high: 1125,
    word: { x: 450, y: 420, w: 772, high: 314, low: 204 },
    hail: [450, 125, 76],
    horizon: 800,
    peaks: 556,
    globe: [450, 413, 540],
    trees: [[52, 886, 150], [118, 858, 104], [774, 846, 112], [846, 866, 170]],
    ice: 970, //                       below this the snow is left white, to write on
    line: { x: 62, y: 1040, w: 460, size: 60, rows: 2 },
    name: { x: 838, y: 1036, w: 270, size: 100 },
    small: 1086,
    ticket: [732, 890, 250],
  },
  '9:16': {
    high: 1600,
    word: { x: 450, y: 560, w: 772, high: 330, low: 214 },
    hail: [450, 254, 80],
    horizon: 1040,
    peaks: 730,
    globe: [450, 552, 640],
    trees: [[52, 1186, 150], [118, 1135, 104], [774, 1113, 112], [846, 1152, 170], [46, 1612, 232], [142, 1604, 160], [862, 1612, 248], [752, 1606, 140], [664, 1600, 90], [226, 1602, 100]],
    ice: 1212,
    line: { x: 70, y: 1298, w: 440, size: 62, rows: 2 },
    name: { x: 830, y: 1294, w: 280, size: 106 },
    small: 1352,
    ticket: [716, 1136, 262],
  },
  '3:2': {
    high: 600,
    word: { x: 450, y: 284, w: 790, high: 214, low: 136 },
    hail: [450, 84, 50],
    horizon: 408,
    peaks: 300,
    globe: [672, 268, 296],
    trees: [[846, 446, 74], [872, 462, 100], [44, 422, 56]],
    ice: 424,
    line: { x: 56, y: 488, w: 420, size: 48, rows: 2 },
    name: { x: 58, y: 546, w: 210, size: 54, left: true },
    small: 568,
    ticket: [470, 366, 176],
  },
}; // prettier-ignore
const ORDER = ['gold', 'rust', 'ice', 'sky', 'denim', 'pine', 'red', 'night', 'ink'];
const { PI, max, min, round } = Math;

/** The largest size at which a text goes into one row, or else into two even ones, which are a little smaller. */
function rowsOf(c, text, { w, size, rows }, face) {
  const type = (s) => (c.font = `500 ${s}px ${face}`),
    wide = (s, t) => (type(s), c.measureText(t).width);
  const one = min(size, (size * w) / max(1, wide(size, text)));
  if (rows < 2 || one > size * 0.72) return { lines: [text], size: max(one, size * 0.5) };
  for (let s = size * 0.87; ; s *= 0.95) {
    type(s);
    let lines = wrapText(c, text, w);
    if ((lines.length > rows || lines.some((l) => c.measureText(l).width > w)) && s > size * 0.45) continue;
    // as narrow as it goes without another row: then the rows are even
    for (let v = w * 0.97; v > w * 0.4; v *= 0.97) {
      const more = wrapText(c, text, v);
      if (more.length > lines.length || more.some((l) => c.measureText(l).width > v)) break;
      lines = more;
    }
    return { lines: lines.slice(0, rows + 1), size: s };
  }
}
const dateText = (d) =>
  new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Etc/GMT+6' }).format(d);

/** Everything on the card but the globe, as a print of nine blocks still to be proofed. gh: how tall the globe will be. words: false leaves out all that is written by hand. */
export function blocks(ctx, format, { hail = 'greetings', line = LINE, words = true, width = FORMATS[format].w, gh = 0 } = {}) {
  const plan = PLAN[format],
    { owner, clock, eggs } = ctx,
    name = owner.firstName,
    word = new Word(plan.word),
    H = plan.high,
    foot = plan.horizon,
    up = foot - plan.peaks,
    said = HAILS[hail] ?? HAILS.greetings,
    mark = ownBrand(eggs.own?.style ?? 'rocking', eggs.own?.letter || letterOf(name)),
    s = new Press(width, `greetings ${format}`, { w: 900, h: H }),
    [gx, gy, gw] = plan.globe,
    far = massif([[20, foot - up * 0.6, -90, 130], [214, foot - up * 0.72, 100, 330], [470, foot - up * 0.6, 340, 600], [676, foot - up * 0.74, 560, 800], [880, foot - up * 0.66, 770, 1000]], foot, { seed: 'card far' }),
    near = massif([[100, foot - up * 0.86, -40, 236], [306, foot - up * 0.56, 200, 420], [598, foot - up * 0.52, 480, 700], [806, foot - up, 650, 950]], foot, { seed: 'card near' }); // prettier-ignore
  gh ||= gw * 1.01;
  s.jobs = [];
  for (const ink of ORDER)
    s.print(ink, (p) => {
      const { c, r } = p;
      if (ink === 'gold') {
        p.rays(gx, gy + gh * 0.44, gw * 0.3, 1500, 44, { share: 0.5 });
        p.away(() => {
          far.all(p);
          near.all(p);
          p.box(0, foot - 3, 900, H);
        });
      }
      if (ink === 'denim') {
        far.shade(p, { line: 1.6, cracks: false });
        p.away(() => {
          near.all(p);
          p.chatter(0, foot - up, 900, up, { n: 26, long: [30, 90], thick: [0.8, 1.8], tilt: 0.7 });
        });
        near.shade(p, { line: 2 });
      }
      if (ink === 'ice') {
        // snow is what is not printed: only its shadows are
        p.chatter(0, foot + 12, 900, plan.ice - foot - 12, { n: round((plan.ice - foot) / 4), long: [50, 190], thick: [1.4, 4] });
        if (H - plan.small > 90) p.chatter(0, plan.small + 26, 900, H - plan.small - 60, { n: 22, long: [60, 200], thick: [1.6, 4.4] });
        const t = min(1, up / 200);
        p.blob([[-20, foot + 5], [150, foot - 2], [330, foot + 7], [560, foot + 2], [760, foot + 8], [920, foot], [920, foot + 13 * t], [700, foot + 22 * t], [420, foot + 15 * t], [180, foot + 20 * t], [-20, foot + 16 * t]]); // prettier-ignore
      }
      if (ink === 'pine') {
        const t = min(1, up / 240);
        wood(p, [[-10, foot + 4], [140, foot + 3], [262, foot + 6]], 46 * t, { seed: 'card west' }); // prettier-ignore
        wood(p, [[640, foot + 6], [780, foot + 3], [912, foot + 5]], 50 * t, { seed: 'card east' }); // prettier-ignore
        for (const [x, y, q] of plan.trees) spruce(p, x, y, q, r);
      }
      word.clear(p);
      word.print(p, ink);
      if (!words) return;
      if (ink === 'night') {
        hang(p, said, ...plan.hail, word);
        const when = dateText(clock.date?.() ?? new Date(clock.now())),
          where = ctx.site ?? location.host;
        if (plan.name.left) p.type(`${when}   ${where}`, plan.name.x, plan.small, 14, { face: READ, align: 'left', wide: 400 });
        else p.type(when, 62, plan.small, 17, { face: READ, align: 'left' }).type(where, 838, plan.small, 17, { face: READ, align: 'right', wide: 420 }); // prettier-ignore
      }
      if (ink === 'denim') {
        const { lines, size } = rowsOf(c, line, { ...plan.line, w: min(plan.line.w, signature(c).room) }, HAND);
        lines.forEach((t, i) => p.type(t, plan.line.x, plan.line.y - (lines.length - 1 - i) * size * 0.92, size, { face: HAND, weight: 500, align: 'left' })); // prettier-ignore
      }
      if (ink === 'red') {
        const { x, y, w: wide, size, left } = plan.name,
          { a, long, b, at } = signature(c);
        p.type(name, x, y, size, { face: HAND, weight: 500, align: left ? 'left' : 'right', wide });
        p.line([[a - 6, y + size * 0.16], [a + long * 0.4, y + size * 0.11], [a + long + 4, y + size * 0.14]], size * 0.035); // prettier-ignore
        brand(p, mark, at, y - size * 0.24, b);
      }
    });
  /** The name, its brand beside it, and the room they leave for the line. */
  function signature(c) {
    const { x, w: wide, size, left } = plan.name;
    c.font = `500 ${size}px ${HAND}`;
    const long = min(wide, c.measureText(name).width),
      a = left ? x : x - long,
      b = size * 0.82,
      at = left ? a + long + b * 0.95 : a - b * 0.85;
    return { a, long, b, at, room: left ? 900 : at - b * 0.75 - plan.line.x };
  }
  return s;
}

/**
 * ctx: owner, clock, eggs, ink. shot: { picture, outline, box, whole }, whole: the globe on nothing; otherwise a view from inside.
 * hail: which of HAILS, line: the visitor's words, tell: the ballot, if the card may say what they voted for.
 */
export async function composeCard(ctx, format, shot, { hail, line, tell = null, pause = async () => {} } = {}) {
  const { w, h } = FORMATS[format],
    plan = PLAN[format],
    [gx, gy, gw] = plan.globe,
    gh = gw * (shot.whole ? shot.box.h / shot.box.w : 1);
  await ctx.ink.loadGlyphs(`${HAILS[hail] ?? ''}${line}${ctx.owner.firstName}${tell?.idea ?? ''}`);
  const s = blocks(ctx, format, { hail, line, gh });
  await s.proof(pause);
  const card = s.el,
    c = card.getContext('2d'),
    k = w / 900;
  c.imageSmoothingQuality = 'high';
  c.save();
  c.scale(k, k);
  if (shot.whole) {
    const g = sheet(shot.picture.width, shot.picture.height),
      d = g.getContext('2d'),
      b = shot.box,
      z = gw / b.w,
      x = gx - (b.x + b.w / 2) * z,
      y = gy - b.y * z,
      low = gy + gh;
    d.drawImage(shot.picture, 0, 0);
    d.globalCompositeOperation = 'destination-in';
    d.drawImage(shot.outline, 0, 0);
    c.globalCompositeOperation = 'multiply';
    shade(c, gx + gw * 0.06, low - gw * 0.05, gw * 0.62, gw * 0.1, 0.5);
    shade(c, gx + gw * 0.02, low - gw * 0.04, gw * 0.5, gw * 0.055, 0.9);
    c.globalCompositeOperation = 'source-over';
    c.drawImage(g, x, y, g.width * z, g.height * z);
    g.width = 0;
  } else inside(c, shot.picture, gx, gy + gw / 2, gw * 0.47);
  if (tell) ticket(c, tell, tell.number, ...plan.ticket, k);
  c.restore();
  tooth(c, w, h);
  return card;
}

/** Handwriting that lies in the saddle: it hangs a little, as the roof does. (x, y): the middle of its foot. */
function hang(p, text, x, y, size, word) {
  const { c } = p;
  c.save();
  c.font = `500 ${size}px ${HAND}`;
  size *= min(1, 515 / c.measureText(text).width);
  c.font = `500 ${size}px ${HAND}`;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  const long = c.measureText(text).width,
    line = (a) => y + (word.top(a) - word.top(x)) * 0.62;
  for (let i = 0, last = 0; i < text.length; i++) {
    const at = c.measureText(text.slice(0, i + 1)).width, // as the whole is written, with the joins between the letters
      wide = at - last,
      mid = x - long / 2 + last + wide / 2;
    c.save();
    c.translate(mid, line(mid));
    c.rotate(Math.atan((line(mid + 4) - line(mid - 4)) / 8));
    c.fillText(text[i], -wide / 2, 0);
    c.restore();
    last = at;
  }
  c.restore();
}

/** A brand, stamped on with a rubber one: in the ink of the block. */
function brand(p, { strokes, glyph }, x, y, size) {
  const { c } = p,
    z = size / 100;
  c.save();
  c.translate(x, y);
  c.rotate(-0.06);
  c.scale(z, z);
  c.lineWidth = WEIGHT;
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  lay(c, strokes);
  c.stroke();
  if (glyph) {
    const [gx, gy, gh, turn = 0] = glyph.seat;
    p.type(glyph.ch, gx, gy + gh * 0.36, gh, { face: SHOW, turn: (turn * PI) / 180 });
  }
  c.restore();
}

/** From inside: a round picture, and a lasso about it. */
function inside(c, picture, x, y, r) {
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, PI * 2);
  c.clip();
  c.drawImage(picture, x - r, y - r, r * 2, r * 2);
  const g = c.createRadialGradient(x, y, r * 0.88, x, y, r);
  g.addColorStop(0, 'rgba(20,14,10,0)');
  g.addColorStop(1, 'rgba(20,14,10,.4)');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
  const thick = r * 0.062,
    n = round((PI * 2 * r) / (thick * 0.62));
  c.save();
  c.shadowColor = 'rgba(40,24,10,.5)';
  c.shadowBlur = thick * 1.4;
  c.shadowOffsetY = thick * 0.6;
  c.lineWidth = thick * 1.02;
  c.strokeStyle = '#6d4a24';
  c.beginPath();
  c.arc(x, y, r, 0, PI * 2);
  c.stroke();
  c.restore();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * PI * 2;
    c.save();
    c.translate(x + Math.cos(a) * r, y + Math.sin(a) * r);
    c.rotate(a + 0.62);
    c.fillStyle = i % 3 ? '#d9b478' : '#e8cb95';
    c.beginPath();
    c.ellipse(0, 0, thick * 0.6, thick * 0.25, 0, 0, PI * 2);
    c.fill();
    c.restore();
  }
}

/** The ticket that tells: what the visitor voted for, and the number of their lamp. (x, y): its middle, w: its width. */
function ticket(c, { use, idea }, number, x, y, w, k) {
  const h = w * 0.46,
    s = new Press(round(w * k * 1.5), 'ticket', { w: 300, h: 138, margin: 0 }),
    title = use === 'own' && idea ? idea : (useById[use]?.title ?? ''),
    face = use === 'own' && idea ? HAND : SHOW;
  s.print('red', (p) => {
    p.box(56, 10, 236, 27);
    p.away(() => p.type('THIS ONE GETS MY VOTE', 174, 29.5, 16.5, { face: READ, weight: 600, gap: 0.6, wide: 216 }));
    p.c.lineWidth = 1.6;
    p.c.strokeRect(56, 10, 236, 118);
    p.type(number ? `No. ${number}` : 'ONE VOTE', 33, 69, 19, { face: SHOW, turn: -PI / 2, wide: 104 });
  });
  s.print('night', (p) => {
    const { lines, size } = rowsOf(p.c, title, { w: 214, size: face === SHOW ? 33 : 40, rows: 2 }, face);
    lines.forEach((t, i) => p.type(t, 174, 90 + size * 0.05 + (i - (lines.length - 1) / 2) * size * 1.02, size, { face }));
  });
  const e = s.el.getContext('2d'),
    q = s.k;
  e.save();
  e.scale(q, q);
  e.globalCompositeOperation = 'destination-out';
  const hole = (a, b, r) => {
    e.beginPath();
    e.arc(a, b, r, 0, PI * 2);
    e.fill();
  };
  for (let i = 0; i <= 15; i++) for (const a of [0, 300]) hole(a, (138 * i) / 15, 3);
  for (let i = 0; i < 12; i++) hole(48, 8 + i * 11.2, 1.5);
  e.restore();
  c.save();
  c.translate(x, y);
  c.rotate(-0.075);
  c.shadowColor = 'rgba(30,18,8,.55)';
  c.shadowBlur = 14 * k;
  c.shadowOffsetY = 5 * k;
  c.drawImage(s.el, -w / 2, -h / 2, w, h);
  c.restore();
  s.el.width = 0;
}

/** The box that holds everything drawn on a canvas. */
export function inked(cv, least = 20) {
  const q = max(1, Math.floor(max(cv.width, cv.height) / 256)),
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
