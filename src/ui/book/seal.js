import { WEIGHT, initialOf, lay, ownBrand } from './brands.js';
import { canvas, pen, toCanvas } from './burn.js';

// A bridge for src/share, which still asks for a seal and for brushed writing: it gets a brand and wood type instead. Nothing else uses this file. It can go
// as soon as the cards, films and prints there draw with ctx.eggs.brand(...) and their own letters.
export { pen, toCanvas };
export const initial = (name) => initialOf(name) || 'C';

/** Somebody's brand, their letter on a rocker, in red ink. x, y: its middle. */
export function drawHanko(c, { name, x = 0, y = 0, size = 48, turn = -0.04 }) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(size / 110, size / 110);
  c.lineCap = c.lineJoin = 'round';
  c.lineWidth = WEIGHT;
  c.strokeStyle = '#ae2018';
  c.beginPath();
  lay(c, ownBrand('rocking', initial(name)).strokes);
  c.stroke();
  c.restore();
}
export function drawStamp() {}

/** Writing as a job for work.js. What the old card wrote down its side in four signs is now the year, in four numbers. */
const YEAR = { 謹: '2', 賀: '0', 新: '2', 年: '7' };
function job(rows, W, H, font) {
  const el = canvas(W, H),
    c = pen(el),
    size = Math.min((H / rows.length) * 0.92, W * 0.9);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font(size);
  const wide = Math.max(1, ...rows.map((r) => c.measureText(r).width));
  c.font = font(size * Math.min(1, (W * 0.92) / wide));
  rows.forEach((r, i) => c.fillText(r, W / 2, (H * (i + 0.5)) / rows.length));
  const d = c.getImageData(0, 0, W, H).data,
    mask = new Uint8Array(W * H);
  for (let i = 0; i < mask.length; i++) mask[i] = d[i * 4 + 3];
  return { kind: 'print', w: W, h: H, plates: [{ mask, ink: [44, 28, 19] }], seed: 5 };
}
export const brushJob = (text, { W, H }) =>
  job(
    [...text].map((t) => YEAR[t] ?? t),
    Math.round(W),
    Math.round(H),
    (s) => `400 ${s}px Sancreek, serif`,
  );
export const lineJob = (text, { W, H }) => job([text], Math.round(W), Math.round(H), (s) => `500 ${s}px Caveat, cursive`);
