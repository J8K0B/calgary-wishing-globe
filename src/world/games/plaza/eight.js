// Is that an eight? One line, or two set down one after the other, given as [x, z, x, z, ...]. It may stand or lie, begin anywhere, and be as crooked as things are
// that a finger draws from an armchair: two loops that touch and turn in opposite ways, neither much smaller than the other, and the end not far from the beginning.
const N = 72,
  { hypot, abs, min, max } = Math;

/** The same line as n points at even distances. */
export function even(line, n = N) {
  const m = line.length / 2,
    run = [0];
  for (let i = 1; i < m; i++) run.push(run[i - 1] + hypot(line[i * 2] - line[i * 2 - 2], line[i * 2 + 1] - line[i * 2 - 1]));
  const all = run[m - 1],
    out = [];
  if (!(all > 0)) return null;
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / (n - 1)) * all;
    while (j < m - 2 && run[j + 1] < s) j++;
    const t = min(1, max(0, (s - run[j]) / (run[j + 1] - run[j] || 1)));
    out.push([line[j * 2] + (line[j * 2 + 2] - line[j * 2]) * t, line[j * 2 + 1] + (line[j * 2 + 3] - line[j * 2 + 1]) * t]);
  }
  out.long = all;
  return out;
}
const area = (p) => p.reduce((a, [x, z], i) => a + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0) / 2;
function crosses([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const q = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (abs(q) < 1e-12) return false;
  const s = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / q,
    t = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / q;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1;
}
const fair = (a, b) => min(abs(a), abs(b)) > 0.2 * max(abs(a), abs(b));

/** least: how long the line has to be at the very least. */
export function isEight(line, least = 0.5) {
  const p = line.length >= 16 && even(line);
  if (!p || p.long < least) return false;
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (const [x, z] of p) {
    x0 = min(x0, x);
    x1 = max(x1, x);
    z0 = min(z0, z);
    z1 = max(z1, z);
  }
  const size = hypot(x1 - x0, z1 - z0);
  if (size < 0.12 || p.long > size * 6.5) return false; // a scribble
  if (hypot(p[0][0] - p[N - 1][0], p[0][1] - p[N - 1][1]) > 0.42 * size) return false;
  // where the line meets itself, it falls into two loops
  const tiny = 0.02 * size * size;
  for (let i = 0; i < N - 1; i++)
    for (let j = i + 7; j < N - 1; j++) {
      if (!crosses(p[i], p[i + 1], p[j], p[j + 1])) continue;
      const a = area(p.slice(i + 1, j + 1)),
        b = area([...p.slice(j + 1), ...p.slice(0, i + 1)]);
      if (abs(a) > tiny && abs(b) > tiny && a * b < 0 && fair(a, b)) return true;
    }
  return false;
}
/** Two circles, one on top of the other. */
export function isTwo(a, b) {
  const p = a.length >= 12 && even(a, 32),
    q = b.length >= 12 && even(b, 32);
  if (!p || !q) return false;
  const ring = (r) => {
    const x = r.reduce((s, c) => s + c[0], 0) / 32,
      z = r.reduce((s, c) => s + c[1], 0) / 32,
      R = r.reduce((s, c) => s + hypot(c[0] - x, c[1] - z), 0) / 32;
    return { x, z, R, shut: hypot(r[0][0] - r[31][0], r[0][1] - r[31][1]) < 0.9 * R, even: r.long < 9 * R && r.long > 4.4 * R };
  };
  const A = ring(p),
    B = ring(q),
    d = hypot(A.x - B.x, A.z - B.z);
  return A.shut && B.shut && A.even && B.even && min(A.R, B.R) > 0.035 && fair(A.R, B.R) && d > 0.55 * (A.R + B.R) && d < 1.6 * (A.R + B.R);
}
/** An eight to skate: n points round (x, z), r the size of a loop. It stands upright for whoever looks from the walk. */
export const eight = (x, z, r, n = 96) => {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2; // two rounds, one each way, from the middle
    if (a <= 1) out.push(x + Math.sin(a * 2 * Math.PI) * r, z - r + Math.cos(a * 2 * Math.PI) * r);
    else out.push(x + Math.sin((a - 1) * 2 * Math.PI) * r, z + r - Math.cos((a - 1) * 2 * Math.PI) * r);
  }
  return out;
};
