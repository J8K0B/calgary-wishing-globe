import { hashString, makeRng, noise3, clamp, smoothstep, TAU } from '../core/random.js';

// What the card is printed with: a sheet of kozo paper, a wood-block sun, bands of mist and cut gold leaf. All of it is drawn
// here, once per card. `sheet()` makes a canvas; let go of it with width = 0, phones are short of canvas memory.
export const sheet = (w, h = w) => {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  return cv;
};
export const INK = '#1d1a18',
  SOFT = '#4b4036';

/** Somebody's seal on a scrap of paper, for pictures: the letters of a seal are what the red leaves free. x, y: its middle. Load the glyphs first. */
export async function scrap(c, name, x, y, size) {
  const { drawHanko } = await import('../ui/book/seal.js'),
    slip = washi(size * 2, size * 2, name);
  c.save();
  c.shadowColor = 'rgba(0,0,0,.55)';
  c.shadowBlur = size * 0.1;
  c.translate(x, y);
  c.rotate(-0.025);
  c.drawImage(slip, -size / 2, -size / 2, size, size);
  slip.width = 0;
  c.shadowBlur = 0;
  drawHanko(c, { name, size: size * 0.83 });
  c.restore();
}
/** "12 of 42", of whoever the globe belongs to. */
export const stampsOf = ({ owner, eggs }) => `${owner.mine ? eggs.count : owner.stampCount || 0} of ${eggs.total}`;

/** Two small tiles: fine tooth, and specks where the ink did not take. */
let tooth = null,
  specks = null;
function tiles() {
  if (tooth) return;
  const n = 256,
    r = makeRng(20270101),
    make = (f) => {
      const cv = sheet(n),
        c = cv.getContext('2d'),
        im = c.createImageData(n, n);
      for (let i = 0; i < n * n; i++) f(im.data, i * 4, i % n, Math.floor(i / n));
      c.putImageData(im, 0, 0);
      return cv;
    };
  const rough = Float32Array.from({ length: n * n }, () => r()),
    at = (x, y) => rough[((y + n) % n) * n + ((x + n) % n)];
  tooth = make((d, i, x, y) => {
    const v = (at(x, y) * 2 + at(x + 1, y) + at(x, y + 1)) / 4 - (at(x - 1, y - 1) + at(x + 2, y + 1)) / 2;
    d[i] = d[i + 1] = d[i + 2] = v > 0 ? 255 : 40;
    d[i + 3] = clamp(Math.abs(v) * 90, 0, 60);
  });
  specks = make((d, i, x, y) => {
    const v = (at(x, y) + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1)) / 4;
    d[i + 3] = 255 * smoothstep(0.6, 0.8, v);
  });
}
const lay = (c, tile, w, h) => {
  c.fillStyle = c.createPattern(tile, 'repeat');
  c.fillRect(0, 0, w, h);
};

/** A sheet of washi: cloudy when held to the light, long fibres, a few flecks of bark. */
export function washi(w, h, seed = 1) {
  tiles();
  const cv = sheet(w, h),
    c = cv.getContext('2d'),
    r = makeRng(`washi:${seed}`),
    q = 8,
    m = sheet(w / q, h / q),
    mc = m.getContext('2d'),
    im = mc.createImageData(m.width, m.height),
    z = r() * 90;
  for (let y = 0, i = 0; y < m.height; y++)
    for (let x = 0; x < m.width; x++, i += 4) {
      const v = noise3(x * 0.045, y * 0.045, z) * 0.6 + noise3(x * 0.16, y * 0.16, z + 7) * 0.4,
        k = (v - 0.5) * 15;
      im.data[i] = 246 + k;
      im.data[i + 1] = 238 + k;
      im.data[i + 2] = 221 + k * 1.25;
      im.data[i + 3] = 255;
    }
  mc.putImageData(im, 0, 0);
  c.imageSmoothingQuality = 'high';
  c.drawImage(m, 0, 0, w, h);
  m.width = 0;
  c.lineCap = 'round';
  const s = w / 1440,
    many = Math.round((w * h) / (2100 * s * s));
  for (let i = 0; i < many; i++) {
    // fibres: pale ones on top, darker ones below, a few long
    const x = r() * w,
      y = r() * h,
      l = (r() < 0.08 ? 150 + r() * 160 : 16 + r() * 66) * s,
      a = r() * TAU,
      b = a + (r() - 0.5) * 1.7,
      pale = r() < 0.6;
    c.lineWidth = (0.6 + r() * 1.1) * s;
    c.strokeStyle = pale ? `rgba(255,253,246,${0.25 + r() * 0.35})` : `rgba(150,124,84,${0.06 + r() * 0.12})`;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(
      x + Math.cos(a) * l * 0.5,
      y + Math.sin(a) * l * 0.5,
      x + (Math.cos(a) + Math.cos(b)) * l * 0.5,
      y + (Math.sin(a) + Math.sin(b)) * l * 0.5,
    );
    c.stroke();
  }
  for (let i = 0; i < 46; i++) {
    c.save();
    c.translate(r() * w, r() * h);
    c.rotate(r() * TAU);
    c.fillStyle = `rgba(${110 + r() * 40},${76 + r() * 30},44,${0.2 + r() * 0.3})`;
    c.fillRect(0, 0, (2 + r() * 7) * s, (0.8 + r() * 1.2) * s);
    c.restore();
  }
  c.globalAlpha = 0.34;
  lay(c, tooth, w, h);
  c.globalAlpha = 1;
  return cv;
}
/** The tooth of the paper over something printed on it. */
export function grain(c, w, h, k = 0.4) {
  tiles();
  c.save();
  c.globalAlpha = k;
  c.globalCompositeOperation = 'soft-light';
  lay(c, tooth, w, h);
  c.restore();
}

