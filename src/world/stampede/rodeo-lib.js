import { Euler, Quaternion, Vector3 } from 'three';

// Small arithmetic that the race and the infield share: a matrix for a thing on the ground, twelve numbers for a horse, a rope from here to there.
const { sin, cos } = Math,
  _q = new Quaternion(),
  _e = new Euler(0, 0, 0, 'YXZ'),
  _p = new Vector3(),
  _s = new Vector3(1, 1, 1),
  Z = new Vector3(0, 0, 1),
  ONE = new Vector3(1, 1, 1);

/** m stands at x, y, z: turned by h, tilted by rx, leaning by rz. */
export const stand = (m, x, y, z, h = 0, rx = 0, rz = 0) => m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, h, rz, 'YXZ')), ONE);

/** The same as the twelve numbers, row by row, that Joints.solve() wants (creatures/lib/crowd.js). */
export function twelve(o, x, y, z, h, rx = 0, rz = 0) {
  const cx = cos(rx),
    sx = sin(rx),
    cy = cos(h),
    sy = sin(h),
    cz = cos(rz),
    sz = sin(rz);
  o[0] = cy * cz + sy * sx * sz;
  o[1] = sy * sx * cz - cy * sz;
  o[2] = sy * cx;
  o[3] = x;
  o[4] = cx * sz;
  o[5] = cx * cz;
  o[6] = -sx;
  o[7] = y;
  o[8] = cy * sx * sz - sy * cz;
  o[9] = sy * sz + cy * sx * cz;
  o[10] = cy * cx;
  o[11] = z;
  return o;
}

/** A stick of length one along +z, stretched from a to b: one piece of a rope, so many times as thick as it was built. */
export function line(m, a, b, thick = 1) {
  _p.subVectors(b, a);
  const l = _p.length() || 1e-4;
  _q.setFromUnitVectors(Z, _p.divideScalar(l));
  return m.compose(a, _q, _s.set(thick, thick, l));
}

/** Three numbers into an array that is there already. */
export const put = (o, x, y, z) => {
  o[0] = x;
  o[1] = y;
  o[2] = z;
  return o;
};
