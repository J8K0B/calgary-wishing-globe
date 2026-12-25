// What only the people of these sets do, and how to put a hand exactly where it belongs. For h.folk (cast.js) and for person(), as functions.
//
//   reach(b, 'L', x, y, z, { out, down, back })     the left hand goes to that point of the figure (its feet at 0, 0, 0, its face toward +z), the elbow points there.
//                                                   Call it last: hips and chest have to stand as they will. o.chest: the point turns with the chest,
//                                                   as a guitar does that hangs from the shoulders
//   held(b.tool, [x, y, z], out)                    where a point of the thing on a joint is, once the joint has been turned
const { sin, cos, PI, max, min, abs, hypot, acos, asin, atan2, sqrt } = Math,
  TAU = PI * 2;

export const arm = (b, side, out, fwd, bend = 0.15, turn = 0) => {
  const s = side === 'L' ? 1 : -1,
    a = b[`arm${side}`];
  a.rz = s * out;
  a.rx = -fwd;
  a.ry = s * turn;
  b[`fore${side}`].rx = -bend;
};
export const leg = (b, side, fwd, bend = 0, out = 0) => {
  b[`leg${side}`].rx = -fwd;
  b[`leg${side}`].rz = (side === 'L' ? 1 : -1) * out;
  b[`shin${side}`].rx = bend;
};
export const breathe = (b, t, seed = 0) => {
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 9);
  b.head.ry = 0.25 * sin(t * 0.31 + seed * 20) * sin(t * 0.17 + seed * 7);
};
/** Knees bent, so that the hips come down by `low` and the feet stay where they are. wide: how far apart. */
export const crouch = (b, low, wide = 0) => {
  // thigh 0.085, shin 0.101
  const h = max(0.03, 0.186 - low) / max(0.2, cos(wide)),
    c = min(1, (h * h + 0.085 * 0.085 - 0.101 * 0.101) / (2 * h * 0.085)),
    a = acos(c),
    s = asin(min(1, (0.085 * sin(a)) / 0.101));
  b.hips.y -= low;
  leg(b, 'L', a, a + s, wide);
  leg(b, 'R', a, a + s, wide);
};

const U = hypot(0.012, 0.061),
  F = hypot(0.008, 0.07),
  M = new Float64Array(9);
const turned = (j) => {
  const cx = cos(j.rx), sx = sin(j.rx), cy = cos(j.ry), sy = sin(j.ry), cz = cos(j.rz), sz = sin(j.rz); // prettier-ignore
  M[0] = cy * cz + sy * sx * sz;
  M[1] = sy * sx * cz - cy * sz;
  M[2] = sy * cx;
  M[3] = cx * sz;
  M[4] = cx * cz;
  M[5] = -sx;
  M[6] = cy * sx * sz - sy * cz;
  M[7] = sy * sz + cy * sx * cz;
  M[8] = cy * cx;
  return M;
};
/** Out of the frame a joint has made: p = pivot + M^T (p - pivot - its shift) */
const q = [0, 0, 0];
const undo = (j, py) => {
  const m = turned(j),
    x = q[0] - j.x,
    y = q[1] - py - j.y,
    z = q[2] - j.z;
  q[0] = m[0] * x + m[3] * y + m[6] * z;
  q[1] = m[1] * x + m[4] * y + m[7] * z + py;
  q[2] = m[2] * x + m[5] * y + m[8] * z;
};
export function held(j, [x, y, z], out) {
  const m = turned(j);
  out[0] = m[0] * x + m[1] * y + m[2] * z + j.x;
  out[1] = m[3] * x + m[4] * y + m[5] * z + j.y;
  out[2] = m[6] * x + m[7] * y + m[8] * z + j.z;
  return out;
}
const E = [0, 0, 0],
  G = [0, 0, 0];
/** What of v is at right angles to n, one long. */
function across(out, vx, vy, vz, nx, ny, nz) {
  const d = vx * nx + vy * ny + vz * nz,
    X = vx - d * nx,
    Y = vy - d * ny,
    Z = vz - d * nz,
    n = hypot(X, Y, Z);
  if (n < 1e-5) return across(out, vz + 0.3, vx, -vy, nx, ny, nz);
  out[0] = X / n;
  out[1] = Y / n;
  out[2] = Z / n;
  return out;
}
export function reach(b, side, x, y, z, { out = 0.7, down = 1, back = 0.6, chest = false } = {}) {
  const s = side === 'L' ? 1 : -1,
    a = b[`arm${side}`],
    f = b[`fore${side}`];
  q[0] = x;
  q[1] = y;
  q[2] = z;
  if (!chest) {
    undo(b.hips, 0.19);
    undo(b.chest, 0.225);
  }
  let tx = q[0] - s * 0.048,
    ty = q[1] - 0.311,
    tz = q[2];
  const far = hypot(tx, ty, tz) || 1e-5,
    D = max(0.035, min(U + F - 0.0012, far));
  tx /= far;
  ty /= far;
  tz /= far;
  // how far the elbow is bent
  const cb = max(-1, min(1, ((D * D - U * U - F * F) / 2 - 0.000096) / 0.00427)),
    bend = acos(cb),
    ux = s * 0.012,
    uy = -0.061;
  let ax = s * 0.02,
    ay = uy - 0.07 * cb,
    az = 0.07 * sin(bend);
  const l = hypot(ax, ay, az);
  ax /= l;
  ay /= l;
  az /= l;
  // the way the elbow points, in the arm as it hangs and as it shall be
  const e = across(E, ux, uy, -0.0004, ax, ay, az),
    g = across(G, s * out, -down, -back, tx, ty, tz),
    ex = ay * e[2] - az * e[1],
    ey = az * e[0] - ax * e[2],
    ez = ax * e[1] - ay * e[0],
    gx = ty * g[2] - tz * g[1],
    gy = tz * g[0] - tx * g[2],
    gz = tx * g[1] - ty * g[0];
  a.rx = asin(max(-1, min(1, -(ty * az + g[1] * e[2] + gy * ez))));
  a.ry = atan2(tx * az + g[0] * e[2] + gx * ez, tz * az + g[2] * e[2] + gz * ez);
  a.rz = atan2(ty * ax + g[1] * e[0] + gy * ex, ty * ay + g[1] * e[1] + gy * ey);
  f.rx = -bend;
  f.ry = f.rz = 0;
}
export const swing = (t, every, long, shift = 0) => {
  // 0 most of the time, and once in every `every` seconds up to 1 and back
  const p = (((t + shift) % every) + every) % every;
  return p < long ? sin((p / long) * PI) ** 2 : 0;
};
export { TAU, abs, sqrt };
/** Turn a joint so that the line from p along d (as the thing is drawn, d one long) comes to lie from P along D. */
export function align(j, p, d, P, D) {
  // the shortest way from d to D
  const cx = d[1] * D[2] - d[2] * D[1],
    cy = d[2] * D[0] - d[0] * D[2],
    cz = d[0] * D[1] - d[1] * D[0],
    c = d[0] * D[0] + d[1] * D[1] + d[2] * D[2],
    k = 1 / max(0.02, 1 + c),
    m02 = cy + k * cx * cz,
    m12 = -cx + k * cy * cz,
    m22 = c + k * cz * cz,
    m10 = cz + k * cx * cy,
    m11 = c + k * cy * cy;
  j.rx = asin(max(-1, min(1, -m12)));
  j.ry = atan2(m02, m22);
  j.rz = atan2(m10, m11);
  j.x = j.y = j.z = 0;
  held(j, p, q);
  j.x = P[0] - q[0];
  j.y = P[1] - q[1];
  j.z = P[2] - q[2];
}
