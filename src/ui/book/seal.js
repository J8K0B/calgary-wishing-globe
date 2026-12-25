import { canvas, letterOf, ownPatch, pen, toCanvas } from './burn.js';

// A bridge for src/share, whose cards, films and prints are still those of the original and call these names. What they get is the visitor's own brand burnt
// into leather (ownPatch in burn.js) and wood type. Nothing else uses this file: it goes as soon as they draw with ownPatch and their own letters.
export { pen, toCanvas, ownPatch, ownPatch as drawHanko };
export const initial = letterOf;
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
