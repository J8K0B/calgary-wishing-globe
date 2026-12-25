import { stockTile } from '../ui/paper.js';

// What card, film and living card share. `sheet()` makes a canvas; let go of it with width = 0, phones are short of canvas memory.
export const sheet = (w, h = w) => {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w));
  cv.height = Math.max(1, Math.round(h));
  return cv;
};
/** "12 of 42 brands", of whoever the globe belongs to. Whoever has found nothing yet is not reminded of it: then it says where the globe is. */
export const brandsOf = ({ owner, eggs }) => {
  const n = owner.mine ? eggs.count : owner.brandCount || 0;
  return n ? `${n} of ${eggs.total} brands` : 'Calgary, Alberta';
};

/** The tooth of the card over everything that lies on it, so that a photograph looks printed as well. */
let tile = null;
export function tooth(c, w, h, k = 0.5) {
  tile ??= stockTile(320);
  c.save();
  c.globalAlpha = k;
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = c.createPattern(tile, 'repeat');
  c.fillRect(0, 0, w, h);
  c.restore();
}
/** A soft shadow on paper. */
export function shade(c, x, y, rx, ry, a) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  const g = c.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
  g.addColorStop(0, `rgba(40,44,62,${a})`);
  g.addColorStop(0.6, `rgba(40,44,62,${a * 0.45})`);
  g.addColorStop(1, 'rgba(40,44,62,0)');
  c.fillStyle = g;
  c.fillRect(-rx, -rx, rx * 2, rx * 2);
  c.restore();
}
