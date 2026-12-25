// The two crests of the spring of 2004, in our own strokes: a C that burns, and a bolt. Each is one closed line, y up, about as large as the unit circle.
//
//   trace(c, FLAME, x, y, size)         the line as a path on a canvas, to be filled or stroked
//   crests()                            both as distances in one small texture (r the C, g the bolt), so that a shader has them sharp from any distance:
//                                       d = (texture(t, k*.5/REACH + .5).r - .5)*2.*FAR, k in the units of the line, d < 0 inside
import { DataTexture, LinearFilter, RGFormat, UnsignedByteType } from 'three';

const { min, max, sqrt, round } = Math;
/** A line out of curves: where it begins, then [two handles, end] or [end]. n: points for each curve. */
function line([start, ...parts], n = 7) {
  const out = [start];
  let a = start;
  for (const p of parts) {
    if (p.length === 2) out.push(p);
    else {
      const [bx, by, cx, cy, dx, dy] = p;
      for (let i = 1; i <= n; i++) {
        const t = i / n,
          u = 1 - t,
          q = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        out.push([a[0] * q[0] + bx * q[1] + cx * q[2] + dx * q[3], a[1] * q[0] + by * q[1] + cy * q[2] + dy * q[3]]);
      }
    }
    a = out[out.length - 1];
  }
  return out;
}
/** It opens to the right, and five tongues of fire blow away to the left. */
export const FLAME = line([
  [0.7, 0.5],
  [0.54, 0.68, 0.32, 0.77, 0.06, 0.77],
  [-0.12, 0.77, -0.34, 0.84, -0.5, 1.02],
  [-0.52, 0.88, -0.48, 0.76, -0.38, 0.65],
  [-0.54, 0.64, -0.76, 0.68, -0.92, 0.82],
  [-0.9, 0.62, -0.8, 0.46, -0.62, 0.36],
  [-0.78, 0.3, -0.98, 0.3, -1.14, 0.4],
  [-1.06, 0.2, -0.92, 0.08, -0.72, 0.03],
  [-0.86, -0.06, -1.02, -0.1, -1.16, -0.05],
  [-1.04, -0.22, -0.88, -0.3, -0.69, -0.3],
  [-0.78, -0.4, -0.88, -0.46, -1.0, -0.47],
  [-0.84, -0.6, -0.68, -0.62, -0.54, -0.58],
  [-0.36, -0.74, -0.14, -0.82, 0.1, -0.82],
  [0.34, -0.82, 0.56, -0.72, 0.72, -0.54],
  [0.43, -0.27],
  [0.35, -0.38, 0.25, -0.43, 0.13, -0.43],
  [-0.12, -0.43, -0.27, -0.24, -0.27, -0.01],
  [-0.27, 0.23, -0.12, 0.4, 0.12, 0.4],
  [0.24, 0.4, 0.34, 0.35, 0.42, 0.24],
]);
export const BOLT = line([[0.3, 1.0], [-0.5, 0.02], [-0.06, 0.06], [-0.34, -1.0], [0.52, 0.24], [0.07, 0.18]]); // prettier-ignore

export function trace(c, points, x, y, size) {
  c.beginPath();
  points.forEach(([px, py], i) => c[i ? 'lineTo' : 'moveTo'](x + px * size, y - py * size));
  c.closePath();
}

/** How much of the plane the texture shows, and how far from the line it still counts. */
export const REACH = 1.3,
  FAR = 0.3;
function distance(points, x, y) {
  let d = 1e9,
    inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i],
      b = points[j],
      ex = b[0] - a[0],
      ey = b[1] - a[1],
      px = x - a[0],
      py = y - a[1],
      t = max(0, min(1, (px * ex + py * ey) / (ex * ex + ey * ey || 1))),
      dx = px - ex * t,
      dy = py - ey * t;
    d = min(d, dx * dx + dy * dy);
    if (a[1] > y !== b[1] > y && x < (ex * py) / ey + a[0]) inside = !inside;
  }
  return inside ? -sqrt(d) : sqrt(d);
}
export function crests(n = 96) {
  const data = new Uint8Array(n * n * 2),
    byte = (d) => round(255 * max(0, min(1, 0.5 + d / (2 * FAR))));
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 2 * REACH,
        y = ((j + 0.5) / n - 0.5) * 2 * REACH;
      data[(j * n + i) * 2] = byte(distance(FLAME, x, y));
      data[(j * n + i) * 2 + 1] = byte(distance(BOLT, x, y));
    }
  const t = new DataTexture(data, n, n, RGFormat, UnsignedByteType);
  t.magFilter = t.minFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
