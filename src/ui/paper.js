import { makeRng, fbm3, smoothstep } from '../core/random.js';

// Washi, made in the browser: one seamless tile of paper with long mulberry fibres, and four strips that tear the edges.
// They are handed to the stylesheet as custom properties (--washi, --bite-t/r/b/l); without them the paper is plain.
const SIZE = 320,
  EDGE = [520, 11]; // CSS pixels

function tile(px) {
  const c = Object.assign(document.createElement('canvas'), { width: px, height: px }).getContext('2d'),
    r = makeRng('paper'),
    k = px / SIZE;
  // cloudiness: a coarse periodic lattice, smoothly enlarged
  const n = 10,
    lattice = Array.from({ length: n * n }, () => r()),
    img = c.createImageData(px, px),
    d = img.data;
  const at = (x, y) => lattice[(y % n) * n + (x % n)],
    fade = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < px; y++) {
    const v = (y / px) * n,
      y0 = Math.floor(v),
      fy = fade(v - y0);
    for (let x = 0; x < px; x++) {
      const u = (x / px) * n,
        x0 = Math.floor(u),
        fx = fade(u - x0);
      const a = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx,
        b = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
      const l = (a * (1 - fy) + b * fy - 0.5) * 11 + (r() - 0.5) * 5,
        i = (y * px + x) * 4;
      d[i] = 236 + l;
      d[i + 1] = 225 + l;
      d[i + 2] = 201 + l * 0.8;
      d[i + 3] = 255;
    }
  }
  c.putImageData(img, 0, 0);
  c.lineCap = 'round';
  const fibre = (len, width, style) => {
    let x = r() * px,
      y = r() * px,
      a = r() * 6.283;
    const pts = [[x, y]],
      bend = r.range(-0.5, 0.5);
    for (let i = 0; i < 5; i++) {
      a += bend + r.range(-0.45, 0.45);
      x += (Math.cos(a) * len * k) / 5;
      y += (Math.sin(a) * len * k) / 5;
      pts.push([x, y]);
    }
    c.strokeStyle = style;
    c.lineWidth = width * k;
    for (const ox of [-px, 0, px])
      for (const oy of [-px, 0, px]) {
        // drawn nine times, so the tile has no seams
        c.beginPath();
        c.moveTo(pts[0][0] + ox, pts[0][1] + oy);
        for (let i = 1; i < 5; i++)
          c.quadraticCurveTo(pts[i][0] + ox, pts[i][1] + oy, (pts[i][0] + pts[i + 1][0]) / 2 + ox, (pts[i][1] + pts[i + 1][1]) / 2 + oy);
        c.stroke();
      }
  };
  for (let i = 0; i < 95; i++) fibre(r.range(26, 100), r.range(0.4, 1.05), `rgba(255,251,238,${r.range(0.18, 0.5)})`);
  for (let i = 0; i < 75; i++) fibre(r.range(16, 80), r.range(0.22, 0.55), `rgba(134,104,66,${r.range(0.07, 0.2)})`);
  for (let i = 0; i < 8; i++) fibre(r.range(4, 10), r.range(0.6, 1.1), `rgba(116,82,48,${r.range(0.16, 0.34)})`); // flecks of bark
  return c.canvas;
}

