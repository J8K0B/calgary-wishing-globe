import { READ, SHOW, HAND, fitText } from '../../core/ink.js';
import { domeCut } from '../dome.js';
import { ROCKING_C } from '../icons.js';
import { stockTile, wornTile } from '../paper.js';
import { dateText, hourText } from '../when.js';

// What is printed around a picture: an arena ticket, a postcard, or only whose globe it is, on a small stub in the corner.
// The same hand draws it on the screen, while one is still choosing, and on the print. Everything is measured in parts of a card
// that is 1000 on its short side.
const INK = '#26170f',
  SOFT = '#5a4636',
  PAPER = '#f0e2c4',
  RED = '#ae2018';

/** { id, name, aspect } for a plain picture; { id, name, card } when something is printed around it, see TICKET. */
export const FRAMES = [
  { id: 'free', name: 'Free' },
  { id: '4:5', name: '4:5', aspect: 4 / 5 },
  { id: '9:16', name: '9:16', aspect: 9 / 16 },
  { id: '1:1', name: '1:1', aspect: 1 },
  { id: 'ticket', name: 'Ticket', card: (wide) => (wide ? TICKET.lying : TICKET.standing) },
  { id: 'postcard', name: 'Postcard', card: (wide) => (wide ? POSTCARD.lying : POSTCARD.standing) },
];

// w, h: the card. win: where the picture shows. eye: how far down in it the thing looked at should stand. scoop: how deep its corners are cut out.
// torn: where the stub begins, along x or y. table: how much of a dark table is seen around it on the print.
const TICKET = {
  lying: { w: 1680, h: 1000, win: [46, 46, 1176, 782], eye: 0.5, scoop: 44, torn: { x: 1268 }, table: 46, draw: lyingTicket },
  standing: { w: 1000, h: 1560, win: [42, 42, 916, 1090], eye: 0.5, scoop: 44, torn: { y: 1178 }, table: 42, draw: standingTicket },
};
const POSTCARD = {
  lying: { w: 1500, h: 1000, win: [40, 40, 1420, 876], eye: 0.42, scoop: 0, table: 0, draw: postcard },
  standing: { w: 1000, h: 1500, win: [40, 40, 920, 1376], eye: 0.42, scoop: 0, table: 0, draw: postcard },
};

/** What a card says, at the hour of the scene. */
export function factsOf(ctx) {
  const { clock, owner, eggs } = ctx,
    found = (owner.mine === false ? owner.brandCount : eggs?.found?.size) || 0;
  return {
    name: owner.firstName,
    whose: `${owner.firstName}’s Saddledome`,
    date: dateText(clock.sceneDate()),
    day: dateText(clock.sceneDate(), true),
    hour: hourText(clock.hours()),
    brands: found ? `${found} of ${eggs.total}` : '',
  };
}

// ---- the press
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.ceil(w), height: Math.ceil(h) }).getContext('2d');
let stock = null,
  worn = null;
