// A tileable relief of wind-worked snow: transverse ripples in patches, sastrugi (long ridges the wind has cut)
// and a fine crust. Slopes go into rg, height into b, so the shader never has to differentiate anything.
import { DataTexture, RGBAFormat, UnsignedByteType, RepeatWrapping, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { rng, smoothstep } from '../../../core/random.js';

export const TILE = 3.2; // world units covered by one tile
export const SLOPE = 0.6; // slope stored as 1.0

/** Value noise that repeats every (px, py) lattice cells. */
function periodic(seed) {
  const r = rng(seed),
    T = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) T[i] = r();
  const h = (x, y) => T[(x * 73 + y * 1621 + ((x * y) & 63) * 17) & 4095];
  return (x, y, px, py) => {
    let i = Math.floor(x),
      j = Math.floor(y);
    let u = x - i,
      v = y - j;
    u = u * u * u * (u * (u * 6 - 15) + 10);
    v = v * v * v * (v * (v * 6 - 15) + 10);
    i = ((i % px) + px) % px;
    j = ((j % py) + py) % py;
    const k = (i + 1) % px,
      l = (j + 1) % py;
    const a = h(i, j),
      b = h(k, j),
      c = h(i, l),
      d = h(k, l);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

/** @param breathe async () => void, awaited between slices so that no frame is held up */
export async function rippleTexture(breathe, N = 512) {
  const n = periodic('sastrugi'),
    H = new Float32Array(N * N),
    { sin, cos, abs, PI } = Math,
    K = 27;
  for (let j = 0; j < N; j++) {
    const v = j / N;
    for (let i = 0; i < N; i++) {
      const u = i / N; // u runs with the wind
      const warp =
        (n(u * 3, v * 5, 3, 5) - 0.5) * 2.1 + (n(u * 7 + 3, v * 16, 7, 16) - 0.5) * 0.62 + (n(u * 11, v * 41 + 9, 11, 41) - 0.5) * 0.2;
      const f = 2 * PI * (u * K + warp),
        wave = 0.5 + 0.5 * sin(f + 0.75 * cos(f)); // steep lee, gentle windward side
      const patch = smoothstep(0.36, 0.66, n(u * 3 + 7, v * 4 + 2, 3, 4) * 0.7 + n(u * 8, v * 9, 8, 9) * 0.3);
      const a = 1 - abs(2 * n(u * 5 + 1, v * 23 + 5, 5, 23) - 1),
        b = 1 - abs(2 * n(u * 9 + 4, v * 47, 9, 47) - 1),
        cut = smoothstep(0.45, 0.72, n(u * 4 + 11, v * 5 + 8, 4, 5));
      const crust = n(u * 64, v * 64, 64, 64) * 0.5 + n(u * 150, v * 150, 150, 150) * 0.3;
      H[j * N + i] = 0.0056 * wave * wave * patch + cut * (0.0085 * a * a * a + 0.003 * b * b) + 0.0011 * crust; // world units
    }
    if ((j & 31) === 31) await breathe();
  }
  const out = new Uint8Array(N * N * 4),
    e = (2 * TILE) / N,
    q = (x) => Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255)));
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const at = (x, y) => H[((j + y + N) % N) * N + ((i + x + N) % N)],
        k = (j * N + i) * 4;
      out[k] = q((at(1, 0) - at(-1, 0)) / e / SLOPE);
      out[k + 1] = q((at(0, 1) - at(0, -1)) / e / SLOPE);
      out[k + 2] = Math.min(255, (H[j * N + i] / 0.014) * 255);
      out[k + 3] = 255;
    }
  const t = new DataTexture(out, N, N, RGBAFormat, UnsignedByteType);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  t.name = 'snow-ripples';
  return t;
}