/** What is missing along a torn edge: opaque outside the sheet, clear inside. Repeats seamlessly along its length. */
function bite(px) {
  const [L, E] = EDGE,
    w = L * px,
    e = E * px,
    c = Object.assign(document.createElement('canvas'), { width: w, height: e }).getContext('2d'),
    r = makeRng('deckle');
  const waves = Array.from({ length: 24 }, (_, i) => [i < 8 ? 1 + i : r.int(10, 80), r() * 6.283, 0]);
  waves.forEach((q) => {
    q[2] = 0.95 / Math.pow(q[0], 0.58);
  });
  const y = (x) => {
    let v = 0;
    for (const [f, p, a] of waves) v += Math.sin((x / w) * 6.283 * f + p) * a;
    return (3.7 + v) * px;
  };
  c.fillStyle = '#000';
  c.beginPath();
  c.moveTo(0, 0);
  for (let x = 0; x <= w; x++) c.lineTo(x, Math.max(0.6, y(x)));
  c.lineTo(w, 0);
  c.fill();
  // thin, half transparent paper just inside the tear
  for (const [o, a] of [
    [0.8, 0.42],
    [1.9, 0.18],
    [3.2, 0.08],
  ]) {
    c.fillStyle = `rgba(0,0,0,${a})`;
    c.beginPath();
    c.moveTo(0, 0);
    for (let x = 0; x <= w; x += 2) c.lineTo(x, Math.max(0.6, y(x)) + o * px);
    c.lineTo(w, 0);
    c.fill();
  }
  // fibres that stand out of it
  c.globalCompositeOperation = 'destination-out';
  c.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const x = r() * w,
      a = r.range(-1.25, 1.25),
      l = r.range(1.6, 5) * px,
      y0 = y(x) + 1.2 * px,
      bend = r.range(-1.6, 1.6) * px;
    c.strokeStyle = `rgba(0,0,0,${r.range(0.2, 0.7)})`;
    c.lineWidth = r.range(0.35, 0.7) * px;
    for (const o of [-w, 0, w]) {
      c.beginPath();
      c.moveTo(x + o, y0);
      c.quadraticCurveTo(x + o + Math.sin(a) * l * 0.5 + bend, y0 - Math.cos(a) * l * 0.6, x + o + Math.sin(a) * l, y0 - Math.cos(a) * l);
      c.stroke();
    }
  }
  return c.canvas;
}
function turned(src, quarter) {
  // 0 top, 1 right, 2 bottom, 3 left
  const { width: w, height: h } = src,
    side = quarter % 2,
    c = Object.assign(document.createElement('canvas'), { width: side ? h : w, height: side ? w : h }).getContext('2d');
  c.translate(c.canvas.width / 2, c.canvas.height / 2);
  c.rotate((quarter * Math.PI) / 2);
  c.drawImage(src, -w / 2, -h / 2);
  return c.canvas;
}
const url = (canvas, type) => new Promise((done) => canvas.toBlob((b) => done(b ? `url("${URL.createObjectURL(b)}")` : null), type, 0.92));

/** Breath on cold glass: a soft white patch with an uneven rim, published as --breath for the name gate. */
export async function makeBreath() {
  const w = 156,
    hgt = 130,
    c = Object.assign(document.createElement('canvas'), { width: w, height: hgt }).getContext('2d'),
    img = c.createImageData(w, hgt),
    d = img.data,
    r = makeRng('breath');
  for (let y = 0; y < hgt; y++)
    for (let x = 0; x < w; x++) {
      const u = (x / w) * 2 - 1,
        v = (y / hgt) * 2 - 1,
        far = Math.sqrt(Math.sqrt(u ** 4 + v ** 4)),
        n = fbm3(u * 2.4 + 9, v * 2 + 3, 0.5, 4) - 0.5,
        i = (y * w + x) * 4;
      const a =
        smoothstep(1, 0.64, far + n * 0.36 * smoothstep(0.55, 0.88, far)) * (0.86 + n * 0.16) * (1 - r() * 0.04) * smoothstep(1, 0.88, far);
      d[i] = 229;
      d[i + 1] = 237;
      d[i + 2] = 247;
      d[i + 3] = 255 * Math.min(1, a);
    }
  c.putImageData(img, 0, 0);
  const u = await url(c.canvas);
  if (u) document.documentElement.style.setProperty('--breath', u);
}

let made = null;
/** Paint the paper once and publish it to the stylesheet. */
export function makePaper() {
  return (made ??= (async () => {
    const px = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1))),
      root = document.documentElement.style;
    const torn = bite(px),
      set = async (name, canvas, type) => {
        const u = await url(canvas, type);
        if (u) root.setProperty(name, u);
      };
    await Promise.all(['t', 'r', 'b', 'l'].map((side, i) => set(`--bite-${side}`, i ? turned(torn, i) : torn)));
    await new Promise((r) => setTimeout(r, 30));
    await set('--washi', tile(Math.round(SIZE * Math.min(px, 1.5))), 'image/jpeg');
  })().catch((e) => console.warn('[ui] plain paper', e)));
}