/** Straw board, one tile of it 400 parts wide. */
function board(c) {
  const p = c.createPattern((stock ??= stockTile(480)), 'repeat');
  p.setTransform(new DOMMatrix().scale(400 / 480));
  return p;
}
/** Everything `paint` draws is inked once and pressed a little unevenly. */
function press(c, card, k, paint) {
  const ink = sheet(card.w * k, card.h * k);
  ink.scale(k, k);
  paint(ink);
  ink.globalCompositeOperation = 'destination-in';
  const p = ink.createPattern((worn ??= wornTile(384)), 'repeat');
  p.setTransform(new DOMMatrix().scale(330 / 384));
  ink.fillStyle = p;
  ink.fillRect(0, 0, card.w, card.h);
  c.drawImage(ink.canvas, 0, 0, card.w, card.h);
}
function write(c, text, x, y, size, { face = READ, weight = 400, color = INK, align = 'left', wide = 1e4, space = 0 } = {}) {
  c.save();
  c.letterSpacing = `${space * size}px`;
  c.textAlign = align;
  c.textBaseline = 'alphabetic';
  c.fillStyle = color;
  const s = fitText(c, text, wide, size, face, weight);
  c.fillText(text, x, y);
  c.restore();
  return s;
}
const small = (c, text, x, y, o = {}) => write(c, text.toUpperCase(), x, y, 24, { weight: 600, color: SOFT, space: 0.12, ...o });
function rule(c, x, y, long, thick = 2.4) {
  c.fillStyle = INK;
  c.fillRect(x, y, long, thick);
}
function dome(c, x, y, wide) {
  const k = wide / 320;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.beginPath();
  c.rect(0, 0, 320, 176);
  c.clip();
  for (const p of (dome.cut ??= domeCut()).querySelectorAll('path')) {
    const kind = p.getAttribute('class'),
      d = new Path2D(p.getAttribute('d'));
    if (kind === 'thin') {
      c.strokeStyle = INK;
      c.lineWidth = 0.9;
      c.stroke(d);
      continue;
    }
    // what is bare hides the ink behind it
    c.globalCompositeOperation = kind.startsWith('bare') ? 'destination-out' : 'source-over';
    c.fillStyle = kind === 'red' ? RED : INK;
    c.fill(d, 'evenodd');
    c.globalCompositeOperation = 'source-over';
    if (kind === 'bare edge') {
      c.strokeStyle = INK;
      c.lineWidth = 1.2;
      c.stroke(d);
    }
  }
  c.restore();
}
function rockingC(c, x, y, size, color = RED) {
  c.save();
  c.translate(x - size / 2, y - size / 2);
  c.scale(size / 64, size / 64);
  c.strokeStyle = color;
  c.lineWidth = 6.4;
  c.lineCap = 'butt';
  c.stroke(new Path2D(ROCKING_C));
  c.restore();
}

/** The outline of a card: straight, or with scooped corners and a notch at both ends of the perforation. */
function outline({ w, h, scoop, torn }) {
  const p = new Path2D();
  if (!scoop) {
    p.rect(0, 0, w, h);
    return p;
  }
  const n = scoop * 0.55;
  p.moveTo(scoop, 0);
  if (torn?.x) p.arc(torn.x, 0, n, Math.PI, 0, true);
  p.lineTo(w - scoop, 0);
  p.arc(w, 0, scoop, Math.PI, Math.PI / 2, true);
  if (torn?.y) p.arc(w, torn.y, n, -Math.PI / 2, Math.PI / 2, true);
  p.lineTo(w, h - scoop);
  p.arc(w, h, scoop, -Math.PI / 2, Math.PI, true);
  if (torn?.x) p.arc(torn.x, h, n, 0, Math.PI, true);
  p.lineTo(scoop, h);
  p.arc(0, h, scoop, 0, -Math.PI / 2, true);
  if (torn?.y) p.arc(0, torn.y, n, Math.PI / 2, -Math.PI / 2, true);
  p.lineTo(0, scoop);
  p.arc(0, 0, scoop, Math.PI / 2, 0, true);
  p.closePath();
  return p;
}
function paper(c, card) {
  const { torn } = card,
    edge = outline(card),
    p = new Path2D(edge);
  p.rect(...card.win);
  // the holes of the perforation
  const long = torn ? (torn.x ? card.h : card.w) : 0,
    n = Math.floor((long - 90) / 25);
  for (let i = 0; i <= n && torn; i++) {
    const a = 45 + ((long - 90) * i) / n,
      [x, y] = torn.x ? [torn.x, a] : [a, torn.y];
    p.moveTo(x + 6.5, y);
    p.arc(x, y, 6.5, 0, 6.3);
  }
  c.fillStyle = PAPER;
  c.fill(p, 'evenodd');
  c.fillStyle = board(c);
  c.fill(p, 'evenodd');
  c.save();
  c.clip(p, 'evenodd');
  c.strokeStyle = 'rgba(112,74,30,.34)';
  c.lineWidth = 5;
  c.stroke(edge);
  c.restore();
}
/** Two lines around the picture, the outer one heavy. */
function border(c, [x, y, w, h]) {
  c.strokeStyle = INK;
  c.lineWidth = 6;
  c.strokeRect(x - 3, y - 3, w + 6, h + 6);
  c.lineWidth = 1.8;
  c.strokeRect(x - 12, y - 12, w + 24, h + 24);
}
/** Small words over larger ones, with hairlines between. */
function table(c, x, y, wide, rows, high = 76) {
  rows.forEach(([label, text], i) => {
    const at = y + i * high;
    rule(c, x, at, wide, 1.8);
    small(c, label, x, at + 47, { wide: wide * 0.4 });
    write(c, text, x + wide, at + 50, 38, { weight: 600, align: 'right', wide: wide * 0.62 });
  });
  rule(c, x, y + rows.length * high, wide, 1.8);
}
const rowsOf = (f) => [['Day', f.day], ['Hour', f.hour], f.brands ? ['Brands', f.brands] : ['Seat', 'Any you like']];

