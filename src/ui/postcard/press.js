import { makeRng } from '../../core/random.js';
import { SHOW } from '../../core/ink.js';
import { disc } from '../icons.js';
import { stockTile, wornTile } from '../paper.js';

// A small letterpress. A picture is printed from a handful of blocks, one ink after the other, the pale ones first. The inks are thin: where two of them lie
// on each other they make a third. No block takes the ink everywhere, and none sits exactly where the one before it sat.
//
//   const press = new Press(1000, 'two-rivers');                     so many pixels wide, and a name for its small accidents
//   press.print('gold', (p) => { p.ground([...]); p.away(() => p.furrow(...)); });
//   press.el                                                         the canvas
//   press.jobs = []; ...; await press.proof(pause)                   the same, one block at a time, so that nothing stutters meanwhile
// Everything is drawn in units of a card that is 900 wide and 600 high, with a margin of M round the picture.
export const W = 900,
  H = 600,
  M = 24;
export const INK = {
  gold: '#e9b04a',
  sand: '#dcb988',
  rose: '#df9c84',
  ice: '#a5c6cf',
  sky: '#6f9fb4',
  denim: '#34597f',
  night: '#1f2f4c',
  pine: '#3d6250',
  red: '#b8291e',
  rust: '#c4622f',
  ink: '#26170f',
};
const CARD = '#f8efd9';
const { sin, cos, PI, hypot, max, min, round } = Math;

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
let tiles = null; // the grain of the card and the wear of the wood, made once
const grain = () => (tiles ??= { stock: stockTile(320), worn: wornTile(256) });