/** The first sun, from a wooden block: full at the top, wiped thinner downwards (bokashi), with the turns of the rubbing pad in it. */
export function sun(c, x, y, r, { seed = 1, color = [193, 39, 36], fade = 0.55 } = {}) {
  tiles();
  const n = Math.ceil(r * 2 + 8),
    cv = sheet(n),
    d = cv.getContext('2d'),
    rnd = makeRng(`sun:${seed}`),
    m = n / 2,
    g = d.createLinearGradient(0, m - r, 0, m + r),
    [R, G, B] = color;
  g.addColorStop(0, `rgba(${R - 14},${G - 8},${B - 4},.97)`);
  g.addColorStop(0.42, `rgba(${R},${G},${B},.94)`);
  g.addColorStop(1, `rgba(${R + 22},${G + 34},${B + 22},${1 - fade})`);
  d.fillStyle = g;
  d.beginPath();
  for (let i = 0; i <= 180; i++) {
    const a = (i / 180) * TAU,
      q = r * (1 + (noise3(Math.cos(a) * 9, Math.sin(a) * 9, 3) - 0.5) * 0.0045);
    d.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q);
  }
  d.fill();
  d.globalCompositeOperation = 'destination-out';
  d.lineCap = 'round';
  for (let i = 0; i < 190; i++) {
    const a = rnd() * TAU,
      q = Math.sqrt(rnd()) * r,
      w = r * (0.12 + rnd() * 0.16),
      b = rnd() * TAU;
    d.lineWidth = r * (0.004 + rnd() * 0.012);
    d.strokeStyle = `rgba(0,0,0,${0.02 + rnd() * 0.045})`;
    d.beginPath();
    d.arc(m + Math.cos(a) * q, m + Math.sin(a) * q, w, b, b + 1.2 + rnd() * 2.4);
    d.stroke();
  }
  d.globalAlpha = 0.2;
  lay(d, specks, n, n);
  d.globalAlpha = 1;
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.drawImage(cv, x - m, y - m);
  c.restore();
  cv.width = 0;
}

/** Bands of mist as painters of folding screens drew them: long, flat, stepped, in pale gold. rows: [x, y, w], each `t` thick and lying on the next. */
export function mist(c, rows, t, seed = 1) {
  tiles();
  const q = t / 2,
    x0 = Math.min(...rows.map((r) => r[0])),
    x1 = Math.max(...rows.map((r) => r[0] + r[2])),
    y0 = rows[0][1],
    W = x1 - x0,
    H = rows.length * t,
    cv = sheet(W, H),
    d = cv.getContext('2d'),
    path = new Path2D(),
    foot = new Path2D();
  d.translate(-x0, -y0);
  rows.forEach(([x, , w], i) => path.roundRect(x, y0 + i * t, w, t + (i < rows.length - 1 ? 0.6 : 0), q));
  for (let i = 1; i < rows.length; i++) {
    const [ax, , aw] = rows[i - 1],
      [bx, , bw] = rows[i],
      b = y0 + i * t;
    for (const [u, v, s] of [
      [ax, bx, -1],
      [ax + aw, bx + bw, 1],
    ]) {
      // the shorter band runs out into the longer one in an S
      if (Math.abs(u - v) < t) continue;
      const x = s > 0 ? Math.min(u, v) : Math.max(u, v),
        up = x === u ? -1 : 1;
      foot.moveTo(x - s * q, b - up * 0.6);
      foot.lineTo(x - s * q, b + up * q);
      foot.lineTo(x, b + up * q);
      foot.arcTo(x, b, x + s * q, b, q);
      foot.lineTo(x + s * q, b - up * 0.6);
      foot.closePath();
    }
  }
  const g = d.createLinearGradient(x0, 0, x1, 0),
    r = makeRng(`mist:${seed}`);
  for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, i % 2 ? '#efdcae' : '#dfc286');
  d.fillStyle = g;
  d.fill(path);
  d.fill(foot, 'evenodd');
  d.globalCompositeOperation = 'source-atop';
  for (let i = (W * H) / 90; i > 0; i--) {
    d.fillStyle = r.pick(['rgba(255,247,218,.6)', 'rgba(160,112,40,.34)', 'rgba(203,158,72,.55)']);
    d.fillRect(x0 + r() * W, y0 + r() * H, 0.8 + r() * 2.4, 0.8 + r() * 1.8);
  }
  c.drawImage(cv, x0, y0);
  cv.width = 0;
}

