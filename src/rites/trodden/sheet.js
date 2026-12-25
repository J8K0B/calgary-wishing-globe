import { READ } from '../../core/ink.js';
import { makeRng } from '../../core/random.js';
import { PATCH, ROOM, Walker, steps, wayBack, wayIn } from './steps.js';

// The snow with the steps in it, as a picture seen from above: red is how deep it has been trodden, green when (0 the first step .. 1 the last).
//
//   const { canvas, plan } = sheet('Riley')
const [U0, V0, U1, V1] = PATCH;
export const SIZE = [U1 - U0, V1 - V0];
const { min, max, round, ceil, PI, sqrt } = Math;
const board = (w, h) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: w < 700 });

/** For scripts the hand has not learned: the word is read off a font, and somebody treads all over it, from the side on which it begins. */
function fromFont(name) {
  const r = makeRng(`trodden ${name}`),
    size = 150,
    c = board(8, 8),
    font = `600 ${size}px ${READ}`,
    back = /[\u0590-\u08ff]/.test(name) ? -1 : 1; // Hebrew and Arabic begin on the right
  c.font = font;
  const w = min(1400, ceil(c.measureText(name).width) + 40),
    h = ceil(size * 1.7);
  c.canvas.width = w;
  c.canvas.height = h;
  c.font = font;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(name, w / 2, h / 2, w - 20);
  const { data } = c.getImageData(0, 0, w, h),
    on = (x, y) => data[(round(y) * w + round(x)) * 4 + 3] > 120;
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (on(x, y)) {
        x0 = min(x0, x);
        x1 = max(x1, x);
        y0 = min(y0, y);
        y1 = max(y1, y);
      }
  if (x1 <= x0) return null;
  const kx = min(ROOM.wide / (x1 - x0), 0.0092),
    ky = min(kx * 1.9, ROOM.high / (y1 - y0)),
    at = (x, y) => [(x - (x0 + x1) / 2) * kx, (y - (y0 + y1) / 2) * ky],
    box = [...at(x0, y0), ...at(x1, y1)],
    boots = [];
  for (let tries = 0; tries < 24000 && boots.length < 900; tries++) {
    const x = r.range(x0, x1),
      y = r.range(y0, y1);
    if (on(x, y)) boots.push([x, y]);
  }
  boots.sort((a, b) => back * (a[0] - b[0]) + (a[1] - b[1]) * 0.12);
  const walker = new Walker(r),
    first = at(...boots[0]),
    last = at(...boots.at(-1));
  walker.walk(wayIn(first));
  const from = walker.far,
    long = max(3, boots.length * 0.03);
  boots.forEach((p, i) =>
    walker.prints.push([...at(...p), r.range(0, 7), i & 1 ? 1 : -1, from + (long * i) / boots.length, r.range(0.8, 1)]),
  );
  walker.far += long;
  walker.walk(wayBack(last, box));
  const plan = walker.done({ thick: 0.12, box });
  return {
    ...plan,
    word: { canvas: c.canvas, from: [x0, y0, x1 - x0, y1 - y0], box, back, o: [from / plan.long, (from + long) / plan.long] },
  };
}

function boot(c, x, y, a, side, k) {
  c.save();
  c.translate(x, y);
  c.rotate(-a);
  c.beginPath();
  c.ellipse(side * 0.0035 * k, 0.0125 * k, 0.0165 * k, 0.026 * k, 0, 0, PI * 2);
  c.ellipse(0, -0.026 * k, 0.0125 * k, 0.0145 * k, 0, 0, PI * 2);
  c.fill();
  c.restore();
}

/** px: how many to one unit of the world. */
export function sheet(name, px = 190) {
  const plan = steps(name) ?? fromFont(name);
  if (!plan) return null;
  const w = round(SIZE[0] * px),
    h = round(SIZE[1] * px),
    X = (u) => (u - U0) * px,
    Y = (v) => (v - V0) * px,
    { strokes, prints, thick, word } = plan,
    out = board(w, h);
  out.fillStyle = '#000';
  out.fillRect(0, 0, w, h);

  // when: with a wide brush, the last first, so that the earliest step wins where two lie on each other
  const reach = max(thick, 0.12) * px * 1.15,
    green = (o) => `rgb(0, ${max(1, round(o * 255))}, 0)`,
    when = [...prints.map(([u, v, , , o]) => [u, v, o]), ...strokes.flat()].sort((a, b) => b[2] - a[2]);
  if (word) {
    const g = out.createLinearGradient(X(word.box[0]), 0, X(word.box[2]), 0),
      [a, b] = word.back > 0 ? word.o : [...word.o].reverse();
    g.addColorStop(0, green(a));
    g.addColorStop(1, green(b));
    out.fillStyle = g;
    out.fillRect(X(word.box[0]) - 20, Y(word.box[1]) - 20, X(word.box[2]) - X(word.box[0]) + 40, Y(word.box[3]) - Y(word.box[1]) + 40);
  }
  for (const [u, v, o] of when) {
    if (word && o > word.o[0] && o < word.o[1]) continue;
    out.fillStyle = green(o);
    out.beginPath();
    out.arc(X(u), Y(v), reach, 0, PI * 2);
    out.fill();
  }

  // how deep: a trough with soft walls, and the boots in it
  const c = board(w, h);
  c.fillStyle = '#000';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighten';
  c.lineCap = c.lineJoin = 'round';
  for (const [k, d] of [
    [1.34, 46],
    [1.14, 96],
    [0.94, 142],
    [0.7, 170],
  ]) {
    // prettier-ignore
    c.strokeStyle = `rgb(${d}, 0, 0)`;
    c.lineWidth = thick * px * k;
    for (const s of strokes) {
      c.beginPath();
      s.forEach(([u, v], i) => c[i ? 'lineTo' : 'moveTo'](X(u), Y(v)));
      c.stroke();
    }
  }
  if (word) {
    const ink = board(word.canvas.width, word.canvas.height),
      [x, y, a, b] = word.from;
    ink.drawImage(word.canvas, 0, 0);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = 'rgb(168, 0, 0)';
    ink.fillRect(0, 0, 4000, 4000);
    c.drawImage(ink.canvas, x, y, a, b, X(word.box[0]), Y(word.box[1]), X(word.box[2]) - X(word.box[0]), Y(word.box[3]) - Y(word.box[1]));
  }
  const size = px * min(1.12, max(0.86, sqrt(thick / 0.15)));
  for (const [u, v, a, side, , deep] of prints) {
    c.fillStyle = `rgb(${round(255 * deep)}, 0, 0)`;
    boot(c, X(u), Y(v), a, side, size);
  }
  out.globalCompositeOperation = 'lighter';
  out.drawImage(c.canvas, 0, 0);
  return { canvas: out.canvas, plan };
}
