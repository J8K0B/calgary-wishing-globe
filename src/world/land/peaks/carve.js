// The Rockies in numbers: the shape of core/heightfield.js, worn by frost and water. A generator, so that it can run in a worker (carve.worker.js) or in
// slices on the page (rockies.system.js).
import { NA, NR, place } from './grid.js';
import { peaksProfile } from '../../../core/heightfield.js';

export function* carve() {
  const W = NA + 1,
    h = new Float32Array(W * (NR + 1));
  for (let j = 0; j <= NR; j++) {
    for (let i = 0; i <= NA; i++) h[j * W + i] = peaksProfile(...place(i, j));
    if (j % 16 === 15) yield;
  }
  return { h };
}