// ---- a ticket for the arena
function lyingTicket(c, k, f) {
  const x = this.torn.x + 52,
    wide = this.w - x - 50,
    mid = x + wide / 2;
  paper(c, this);
  press(c, this, k, (i) => {
    border(i, this.win);
    write(i, f.whose, 46, 934, 88, { face: SHOW, wide: 850 });
    small(i, 'Calgary, Alberta', 1222, 902, { align: 'right' });
    small(i, 'Good for one look', 1222, 938, { align: 'right' });
    write(i, 'Admit', mid, 162, 104, { face: SHOW, align: 'center', wide });
    write(i, 'one', mid, 262, 118, { face: SHOW, align: 'center', wide, color: RED });
    dome(i, x, 320, wide);
    table(i, x, 560, wide, rowsOf(f));
    rockingC(i, mid, 876, 112, INK);
  });
}
function standingTicket(c, k, f) {
  const wide = 400,
    x = 1000 - 44 - wide;
  paper(c, this);
  press(c, this, k, (i) => {
    border(i, this.win);
    write(i, f.whose, 500, 1288, 92, { face: SHOW, align: 'center', wide: 890 });
    write(i, 'Admit', 46, 1410, 88, { face: SHOW });
    write(i, 'one', 320, 1410, 88, { face: SHOW, color: RED, wide: 170 });
    small(i, 'Good for one look', 48, 1465);
    small(i, 'Calgary, Alberta', 48, 1503);
    table(i, x, 1332, wide, rowsOf(f), 60);
  });
}

// ---- greetings
/** The word as a sign painter would set it: its upper edge hangs like the roof of the Saddledome. */
function saddled(text, wide, high, k) {
  const flat = sheet(wide * k, high * k),
    out = sheet(wide * k, high * k),
    W = flat.canvas.width,
    H = flat.canvas.height;
  flat.font = `400 ${H}px ${SHOW}`;
  const m = flat.measureText(text),
    up = m.actualBoundingBoxAscent,
    left = m.actualBoundingBoxLeft,
    long = left + m.actualBoundingBoxRight;
  flat.scale(W / long, H / up);
  flat.fillText(text, left, up);
  for (let x = 0; x < W; x++) {
    const u = (2 * x) / W - 1,
      top = 0.3 * H * (1 - u * u);
    out.drawImage(flat.canvas, x, 0, 1, H, x, top, 1, H - top);
  }
  return out.canvas;
}
const tinted = (mask, fill) => {
  const c = sheet(mask.width, mask.height);
  c.drawImage(mask, 0, 0);
  c.globalCompositeOperation = 'source-in';
  c.fillStyle = typeof fill === 'function' ? fill(c) : fill;
  c.fillRect(0, 0, mask.width, mask.height);
  return c.canvas;
};
function postcard(c, k, f) {
  const [x0, y0, w, h] = this.win,
    lying = this.w > this.h,
    wide = lying ? 940 : 800,
    high = lying ? 250 : 232,
    x = x0 + (w - wide) / 2,
    y = y0 + h - high - (lying ? 46 : 58);
  paper(c, this);
  // under the word the picture gets a little darker, so that it stands on snow as well
  c.save();
  c.beginPath();
  c.rect(x0, y0, w, h);
  c.clip();
  const g = c.createLinearGradient(0, y - 190, 0, y0 + h);
  g.addColorStop(0, 'rgba(24,13,8,0)');
  g.addColorStop(1, 'rgba(24,13,8,.62)');
  c.fillStyle = g;
  c.fillRect(x0, y - 190, w, h);
  c.restore();
  const word = saddled('CALGARY', wide, high, k),
    ink = tinted(word, INK),
    face = tinted(word, PAPER),
    put = (img, dx, dy) => c.drawImage(img, x + dx, y + dy, wide, high);
  for (let a = 0; a < 6.28; a += 0.52) put(ink, Math.cos(a) * 7, Math.sin(a) * 7);
  for (let i = 1; i <= 18; i += 1.5) put(ink, i * 0.9 + 3, i + 3);
  put(tinted(word, RED), 8, 9);
  for (let a = 0; a < 6.28; a += 0.78) put(ink, Math.cos(a) * 2.4, Math.sin(a) * 2.4);
  put(face, 0, 0);
  // the greeting hangs in the dip of the roof
  c.save();
  c.translate(x + wide / 2, y + 20);
  c.rotate(-0.045);
  c.lineJoin = 'round';
  c.font = `500 ${lying ? 104 : 96}px ${HAND}`;
  c.textAlign = 'center';
  c.strokeStyle = INK;
  c.lineWidth = 14;
  c.strokeText('Greetings from', 0, 0);
  c.fillStyle = PAPER;
  c.fillText('Greetings from', 0, 0);
  c.restore();
  press(c, this, k, (i) => {
    i.strokeStyle = INK;
    i.lineWidth = 2;
    i.strokeRect(x0 - 1, y0 - 1, w + 2, h + 2);
    const base = this.h - 28;
    write(i, f.whose, x0 + 2, base, 31, { weight: 600, wide: w * 0.55 });
    write(i, f.date, x0 + w - 2, base, 31, { align: 'right', wide: w * 0.42 });
  });
}