/** What cuts a block. Everything it draws is one ink; inside away() it takes out instead. */
export class Pen {
  constructor(c, r) {
    this.c = c;
    this.r = r;
  }
  away(draw) {
    const { c } = this,
      was = c.globalCompositeOperation;
    c.globalCompositeOperation = was === 'destination-out' ? 'source-over' : 'destination-out';
    draw(this);
    c.globalCompositeOperation = was;
    return this;
  }
  /** At a place of its own: moved, turned, and k times as large. */
  at(x, y, draw, { k = 1, turn = 0, flip = false, ky = k } = {}) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.scale(flip ? -k : k, ky);
    draw(this);
    c.restore();
    return this;
  }
  /** Straight edges, cut by hand: long ones wander a little. */
  poly(points, rough = 0.7) {
    const { c, r } = this;
    c.beginPath();
    points.forEach(([x, y], i) => {
      const [a, b] = points[(i + 1) % points.length],
        n = rough ? max(1, round(hypot(a - x, b - y) / 34)) : 1;
      for (let j = 0; j < n; j++) {
        const u = x + ((a - x) * j) / n,
          v = y + ((b - y) * j) / n;
        c[i || j ? 'lineTo' : 'moveTo'](u + (j ? r.range(-rough, rough) : 0), v + (j ? r.range(-rough, rough) : 0));
      }
    });
    c.closePath();
    c.fill();
    return this;
  }
  #through(points, closed) {
    const { c } = this,
      n = points.length,
      q = (i) => points[closed ? (i + n) % n : max(0, min(n - 1, i))];
    c.moveTo(...points[0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const [a, b, d, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
      c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
    }
  }
  /** A smooth shape through all these points. */
  blob(points) {
    const { c } = this;
    c.beginPath();
    this.#through(points, true);
    c.closePath();
    c.fill();
    return this;
  }
  /** Land: a line, and everything under it down to `foot`. */
  ground(points, { foot = H + 20, smooth = true } = {}) {
    const { c } = this;
    c.beginPath();
    if (smooth) this.#through(points, false);
    else points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p));
    c.lineTo(points.at(-1)[0], foot);
    c.lineTo(points[0][0], foot);
    c.closePath();
    c.fill();
    return this;
  }
  /** Between two lines that run the same way: a river, a road, a roof. */
  ribbon(one, other, smooth = true) {
    const { c } = this;
    c.beginPath();
    if (smooth) {
      this.#through(one, false);
      const back = [...other].reverse();
      c.lineTo(...back[0]);
      const n = back.length,
        q = (i) => back[max(0, min(n - 1, i))];
      for (let i = 0; i < n - 1; i++) {
        const [a, b, d, e] = [q(i - 1), q(i), q(i + 1), q(i + 2)];
        c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
      }
    } else [...one, ...[...other].reverse()].forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p));
    c.closePath();
    c.fill();
    return this;
  }
  path(d) {
    this.c.fill(new Path2D(d), 'evenodd');
    return this;
  }
  disc(x, y, rx, ry = rx) {
    const { c } = this;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, PI * 2);
    c.fill();
    return this;
  }
  box(x, y, w, h) {
    return this.poly([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]);
  }
  star(x, y, n, r1, r2, turn = -90) {
    const { c } = this;
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = ((turn + (i * 180) / n) * PI) / 180,
        r = i & 1 ? r2 : r1;
      c[i ? 'lineTo' : 'moveTo'](x + cos(a) * r, y + sin(a) * r);
    }
    c.closePath();
    c.fill();
    return this;
  }
  /** One stroke of the V-tool, pointed at both ends: w wide in the middle, bent aside by `bend`. */
  furrow(x1, y1, x2, y2, w = 3, bend = 0) {
    const { c } = this,
      l = hypot(x2 - x1, y2 - y1) || 1,
      nx = -(y2 - y1) / l,
      ny = (x2 - x1) / l,
      mx = (x1 + x2) / 2 + nx * bend * 2,
      my = (y1 + y2) / 2 + ny * bend * 2;
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(mx + nx * w, my + ny * w, x2, y2);
    c.quadraticCurveTo(mx - nx * w, my - ny * w, x1, y1);
    c.closePath();
    c.fill();
    return this;
  }
  /** A blunt bar, w1 wide at its beginning and w2 at its end. */
  bar(x1, y1, x2, y2, w1 = 4, w2 = w1) {
    const l = hypot(x2 - x1, y2 - y1) || 1,
      nx = -(y2 - y1) / l / 2,
      ny = (x2 - x1) / l / 2;
    return this.poly([[x1 + nx * w1, y1 + ny * w1], [x2 + nx * w2, y2 + ny * w2], [x2 - nx * w2, y2 - ny * w2], [x1 - nx * w1, y1 - ny * w1]], 0); // prettier-ignore
  }
  /** An arm, a leg, a branch: round at both ends, r1 and r2 thick there. */
  limb(x1, y1, x2, y2, r1, r2 = r1) {
    const { c } = this,
      a = Math.atan2(y2 - y1, x2 - x1) + PI / 2;
    c.beginPath();
    c.arc(x1, y1, r1, a, a + PI);
    c.arc(x2, y2, r2, a + PI, a + PI * 2);
    c.closePath();
    c.fill();
    return this;
  }
  /** A stroke of even width through these points. */
  line(points, w = 3, { smooth = true, closed = false, round: ends = true } = {}) {
    const { c } = this;
    c.beginPath();
    if (smooth) this.#through(points, closed);
    else points.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](...p));
    if (closed) c.closePath();
    c.lineWidth = w;
    c.lineCap = ends ? 'round' : 'butt';
    c.lineJoin = 'round';
    c.stroke();
    return this;
  }
  /** Wedges of light round a point, from r1 out to r2. share: how much of the circle they take. uneven: every other one is that much shorter. */
  rays(x, y, r1, r2, n, { share = 0.5, from = 0, to = PI * 2, uneven = 0 } = {}) {
    const { c } = this,
      step = (to - from) / n;
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = from + (i + 0.5) * step,
        w = (step * share) / 2,
        far = r2 * (1 - uneven * ((i & 1) + 0.35 * (((i * 7) % 5) / 5))),
        w1 = w * 0.55;
      c.moveTo(x + cos(a - w1) * r1, y + sin(a - w1) * r1);
      c.lineTo(x + cos(a - w) * far, y + sin(a - w) * far);
      c.lineTo(x + cos(a + w) * far, y + sin(a + w) * far);
      c.lineTo(x + cos(a + w1) * r1, y + sin(a + w1) * r1);
      c.closePath();
    }
    c.fill();
    return this;
  }
  /** Rows of short furrows, as they stay behind where a field was cleared: water, snow, a sky. */
  chatter(x, y, w, h, { n = 40, long = [30, 80], thick = [1.2, 2.6], tilt = 0 } = {}) {
    const { r } = this;
    for (let i = 0; i < n; i++) {
      const a = x + r() * w,
        b = y + r() * h,
        l = r.range(...long);
      this.furrow(a - l / 2, b - (tilt * l) / 2, a + l / 2, b + (tilt * l) / 2, r.range(...thick), r.range(-0.4, 0.4));
    }
    return this;
  }
  /** Wood type. align: 'center' 'left' 'right'. wide: it is squeezed into that much room. */
  type(text, x, y, size, { align = 'center', wide = 0, turn = 0, gap = 0, face = SHOW, weight = 400 } = {}) {
    const { c } = this;
    c.save();
    c.translate(x, y);
    c.rotate(turn);
    c.font = `${weight} ${size}px ${face}`;
    c.textAlign = align;
    c.textBaseline = 'alphabetic';
    if ('letterSpacing' in c) c.letterSpacing = `${gap}px`;
    const w = c.measureText(text).width;
    if (wide && w > wide) c.scale(wide / w, 1);
    c.fillText(text, 0, 0);
    c.restore();
    return this;
  }
  /** Letters that stand on an arc round (x, y). a: the angle of the middle of the word, from the top. */
  arch(text, x, y, radius, size, { a = 0, gap = 0, face = SHOW } = {}) {
    const { c } = this;
    c.save();
    c.font = `400 ${size}px ${face}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const letters = [...text],
      wide = letters.map((l) => c.measureText(l).width + gap),
      all = wide.reduce((s, w) => s + w, 0);
    let at = -all / 2;
    letters.forEach((l, i) => {
      const t = a + (at + wide[i] / 2) / radius;
      at += wide[i];
      c.save();
      c.translate(x + sin(t) * radius, y - cos(t) * radius);
      c.rotate(t);
      c.fillText(l, 0, 0);
      c.restore();
    });
    c.restore();
    return this;
  }
  /** A round of small holes: the edge of a stamp, a perforation. */
  dots(points, r) {
    for (const [x, y] of points) this.path(disc(x, y, r));
    return this;
  }
}

export class Press {
  constructor(width, name, { w = W, h = H, margin = M } = {}) {
    this.k = width / w;
    this.size = [w, h];
    this.margin = margin;
    const px = [round(width), round((width * h) / w)];
    this.card = canvas(...px);
    this.block = canvas(...px);
    this.r = makeRng(`postcard ${name}`);
    this.name = name;
    this.prints = 0;
    this.jobs = null;
    const c = this.card;
    c.fillStyle = CARD;
    c.fillRect(0, 0, ...px);
    c.save();
    c.scale(this.k, this.k);
    c.globalAlpha = 0.8;
    c.fillStyle = c.createPattern(grain().stock, 'repeat');
    c.fillRect(0, 0, w, h);
    c.restore();
  }
  get el() {
    return this.card.canvas;
  }
  /** bleed: over the margin as well. wear: 0 a new block .. 1 an old one. thin: how much of the card shows through. */
  print(ink, draw, { bleed = false, wear = 1, thin = 0.06 } = {}) {
    if (this.jobs) {
      this.jobs.push([ink, draw, { bleed, wear, thin }]);
      return this;
    }
    const { block: c, card, k, margin: m } = this,
      [w, h] = this.size,
      r = makeRng(`${this.name} ${++this.prints}`);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, c.canvas.width, c.canvas.height);
    c.save();
    c.scale(k, k);
    if (!bleed) {
      // the frame was cut by hand as well
      c.beginPath();
      const e = () => r.range(-0.9, 0.9);
      for (let i = 0; i <= 20; i++) c[i ? 'lineTo' : 'moveTo'](m + ((w - 2 * m) * i) / 20, m + e());
      for (let i = 1; i <= 14; i++) c.lineTo(w - m + e(), m + ((h - 2 * m) * i) / 14);
      for (let i = 1; i <= 20; i++) c.lineTo(w - m - ((w - 2 * m) * i) / 20, h - m + e());
      for (let i = 1; i < 14; i++) c.lineTo(m + e(), h - m - ((h - 2 * m) * i) / 14);
      c.closePath();
      c.clip();
    }
    c.fillStyle = c.strokeStyle = INK[ink] ?? ink;
    draw(new Pen(c, r));
    c.restore();
    // where the wood is worn the ink did not take
    if (wear) {
      c.save();
      c.globalCompositeOperation = 'destination-in';
      c.scale(k * 0.8, k * 0.8);
      c.translate(-r() * 256, -r() * 256);
      c.fillStyle = c.createPattern(grain().worn, 'repeat');
      c.fillRect(0, 0, w / 0.8 + 512, h / 0.8 + 512);
      c.restore();
    }
    card.save();
    card.globalCompositeOperation = 'multiply';
    card.globalAlpha = 1 - thin;
    card.drawImage(c.canvas, r.range(-1.1, 1.1) * k, r.range(-0.9, 0.9) * k);
    card.restore();
    return this;
  }
  async proof(pause) {
    const jobs = this.jobs ?? [];
    this.jobs = null;
    for (const job of jobs) {
      await pause();
      this.print(...job);
    }
    return this.el;
  }
}
