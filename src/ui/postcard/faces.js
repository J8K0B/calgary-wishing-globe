import { HAND, READ, SHOW } from '../../core/ink.js';
import { ROCKING_C } from '../icons.js';
import { cardById } from '../../rites/postcards.js';
import { howler, range } from './cuts.js';
import { INK, Press } from './press.js';
import { printed } from './pictures.js';

// What the post is made of: the front of a postcard, the side with the address, the stamp and its postmark, and the envelope of a letter. All of it is canvas.
//   front(ctx, id, width, day)  -> promise of a canvas of its own           day: when it came, '2026-12-26'
//   address(ctx, id, day)     -> the written side, as it is seen for a moment while the card turns over in the air
//   envelope(ctx)             -> { front, back, ratio }
//   stamp(width)   postmark(width, day)
const { sin, cos, PI } = Math;
const canvas = (w, h, cls) =>
  Object.assign(document.createElement('canvas'), { width: Math.round(w), height: Math.round(h), className: cls ?? '' });
const copy = (from, cls) => {
  const c = canvas(from.width, from.height, cls);
  c.getContext('2d').drawImage(from, 0, 0);
  return c;
};
export async function front(ctx, id, width = 1200, day = ctx.clock.dayKey()) {
  const name = ctx.owner?.firstName || '';
  await ctx.ink.loadGlyphs(name, SHOW);
  return copy(await printed(id, width, { name, year: +day.slice(0, 4) }), 'card-front');
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

/** Postage: one howl. */
let stamped = null;
function theStamp() {
  if (stamped) return stamped;
  const W = 62,
    H = 78,
    s = new Press(372, 'stamp', { w: W, h: H, margin: 6 });
  s.print('gold', (p) => p.disc(33, 27, 14.5));
  s.print('red', (p) => {
    p.box(6, 6, 50, 66);
    p.away(() => {
      p.disc(33, 27, 14.5);
      for (const [x, y] of [[13, 14], [51, 12], [12, 33], [50.5, 42], [16, 45]]) p.star(x, y, 4, 2.1, 0.6); // prettier-ignore
      p.type('ONE HOWL', 31, 69.2, 8.6, { gap: 0.4, wide: 45 });
    });
  });
  s.print('ink', (p) => {
    p.ground([[7, 57], [20, 55.5], [38, 56], [55, 58]], { foot: 61 }); // prettier-ignore
    howler(p, 27, 57.4, 27);
  });
  // the teeth
  const c = s.el.getContext('2d');
  c.save();
  c.scale(s.k, s.k);
  c.globalCompositeOperation = 'destination-out';
  const hole = (x, y) => {
    c.beginPath();
    c.arc(x, y, 1.55, 0, PI * 2);
    c.fill();
  };
  for (let i = 0; i <= 12; i++) for (const y of [0, H]) hole((W * i) / 12, y);
  for (let i = 1; i < 15; i++) for (const x of [0, W]) hole(x, (H * i) / 15);
  c.restore();
  return (stamped = s.el);
}
export const stamp = () => copy(theStamp(), 'card-stamp');

/** A ring with the day in it, and four waves. day: '2026-12-26' */
function drawPostmark(c, x, y, r, day, ink = INK.night) {
  const [year, month, date] = day.split('-').map(Number);
  c.save();
  c.translate(x, y);
  c.rotate(-0.14);
  c.globalAlpha = 0.78;
  c.strokeStyle = c.fillStyle = ink;
  c.lineWidth = r * 0.05;
  for (const k of [1, 0.64]) {
    c.beginPath();
    c.arc(0, 0, r * k, 0, PI * 2);
    c.stroke();
  }
  c.font = `600 ${r * 0.27}px ${READ}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const round = (text, a, side) => {
    const letters = [...text],
      w = letters.map((l) => c.measureText(l).width + r * 0.035),
      all = w.reduce((s, v) => s + v, 0),
      R = r * 0.82;
    let at = -all / 2;
    letters.forEach((l, i) => {
      const t = a + (side * (at + w[i] / 2)) / R;
      at += w[i];
      c.save();
      c.translate(sin(t) * R, -cos(t) * R);
      c.rotate(side > 0 ? t : t + PI);
      c.fillText(l, 0, 0);
      c.restore();
    });
  };
  round('CALGARY', 0, 1);
  round('ALBERTA', PI, -1);
  c.font = `600 ${r * 0.36}px ${READ}`;
  c.fillText(`${MONTHS[month - 1]} ${date}`, 0, -r * 0.16);
  c.font = `400 ${r * 0.34}px ${READ}`;
  c.fillText(String(year), 0, r * 0.24);
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    for (let j = 0; j <= 24; j++) c[j ? 'lineTo' : 'moveTo'](r * (1.08 + j * 0.075), r * (-0.48 + i * 0.32) + sin(j * 0.78) * r * 0.075);
    c.stroke();
  }
  c.restore();
}
export function postmark(day) {
  const c = canvas(420, 220, 'card-mark'),
    x = c.getContext('2d');
  drawPostmark(x, 108, 112, 96, day);
  return c;
}

/** Lines that fit into `wide`. */
function lines(c, text, wide) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    const more = line ? `${line} ${word}` : word;
    if (line && c.measureText(more).width > wide) {
      out.push(line);
      line = word;
    } else line = more;
  }
  return [...out, line];
}
const by = (c, text, x, y, size, wide = 9999, turn = 0) => {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.font = `500 ${size}px ${HAND}`;
  c.fillStyle = INK.night;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  const w = c.measureText(text).width;
  if (w > wide) c.scale(wide / w, wide / w);
  c.fillText(text, 0, 0);
  c.restore();
};
/** A paw, pressed onto the paper with a little ink: k = how wide. */
export function paw(c, x, y, k, turn = 0.2) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(k, k);
  for (const [a, b, r, q, t] of [
    [0, 0.16, 0.26, 0.22, 0],
    [-0.33, -0.1, 0.11, 0.16, -0.4],
    [-0.12, -0.3, 0.115, 0.17, -0.12],
    [0.13, -0.3, 0.115, 0.17, 0.12],
    [0.34, -0.09, 0.11, 0.16, 0.4],
  ]) {
    // prettier-ignore
    c.beginPath();
    c.ellipse(a, b, r, q, t, 0, PI * 2);
    c.fill();
  }
  c.restore();
}

/** The written side. */
export async function address(ctx, id, day = ctx.clock.dayKey(), width = 1000) {
  const name = ctx.owner?.firstName || '',
    { back } = cardById[id];
  await ctx.ink.loadGlyphs(`${name}${back}`, HAND);
  const s = new Press(width, `back ${id}`),
    c = s.el.getContext('2d');
  s.print('ink', (p) => {
    p.box(556, 74, 2, 464);
    for (const y of [352, 418, 484]) p.box(596, y, 268, 1.6);
    p.type('POST CARD', 556, 52, 30, { gap: 3 });
    p.type('Printed in Calgary by somebody with inky paws', 556, 568, 15, { face: READ, gap: 0.4 });
  });
  c.save();
  c.scale(s.k, s.k);
  c.font = `500 34px ${HAND}`;
  const text = lines(c, back, 486),
    step = Math.min(42, 400 / text.length);
  by(c, `${name},`, 40, 106, 40, 480, -0.012);
  text.forEach((l, i) => by(c, l, 40 + sin(i * 2.1) * 3, 150 + i * step, 34, 490, -0.012 + 0.004 * sin(i * 1.7)));
  by(c, 'C.', 440, 152 + text.length * step + 6, 58, 90, -0.06);
  by(c, name, 600, 340, 52, 256, -0.012);
  by(c, 'The snow globe', 600, 406, 38, 256, -0.012);
  by(c, 'Calgary, Alberta', 600, 472, 38, 256, -0.012);
  c.restore();
  const st = theStamp();
  c.save();
  c.scale(s.k, s.k);
  c.translate(812, 122);
  c.rotate(0.035);
  c.shadowColor = 'rgba(38, 23, 15, 0.4)';
  c.shadowBlur = 3 * s.k;
  c.drawImage(st, -52, -65, 104, 131);
  c.restore();
  c.save();
  c.scale(s.k, s.k);
  drawPostmark(c, 678, 150, 56, day);
  c.restore();
  return s.el;
}

/** A letter from the Dome. */
export async function envelope(ctx, width = 1000) {
  const name = ctx.owner?.firstName || '',
    W = 900,
    H = 610,
    day = ctx.clock.dayKey();
  await ctx.ink.loadGlyphs(name, HAND);
  const edge = (p, odd) => {
    // the red and blue edge of a letter that has come a long way, even if it has only crossed the river
    const slant = (x, y, w, h) => p.poly([[x + 9, y], [x + w + 9, y], [x + w - 9, y + h], [x - 9, y + h]], 0), // prettier-ignore
      down = (x, y, w, h) =>
        p.poly(
          [
            [x, y + 9],
            [x + w, y - 9],
            [x + w, y + h - 9],
            [x, y + h + 9],
          ],
          0,
        );
    for (let i = odd; i < 20; i += 2) for (const y of [8, H - 28]) slant(24 + i * 43, y, 25, 20);
    for (let i = odd; i < 13; i += 2) for (const x of [8, W - 28]) down(x, 42 + i * 41, 20, 24);
  };
  const a = new Press(width, 'envelope', { w: W, h: H, margin: 0 });
  a.print('red', (p) => edge(p, 0));
  a.print('denim', (p) => edge(p, 1));
  a.print('ink', (p) => {
    p.type('FROM THE SADDLEDOME', 58, 82, 27, { align: 'left', gap: 2 });
    p.type('Calgary, Alberta', 59, 108, 21, { align: 'left', face: READ });
    for (const y of [340, 414, 488]) p.box(300, y, 470, 1.8);
  });
  let c = a.el.getContext('2d');
  c.save();
  c.scale(a.k, a.k);
  by(c, name, 308, 326, 74, 450, -0.012);
  by(c, 'The snow globe', 308, 400, 52, 450, -0.012);
  by(c, 'Calgary, Alberta', 308, 474, 52, 450, -0.012);
  c.translate(790, 130);
  c.rotate(-0.03);
  c.shadowColor = 'rgba(38, 23, 15, 0.4)';
  c.shadowBlur = 3 * a.k;
  c.drawImage(theStamp(), -58, -73, 116, 146);
  c.restore();
  c.save();
  c.scale(a.k, a.k);
  drawPostmark(c, 610, 140, 68, day);
  c.restore();

  const b = new Press(width, 'envelope, behind', { w: W, h: H, margin: 0 });
  b.print('red', (p) => edge(p, 0));
  b.print('denim', (p) => edge(p, 1));
  b.print('sand', (p) => p.poly([[0, H], [W * 0.46, H * 0.5], [W * 0.54, H * 0.5], [W, H]], 0), { thin: 0.72, wear: 0 }); // prettier-ignore
  c = b.el.getContext('2d');
  c.save();
  c.scale(b.k, b.k);
  c.lineWidth = 2;
  c.strokeStyle = 'rgba(74, 56, 43, 0.4)';
  c.beginPath();
  c.moveTo(0, H);
  c.lineTo(W * 0.46, H * 0.5);
  c.moveTo(W, H);
  c.lineTo(W * 0.54, H * 0.5);
  c.stroke();
  // the flap, and its shadow
  c.beginPath();
  c.moveTo(-10, -10);
  c.lineTo(W + 10, -10);
  c.lineTo(W * 0.545, H * 0.55);
  c.quadraticCurveTo(W * 0.5, H * 0.6, W * 0.455, H * 0.55);
  c.closePath();
  c.save();
  c.shadowColor = 'rgba(38, 23, 15, 0.5)';
  c.shadowBlur = 12 * b.k;
  c.shadowOffsetY = 4 * b.k;
  c.fillStyle = '#f8efd9';
  c.fill();
  c.restore();
  c.stroke();
  // the seal: red wax with the brand of the globe in it
  c.translate(W / 2, H * 0.53);
  const wax = c.createRadialGradient(-22, -26, 6, 0, 0, 82);
  wax.addColorStop(0, '#d8483a');
  wax.addColorStop(0.55, '#b0261c');
  wax.addColorStop(1, '#7d150f');
  c.fillStyle = wax;
  c.shadowColor = 'rgba(38, 23, 15, 0.55)';
  c.shadowBlur = 9 * b.k;
  c.shadowOffsetY = 4 * b.k;
  c.beginPath();
  range(40, (i) => {
    const t = (i / 40) * PI * 2,
      r = 70 + 5 * sin(t * 3 + 1) + 3.5 * sin(t * 5 + 0.4) + 2 * sin(t * 9);
    c[i ? 'lineTo' : 'moveTo'](cos(t) * r, sin(t) * r);
  });
  c.closePath();
  c.fill();
  c.shadowColor = 'transparent';
  const mark = new Path2D(ROCKING_C);
  c.lineCap = c.lineJoin = 'round';
  c.scale(1.5, 1.5);
  c.translate(-32, -32);
  for (const [dx, dy, color] of [
    [1.1, 1.3, 'rgba(255, 190, 160, 0.55)'],
    [-0.7, -0.8, 'rgba(70, 6, 4, 0.75)'],
    [0, 0, '#96190f'],
  ]) {
    // prettier-ignore
    c.save();
    c.translate(dx, dy);
    c.lineWidth = 6.2;
    c.strokeStyle = color;
    c.stroke(mark);
    c.restore();
  }
  c.restore();
  return { front: b.el, back: a.el, ratio: W / H };
}