/** A ring drawn with one breath and a wide brush (enso): it sets down wet, turns once and runs dry before it closes. w: how wide. */
export function enso(c, x, y, r, w, { seed = 1, from = -2.45, ink = '29,26,24' } = {}) {
  const rnd = makeRng(`enso:${seed}`),
    many = Math.round(w * 1.5),
    z = rnd() * 50,
    n = 150;
  c.save();
  c.lineCap = 'butt';
  c.lineJoin = 'round';
  for (let i = 0; i < many; i++) {
    const u = (i + 0.5) / many,
      edge = 1 - Math.abs(u - 0.5) * 2,
      a0 = from + (rnd() - 0.5) * 0.05 - 0.05 * Math.sqrt(edge),
      sweep = TAU * (0.955 + 0.03 * rnd()),
      t = (w / many) * (1.5 + rnd() * 1.1);
    let on = false;
    c.lineWidth = t;
    c.strokeStyle = `rgba(${ink},${0.72 + rnd() * 0.25})`;
    c.beginPath();
    for (let j = 0; j <= n; j++) {
      // the ring swells and thins; each hair leaves the paper where it has no ink left
      const v = j / n,
        a = a0 + v * sweep,
        thick = 0.8 + 0.3 * noise3(v * 3.1, z, 1) + 0.12 * Math.sin(v * 5),
        q = r + (u - 0.5) * w * thick + (noise3(v * 2.2, z, 9) - 0.5) * w * 0.35,
        wet = 1.12 - v * 0.95 + (noise3(v * 7, i * 0.21, z) - 0.5) * 0.75 + edge * 0.12,
        px = x + Math.cos(a) * q,
        py = y + Math.sin(a) * q;
      if (wet > 0.22) {
        if (on) c.lineTo(px, py);
        else c.moveTo(px, py);
        on = true;
      } else on = false;
    }
    c.stroke();
  }
  c.restore();
}

/** Cut gold leaf (kirihaku) and dust (sunago), strewn where `where(x, y)` says 0..1. */
export function gold(c, w, h, { seed = 1, many = 900, s = 1, where = () => 1 }) {
  const r = makeRng(`gold:${seed}`),
    tones = ['#c79a45', '#e3c273', '#a87a2d', '#d8ae58', '#f0d894'];
  for (let i = 0; i < many; i++) {
    const x = r() * w,
      y = r() * h,
      k = r(),
      leaf = r() < 0.16,
      q = (leaf ? 5 + r() * r() * 17 : 0.9 + r() * 2.2) * s,
      a = r() * TAU,
      t = r.pick(tones);
    if (k > where(x / w, y / h)) continue;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    if (leaf) {
      const e = q * (0.35 + r() * 0.65),
        g = c.createLinearGradient(-q / 2, -e / 2, q / 2, e / 2);
      g.addColorStop(0, t);
      g.addColorStop(0.45, r.pick(tones));
      g.addColorStop(1, r.pick(tones));
      c.fillStyle = 'rgba(70,45,10,.22)';
      c.fillRect(-q / 2 + 0.8 * s, -e / 2 + 0.9 * s, q, e);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(-q / 2, -e / 2);
      c.lineTo(q / 2 - r() * q * 0.3, -e / 2);
      c.lineTo(q / 2, e / 2 - r() * e * 0.3);
      c.lineTo(-q / 2 + r() * q * 0.35, e / 2);
      c.fill();
    } else {
      c.fillStyle = t;
      c.beginPath();
      c.ellipse(0, 0, q * 0.6, q * 0.42, 0, 0, TAU);
      c.fill();
    }
    c.restore();
  }
}
/** The same number for the same person, always. */
export const lucky = (key) => {
  const h = hashString(`otoshidama:${key}`);
  return String(h % 1000000).padStart(6, '0');
};
