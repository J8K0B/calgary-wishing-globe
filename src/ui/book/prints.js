import { glyphs } from '../../core/fonts.js';
import { hash, toCanvas } from './burn.js';
import { Block } from './cuts.js';
import { work } from './work.js';
import { calgary } from './prints/calgary.js';
import { domeGroup } from './prints/dome.js';
import { games } from './prints/games.js';
import { globes } from './prints/globe.js';
import { stampede } from './prints/stampede.js';

// The forty-two prints. Each is a small picture cut in linoleum, in dark ink and one or two colours: cuts.js has the knives and what everybody needs (the Dome,
// the Tower, the Rockies, hats, horses), the files in prints/ have the pictures, and press.js prints them.
//
//   await picture(id, px, { name })   -> a canvas, px wide and five sixths as high, clear where the paper shows. Kept, so that asking twice costs nothing
export const INKS = {
  k: [44, 28, 19],
  red: [186, 45, 30],
  denim: [48, 86, 128],
  brass: [217, 155, 52],
  ice: [140, 182, 200],
  pink: [226, 134, 108],
  sage: [104, 132, 88],
  teal: [44, 128, 128],
  rust: [176, 88, 40],
  green: [96, 164, 112],
};
const PRINTS = { ...stampede, ...domeGroup, ...games, ...calgary, ...globes };
const kept = new Map();

export function picture(id, px, { name = '' } = {}) {
  const make = PRINTS[id];
  if (!make) return Promise.resolve(null);
  const key = `${id}|${px}|${name}`;
  let q = kept.get(key);
  if (!q) {
    kept.set(key, (q = pull(id, make, px, name)));
    if (kept.size > 60) kept.delete(kept.keys().next().value);
  }
  // the page gets a copy: it is let go when the page is far away
  return q.then((c) => {
    const o = document.createElement('canvas');
    o.width = c.width;
    o.height = c.height;
    o.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0);
    return o;
  });
}
async function pull(id, { inks = [], draw }, px, name) {
  await glyphs(`YAHOO! SOLD 1289: ${name}`, ['Sancreek']); // the wood type has to be on the table before anything is inked
  const b = new Block(px, inks.length, hash(id));
  draw(b, { name });
  b.trim();
  const m = b.masks(),
    r = hash(id),
    off = (k) => (((r >> k) & 15) / 15 - 0.5) * 1.1; // the colours never sit quite where they should
  const plates = [];
  if (m.a) plates.push({ mask: m.a, ink: INKS[inks[0]], dx: off(0), dy: off(4) });
  if (m.b) plates.push({ mask: m.b, ink: INKS[inks[1]], dx: off(8), dy: off(12) });
  plates.push({ mask: m.k, ink: INKS.k });
  return toCanvas(await work({ kind: 'print', w: b.w, h: b.h, plates, seed: r }), b.w, b.h);
}