/** Print a card over a whole canvas. The place for the picture stays clear. */
export function dress(canvas, card, facts) {
  const c = canvas.getContext('2d'),
    k = canvas.width / card.w;
  c.clearRect(0, 0, canvas.width, canvas.height);
  c.save();
  c.scale(k, k);
  card.draw(c, k, facts);
  c.restore();
}

/** The finished print: the picture in its card. */
export function mount(picture, card, facts) {
  const [x, y, w, h] = card.win,
    k = picture.width / w,
    m = card.table,
    c = sheet((card.w + 2 * m) * k, (card.h + 2 * m) * k);
  c.scale(k, k);
  c.translate(m, m);
  if (m) {
    const g = c.createRadialGradient(card.w * 0.45, card.h * 0.3, 0, card.w / 2, card.h / 2, card.w);
    g.addColorStop(0, '#3a2518');
    g.addColorStop(1, '#140c08');
    c.fillStyle = g;
    c.fillRect(-m, -m, card.w + 2 * m, card.h + 2 * m);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.7)';
    c.shadowBlur = 26 * k;
    c.shadowOffsetY = 8 * k;
    c.fill(outline(card));
    c.restore();
  }
  c.drawImage(picture, x, y, w, h);
  card.draw(c, k, facts);
  return c.canvas;
}

/** For a plain picture: whose globe it is, on a small stub in the lower corner, as on everything that leaves it. */
export function stub(canvas, f) {
  const { width: W, height: H } = canvas,
    c = canvas.getContext('2d'),
    u = Math.min(W, H) / 1000,
    size = 25;
  c.save();
  c.font = `600 ${size * u}px ${READ}`;
  const wide = Math.min(430, Math.max(170, c.measureText(f.whose).width / u)) + 118,
    card = { w: wide, h: 78, scoop: 9 };
  c.translate(W - (wide + 30) * u, H - (78 + 32) * u);
  c.rotate(-0.012);
  c.scale(u, u);
  const edge = outline(card);
  c.save();
  c.shadowColor = 'rgba(8,6,4,.6)';
  c.shadowBlur = 12 * u;
  c.shadowOffsetY = 3 * u;
  c.fillStyle = PAPER;
  c.fill(edge);
  c.restore();
  c.fillStyle = board(c);
  c.fill(edge);
  c.fillStyle = 'rgba(38,23,15,.55)';
  for (let y = 9; y < 74; y += 10) c.fillRect(75, y, 2, 5);
  press(c, card, u, (i) => {
    rockingC(i, 39, 39, 50);
    write(i, f.whose, 94, 35, size, { weight: 600, wide: wide - 112 });
    write(i, [f.date, f.brands && `${f.brands} brands`].filter(Boolean).join(', '), 94, 61, 20, { color: SOFT, wide: wide - 112 });
  });
  c.restore();
}

/** Ready to print: the faces are here, for this name too. */
export const inked = (ctx, f) => ctx.ink.loadGlyphs(`${f.whose} CALGARY Greetings from 0123456789`);
