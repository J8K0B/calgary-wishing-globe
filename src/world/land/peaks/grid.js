// The grid the Rockies are carved on: a piece of a ring behind the city, seen from above. Rows run outward from the foothills to the glass, columns
// along the range from left to right. Shared by whoever carves, by the page that asks for heights, and by the workshop (core/works/bench.js).
import { ROCKIES } from '../../../core/layout.js';

export const NA = 1024,
  NR = 256; //                     columns along the range, rows from the foothills to the glass (NR + 1 of them, NA + 1 columns). Powers of two, for mesh.js
export const A0 = -1.5,
  A1 = 1.5; //                     angles of the first and the last column, 0 straight behind the Dome, growing toward +x
export const R0 = ROCKIES.inner - 0.15,
  R1 = 9.75;

export const colAngle = (i) => A0 + (i / NA) * (A1 - A0);
export const colAt = (a) => ((a - A0) / (A1 - A0)) * NA;
export const rowRadius = (j) => R0 + (j / NR) * (R1 - R0);
export const rowAt = (r) => ((r - R0) / (R1 - R0)) * NR;
export const place = (i, j) => {
  const a = colAngle(i),
    r = rowRadius(j);
  return [Math.sin(a) * r, -Math.cos(a) * r];
};

/** (x, z) => height above GROUND, bilinear on the grid `h` of (NR + 1) rows by (NA + 1) columns; 0 where there are no mountains. */
export function sampler(h) {
  const W = NA + 1;
  return (x, z) => {
    if (z > 0) return 0;
    const v = rowAt(Math.sqrt(x * x + z * z)),
      u = colAt(Math.atan2(x, -z));
    if (v <= 0 || v >= NR || u <= 0 || u >= NA) return 0;
    const j = v | 0,
      i = u | 0,
      fv = v - j,
      fu = u - i,
      o = j * W + i;
    return (h[o] * (1 - fu) + h[o + 1] * fu) * (1 - fv) + (h[o + W] * (1 - fu) + h[o + W + 1] * fu) * fv;
  };
}
