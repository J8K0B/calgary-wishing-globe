import { makeRng, fbm3, smoothstep } from '../core/random.js';

// Poster stock and printer's ink, made in the browser and handed to the stylesheet as custom properties:
//   --stock  one seamless tile of straw board on clear ground, so that it lies on paper of any colour
//   --worn   a mask of the same kind: where the wood type did not take the ink everywhere
// Without them paper and type are plain, and nothing else is missing. For pictures there are the tiles themselves: stockTile(px), wornTile(px) -> canvas.
const STOCK = 320,
  WORN = 256; // CSS pixels, see style.css

const canvas = (w, h = w) => Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');

/** Draws something at (x, y), no further than R from it, and once more on the other side of the tile when it reaches over a seam. */
function seamless(size, x, y, R, draw) {
  for (const u of [x - size, x, x + size])
    for (const v of [y - size, y, y + size]) if (u + R > 0 && u - R < size && v + R > 0 && v - R < size) draw(u, v);
}

export function stockTile(px) {
  const c = canvas(px),
    r = makeRng('paper'),
    k = px / STOCK;
  // cloudiness: a coarse periodic lattice, smoothly enlarged, lighter and darker than the paper it lies on
  const n = 12,
    lattice = Array.from({ length: n * n }, () => r()),
    img = c.createImageData(px, px),
    d = img.data,
    at = (x, y) => lattice[(y % n) * n + (x % n)],
    fade = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < px; y++) {
    const v = (y / px) * n,
      y0 = Math.floor(v),
      fy = fade(v - y0);
    for (let x = 0; x < px; x++) {
      const u = (x / px) * n,
        x0 = Math.floor(u),
        fx = fade(u - x0),
        a = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx,
        b = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx,
        l = (a * (1 - fy) + b * fy - 0.5) * 0.5 + (r() - 0.5) * 0.75,
        i = (y * px + x) * 4;
      d[i] = l < 0 ? 104 : 255;
      d[i + 1] = l < 0 ? 70 : 250;
      d[i + 2] = l < 0 ? 28 : 232;
      d[i + 3] = Math.abs(l) * (l < 0 ? 34 : 60);
    }
  }
  c.putImageData(img, 0, 0);
  // chopped straw: short, stiff, lying every which way, most of it paler than the pulp
  c.lineCap = 'butt';
  const straw = (long, wide, style) => {
    const a = r() * Math.PI,
      bend = r.range(-0.2, 0.2),
      dx = (Math.cos(a) * long * k) / 2,
      dy = (Math.sin(a) * long * k) / 2;
    c.strokeStyle = style;
    c.lineWidth = wide * k;
    seamless(px, r() * px, r() * px, long * k, (x, y) => {
      c.beginPath();
      c.moveTo(x - dx, y - dy);
      c.quadraticCurveTo(x + dy * bend, y - dx * bend, x + dx, y + dy);
      c.stroke();
    });
  };
  for (let i = 0; i < 220; i++) straw(r.range(3, 10), r.range(0.45, 1.1), `rgba(255,250,232,${r.range(0.16, 0.42)})`);
  for (let i = 0; i < 200; i++) straw(r.range(2.5, 8), r.range(0.4, 0.9), `rgba(134,94,42,${r.range(0.1, 0.26)})`);
  for (let i = 0; i < 26; i++) straw(r.range(1, 3.2), r.range(0.5, 1.1), `rgba(64,42,22,${r.range(0.18, 0.4)})`); // and a husk here and there
  return c.canvas;
}

export function wornTile(px) {
  const c = canvas(px),
    r = makeRng('ink'),
    k = px / WORN;
  c.fillRect(0, 0, px, px);
  c.globalCompositeOperation = 'destination-out';
  // Thin patches first, then the grain of the wood, then the pinholes, which come in swarms where the type was worn.
  for (let i = 0; i < 26; i++) {
    const R = r.range(14, 40) * k,
      a = r.range(0.04, 0.12);
    seamless(px, r() * px, r() * px, R, (x, y) => {
      const g = c.createRadialGradient(x, y, 0, x, y, R);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - R, y - R, 2 * R, 2 * R);
    });
  }
  for (let i = 0; i < 60; i++) {
    const long = r.range(8, 46) * k,
      tilt = r.range(-0.6, 0.6) * k;
    c.strokeStyle = `rgba(0,0,0,${r.range(0.05, 0.24)})`;
    c.lineWidth = r.range(0.35, 0.8) * k;
    seamless(px, r() * px, r() * px, long, (x, y) => {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + long, y + tilt);
      c.stroke();
    });
  }
  for (let s = 0; s < 34; s++) {
    const cx = r() * px,
      cy = r() * px,
      wide = r.range(8, 34) * k;
    for (let i = r.int(5, 22); i > 0; i--) {
      const a = r() * 6.283,
        far = wide * r() ** 0.8,
        R = r.range(0.25, 0.85) * k,
        long = R * r.range(0.8, 1.6);
      c.fillStyle = `rgba(0,0,0,${r.range(0.25, 0.75)})`;
      seamless(px, cx + Math.cos(a) * far, cy + Math.sin(a) * far * 0.7, long + R, (x, y) => {
        c.beginPath();
        c.ellipse(x, y, long, R, a, 0, 6.283);
        c.fill();
      });
    }
  }
  return c.canvas;
}

const url = (el, type) => new Promise((done) => el.toBlob((b) => done(b ? `url("${URL.createObjectURL(b)}")` : null), type, 0.9)),
  publish = async (name, el, type) => {
    const u = await url(el, type);
    if (u) document.documentElement.style.setProperty(name, u);
  };

/** Breath on cold glass: a soft white patch with an uneven rim, published as --breath for the name gate. */
export async function makeBreath() {
  const w = 156,
    hgt = 130,
    c = canvas(w, hgt),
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
  await publish('--breath', c.canvas);
}

let made = null;
/** Make stock and ink once and publish them to the stylesheet. */
export function makePaper() {
  return (made ??= (async () => {
    const px = Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
    await publish('--worn', wornTile(WORN * px), 'image/webp');
    await new Promise((r) => setTimeout(r, 30));
    await publish('--stock', stockTile(Math.round(STOCK * Math.min(px, 1.5))), 'image/webp');
  })().catch((e) => console.warn('[ui] plain paper', e)));
}
