import { makeRng } from '../../core/random.js';

// Nishiki (錦), the brocade of the covers: hemp leaves (麻の葉, asanoha) in dull gold on indigo, with roundels of Fuji. Drawn flat
// first, then woven: every pixel is lit as part of a thread. One tile, 240 x 208, handed to the stylesheet as --brocade.
const W = 480,
  H = 416,
  A = 60,
  R = 52;
let made = null;
export function weave() {
  return (made ??= new Promise((done) => {
    const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
      c = cv.getContext('2d', { willReadFrequently: true }),
      r = makeRng('nishiki');
    c.fillStyle = '#1c2a4e';
    c.fillRect(0, 0, W, H);
    c.strokeStyle = '#a98238';
    c.lineWidth = 2.6;
    c.lineCap = 'round';
    const l = (...p) => {
      c.beginPath();
      p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    };
    for (let j = -1; j <= H / R; j++)
      for (let i = -2; i <= W / A + 1; i++) {
        // triangles, each opened to its middle
        const x = i * A + (j & 1 ? A / 2 : 0),
          y = j * R,
          up = [
            [x, y],
            [x + A, y],
            [x + A / 2, y + R],
          ],
          dn = [
            [x + A / 2, y + R],
            [x + A * 1.5, y + R],
            [x + A, y],
          ];
        for (const t of [up, dn]) {
          const m = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3];
          l(t[0], t[1]);
          l(t[1], t[2]);
          l(t[2], t[0]);
          for (const p of t) l(m, p);
        }
      }
    for (const [x, y, red] of [
      [120, 104, 1],
      [360, 312, 1],
    ])
      for (const [ox, oy] of [[0, 0]]) {
        c.save();
        c.translate(x + ox, y + oy);
        c.fillStyle = '#1c2a4e';
        c.beginPath();
        c.arc(0, 0, 62, 0, 7);
        c.fill();
        c.fillStyle = red ? '#9c2b28' : '#2c4a4e';
        c.beginPath();
        c.arc(0, 0, 55, 0, 7);
        c.fill();
        c.lineWidth = 4;
        c.strokeStyle = '#c39a4a';
        c.stroke();
        c.beginPath();
        c.arc(0, 0, 50, 0, 7);
        c.clip();
        c.fillStyle = '#e9dcc0';
        c.beginPath();
        c.moveTo(-52, 26);
        c.bezierCurveTo(-26, 14, -14, -14, -8, -24);
        c.lineTo(-3, -21);
        c.lineTo(2, -24);
        c.lineTo(8, -23);
        c.bezierCurveTo(14, -14, 26, 14, 52, 26);
        c.fill();
        c.fillStyle = '#25396a';
        c.beginPath();
        c.moveTo(-52, 28);
        c.bezierCurveTo(-32, 20, -22, 6, -16, -6);
        c.lineTo(-10, 2);
        c.lineTo(-4, -5);
        c.lineTo(2, 4);
        c.lineTo(8, -4);
        c.lineTo(16, -6);
        c.bezierCurveTo(22, 6, 32, 20, 52, 28);
        c.lineTo(52, 60);
        c.lineTo(-52, 60);
        c.fill();
        c.strokeStyle = '#d2ab59';
        c.lineWidth = 3;
        for (const [y0, x0, x1] of [
          [16, -60, 6],
          [24, -20, 60],
          [32, -60, 30],
          [40, -30, 60],
        ]) {
          c.beginPath();
          c.moveTo(x0, y0);
          c.lineTo(x1, y0);
          c.stroke();
        }
        c.fillStyle = '#d2ab59';
        c.beginPath();
        c.arc(26, -26, 7, 0, 7);
        c.fill();
        c.restore();
      }
    const img = c.getImageData(0, 0, W, H),
      d = img.data,
      weft = Float32Array.from({ length: H }, () => 0.92 + r() * 0.16),
      warp = Float32Array.from({ length: W }, () => 0.94 + r() * 0.12);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4,
          gold = d[i] > 120 && d[i + 2] < 110; // metal thread lies on top, across the warp
        const t = gold
          ? 0.72 + 0.5 * Math.sin(((y % 4) / 4) * Math.PI) * (0.8 + 0.2 * ((x >> 3) & 1))
          : 0.74 + 0.34 * ((x + y * 2) % 6 < 3 ? Math.sin((((x + y * 2) % 3) / 3) * Math.PI) : 0.45);
        const k = t * weft[y] * (gold ? 1 : warp[x]);
        d[i] = Math.min(255, d[i] * k);
        d[i + 1] = Math.min(255, d[i + 1] * k);
        d[i + 2] = Math.min(255, d[i + 2] * k);
      }
    c.putImageData(img, 0, 0);
    cv.toBlob((b) => {
      if (b) document.documentElement.style.setProperty('--brocade', `url("${URL.createObjectURL(b)}")`);
      done();
    });
  }));
}
