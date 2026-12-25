import { GROUND } from '../layout.js';

// The heavy part of the distance field (see field.js): voxels, distances, closed rooms. No scene, no DOM, so it runs in a worker;
// where there is none it runs in slices on the main thread, through `late` and `pause`.
export const H = 0.08,
  N = 240,
  LOW = GROUND - 0.6,
  HIGH = 2.6; // cell size, cells along x and z, height covered
export const X0 = (-N * H) / 2,
  CAP = 2,
  STEP = CAP / 255;
const FULL = 65535,
  PASS = 0.11; // a gap narrower than twice this is closed to the camera

/** e: a 4x4 matrix as 16 numbers, by columns. */
const mul = (a, b, o, out) => {
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[o + c * 4 + k];
      out[c * 4 + r] = s;
    }
  return out;
};

/** soups: [{ pos, idx, count, matrices, one, top }], solids: plain colliders, gaps: boxes in which no triangle counts, land: heights on a grid of N + 1. Returns { cells, ny, shut } or null if called off. */
export async function fill({ soups, solids, gaps = [], land }, late = () => false, pause = async () => false) {
  const M = N + 1;
  let top = LOW + H;
  for (const s of soups) top = Math.max(top, s.top);
  for (const c of solids) top = Math.max(top, c.at[1] + (c.type === 'ball' ? c.r : c.type === 'cyl' ? (c.h1 ?? 1) : c.size[1]));
  const ny = Math.min(Math.ceil((HIGH - LOW) / H), Math.ceil((top - LOW) / H) + 3),
    layer = N * N,
    d2 = new Uint16Array(layer * ny).fill(FULL);
  const put = (x, y, z) => {
    const i = ((x - X0) / H) | 0,
      j = ((z - X0) / H) | 0,
      k = ((y - LOW) / H) | 0;
    if (x > X0 && z > X0 && y > LOW && i < N && j < N && k < ny) d2[k * layer + j * N + i] = 0;
  };
  const holes = gaps.map(({ at, size: [w, h, d], h: turn = 0 }) => ({ at, h, w: w / 2, d: d / 2, c: Math.cos(turn), s: Math.sin(turn) }));
  const spare = (x, y, z) => {
    for (const g of holes) {
      const dy = y - g.at[1];
      if (dy < 0 || dy > g.h) continue;
      const dx = x - g.at[0],
        dz = z - g.at[2];
      if (Math.abs(dx * g.c - dz * g.s) <= g.w && Math.abs(dx * g.s + dz * g.c) <= g.d) return true;
    }
    return false;
  };
  const a = new Float32Array(9),
    whole = new Float64Array(16);
  for (const { pos, idx, count, matrices, one } of soups) {
    for (let n = 0; n < count; n++) {
      const e = matrices ? mul(one, matrices, n * 16, whole) : one;
      for (let t = 0; t < idx.length; t += 3) {
        for (let c = 0; c < 3; c++) {
          const v = idx[t + c] * 3,
            x = pos[v],
            y = pos[v + 1],
            z = pos[v + 2];
          if (e) {
            a[c * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
            a[c * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
            a[c * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
          } else {
            a[c * 3] = x;
            a[c * 3 + 1] = y;
            a[c * 3 + 2] = z;
          }
        }
        const ux = a[3] - a[0],
          uy = a[4] - a[1],
          uz = a[5] - a[2],
          wx = a[6] - a[0],
          wy = a[7] - a[1],
          wz = a[8] - a[2];
        const long = Math.max(ux * ux + uy * uy + uz * uz, wx * wx + wy * wy + wz * wz, (ux - wx) ** 2 + (uy - wy) ** 2 + (uz - wz) ** 2);
        const s = Math.max(1, Math.ceil(Math.sqrt(long) / (H * 0.8)));
        for (let i = 0; i <= s; i++)
          for (let j = 0; j <= s - i; j++) {
            const u = i / s,
              w = j / s;
            const x = a[0] + ux * u + wx * w,
              y = a[1] + uy * u + wy * w,
              z = a[2] + uz * u + wz * w;
            if (!spare(x, y, z)) put(x, y, z);
          }
        if ((t & 1023) === 0 && late() && (await pause())) return null;
      }
    }
  }
  for (const c of solids) stamp(c, put);
  if (late() && (await pause())) return null;

  // squared distances in cells, one axis after the other (Felzenszwalb and Huttenlocher). Empty lines cost next to nothing.
  const f = new Float64Array(N),
    at = new Int32Array(N),
    z = new Float64Array(N + 1);
  const line = (o, stride, n) => {
    let k = -1;
    for (let q = 0; q < n; q++) {
      const fq = d2[o + q * stride];
      if (fq === FULL) continue;
      let s = -Infinity;
      while (k >= 0) {
        s = (fq + q * q - f[k] - at[k] * at[k]) / (2 * (q - at[k]));
        if (s <= z[k]) k--;
        else break;
      }
      if (k < 0) s = -Infinity;
      k++;
      f[k] = fq;
      at[k] = q;
      z[k] = s;
    }
    if (k < 0) return;
    for (let q = 0, j = 0; q < n; q++) {
      while (j < k && z[j + 1] < q) j++;
      const d = (q - at[j]) ** 2 + f[j];
      d2[o + q * stride] = d < FULL ? d : FULL - 1;
    }
  };
  for (let k = 0; k < ny; k++) {
    for (let j = 0; j < N; j++) line(k * layer + j * N, 1, N);
    if (late() && (await pause())) return null;
  }
  for (let k = 0; k < ny; k++) {
    for (let i = 0; i < N; i++) line(k * layer + i, N, N);
    if (late() && (await pause())) return null;
  }
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) line(j * N + i, layer, ny);
    if (late() && (await pause())) return null;
  }

  const cells = new Uint8Array(layer * ny),
    root = new Uint8Array(1024); // sqrt by table: distances beyond CAP all read the same
  for (let i = 0; i < 1024; i++) root[i] = Math.min(255, Math.round((Math.sqrt(i) * H) / STEP));
  for (let i = 0; i < cells.length; i++) {
    const d = d2[i];
    cells[i] = d < 1024 ? root[d] : 255;
    if ((i & 65535) === 0 && late() && (await pause())) return null;
  }

  // Rooms without a door are as good as solid: whatever cannot be reached from the open sky counts as filled.
  const open = new Uint8Array(cells.length),
    pass = PASS / STEP,
    todo = [];
  const floor = new Int16Array(layer);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) floor[j * N + i] = Math.max(0, Math.floor((land[j * M + i] - LOW) / H));
  for (let c = 0; c < layer; c++)
    for (let k = ny - 1; k >= floor[c]; k--) {
      const i = k * layer + c;
      if (cells[i] < pass) break;
      open[i] = 1;
    }
  if (late() && (await pause())) return null;
  const visit = (i, c, k) => {
    if (k >= floor[c] && k < ny && !open[i] && cells[i] >= pass) {
      open[i] = 1;
      todo.push(i);
    }
  };
  const around = (i) => {
    const c = i % layer,
      k = (i - c) / layer,
      x = c % N;
    if (x > 0) visit(i - 1, c - 1, k);
    if (x < N - 1) visit(i + 1, c + 1, k);
    if (c >= N) visit(i - N, c - N, k);
    if (c < layer - N) visit(i + N, c + N, k);
    if (k > 0) visit(i - layer, c, k - 1);
    if (k < ny - 1) visit(i + layer, c, k + 1);
  };
  for (let i = 0; i < open.length; i++) {
    if (open[i]) around(i);
    if ((i & 32767) === 0 && late() && (await pause())) return null;
  }
  while (todo.length) {
    around(todo.pop());
    if ((todo.length & 4095) === 0 && late() && (await pause())) return null;
  }
  let shut = 0;
  for (let c = 0; c < layer; c++)
    for (let k = floor[c]; k < ny; k++) {
      const i = k * layer + c;
      if (!open[i] && cells[i] >= pass) {
        cells[i] = 0;
        shut++;
      }
    }
  return { cells, ny, shut };
}

function stamp(c, put) {
  const [x, y, z] = c.at,
    s = H * 0.9;
  const w = c.type === 'box' ? Math.hypot(c.size[0], c.size[2]) / 2 : c.r,
    y0 = c.type === 'ball' ? -c.r : c.type === 'cyl' ? (c.h0 ?? 0) : 0,
    y1 = c.type === 'ball' ? c.r : c.type === 'cyl' ? (c.h1 ?? 1) : c.size[1];
  const cs = Math.cos(c.h || 0),
    sn = Math.sin(c.h || 0);
  for (let dy = y0; dy <= y1; dy += s)
    for (let dz = -w; dz <= w; dz += s)
      for (let dx = -w; dx <= w; dx += s) {
        if (
          c.type === 'ball'
            ? dx * dx + dy * dy + dz * dz <= c.r * c.r
            : c.type === 'cyl'
              ? dx * dx + dz * dz <= c.r * c.r
              : Math.abs(dx * cs - dz * sn) <= c.size[0] / 2 && Math.abs(dx * sn + dz * cs) <= c.size[2] / 2
        )
          put(x + dx, y + dy, z + dz);
      }
}
