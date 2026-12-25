// A small plan of the floor, seen from above: how high things stand where. The material (house.js) darkens what lies low beside something high, so that
// chairs and people stand on the floor and do not float over it. What keeps still is drawn once, feet anew whenever somebody moves.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RGBAFormat, UnsignedByteType } from 'three';
import { DOME, GROUND } from '../../../../core/layout.js';
import { FLOOR } from '../../shape.js';
import { PLAN } from './house.js';

const N = 112,
  TOP = 0.6, // heights from here on count as this
  Y = GROUND + FLOOR.y,
  ch = Math.cos(DOME.h),
  sh = Math.sin(DOME.h),
  { min, max, floor, ceil, hypot } = Math,
  scale = N / (PLAN * 2);

/** Each number becomes the mean of those round it, twice over, which is nearly a soft brush. */
function soften(a, r) {
  const b = new Float32Array(a.length);
  for (let pass = 0; pass < 2; pass++)
    for (const [step, line] of [
      [1, N],
      [N, 1],
    ]) {
      for (let j = 0; j < N; j++) {
        let sum = 0;
        for (let i = -r; i < N; i++) {
          if (i + r < N) sum += a[j * line + (i + r) * step];
          if (i - r - 1 >= 0) sum -= a[j * line + (i - r - 1) * step];
          if (i >= 0) b[j * line + i * step] = sum / (2 * r + 1);
        }
      }
      a.set(b);
    }
  return a;
}

export class Plan {
  constructor() {
    this.data = new Uint8Array(N * N * 4);
    this.texture = new DataTexture(this.data, N, N, RGBAFormat, UnsignedByteType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    this.texture.wrapS = this.texture.wrapT = ClampToEdgeWrapping;
    this.texture.needsUpdate = true;
    this.busy = false; // are there feet on it?
  }
  /** The still things, from their finished geometry (in the world). What hangs overhead throws no shade: only what reaches down to knee height counts. */
  still(...geometries) {
    const high = new Float32Array(N * N);
    const mark = (x, z, h) => {
      const i = floor((x + PLAN) * scale),
        j = floor((z + PLAN) * scale);
      if (i >= 0 && j >= 0 && i < N && j < N && h > high[j * N + i]) high[j * N + i] = h;
    };
    const a = [0, 0, 0],
      b = [0, 0, 0],
      c = [0, 0, 0];
    for (const g of geometries) {
      const p = g.attributes.position.array,
        q = g.index.array;
      const read = (v, out) => {
        const x = p[v * 3] - DOME.x,
          z = p[v * 3 + 2] - DOME.z;
        out[0] = x * ch - z * sh;
        out[1] = p[v * 3 + 1] - Y;
        out[2] = x * sh + z * ch;
      };
      for (let t = 0; t < q.length; t += 3) {
        read(q[t], a);
        read(q[t + 1], b);
        read(q[t + 2], c);
        const low = min(a[1], b[1], c[1]),
          top = max(a[1], b[1], c[1]);
        if (top < 0.018 || low > 0.26) continue;
        const size = max(hypot(a[0] - b[0], a[2] - b[2]), hypot(b[0] - c[0], b[2] - c[2]), hypot(c[0] - a[0], c[2] - a[2])),
          n = min(90, ceil(size * scale * 1.2) + 1);
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n - i; j++) {
            const u = i / n,
              v = j / n,
              w = 1 - u - v;
            mark(a[0] * w + b[0] * u + c[0] * v, a[2] * w + b[2] * u + c[2] * v, min(TOP, a[1] * w + b[1] * u + c[1] * v));
          }
      }
    }
    const near = soften(high.slice(), 1),
      wide = soften(high, 5);
    for (let i = 0; i < N * N; i++) {
      this.data[i * 4] = (near[i] / TOP) * 255;
      this.data[i * 4 + 1] = (wide[i] / TOP) * 255;
    }
    this.texture.needsUpdate = true;
  }
  /** Begin again with the feet. */
  lift() {
    if (this.busy) for (let i = 2; i < this.data.length; i += 4) this.data[i] = 0;
    this.busy = false;
  }
  /** Somebody stands there: a point of the building, and how wide their shade is. */
  foot(x, z, r = 0.055, dark = 1) {
    const X = (x + PLAN) * scale - 0.5,
      Z = (z + PLAN) * scale - 0.5,
      R = r * scale + 0.6;
    for (let j = max(0, ceil(Z - R)); j <= min(N - 1, floor(Z + R)); j++)
      for (let i = max(0, ceil(X - R)); i <= min(N - 1, floor(X + R)); i++) {
        const d = 1 - hypot(i - X, j - Z) / R;
        if (d <= 0) continue;
        const k = (j * N + i) * 4 + 2;
        this.data[k] = min(255, this.data[k] + 330 * dark * d);
      }
    this.busy = true;
  }
  done() {
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.texture.dispose();
  }
}
