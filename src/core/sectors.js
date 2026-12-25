import { Box3, Frustum, Matrix4, Sphere, Vector3 } from 'three';

// Something large and round, seen from its foot, shows a third of itself. This sorts the triangles of a mesh that stands round an upright axis like the slices
// of a cake, and draws only the run of slices that is in the picture and on this side. Other cameras (the plan from above) still get all of it.
//
//   sectors(mesh, ctx.camera, { x: DOME.x, z: DOME.z, high })     high: an eye above this height can see round to the far side
const view = new Matrix4(),
  frustum = new Frustum(),
  TAU = Math.PI * 2;

export function sectors(mesh, camera, { x = 0, z = 0, high = Infinity, n = 24, reach = 1.9 } = {}) {
  const g = mesh.geometry,
    p = g.attributes.position.array,
    old = g.index.array,
    of = new Uint8Array(old.length / 3),
    count = new Uint32Array(n + 1),
    v = new Vector3();
  const slice = (a) => Math.floor(((((a / TAU) % 1) + 1) % 1) * n) % n;
  for (let t = 0; t < of.length; t++) {
    let cx = 0,
      cz = 0;
    for (let k = 0; k < 3; k++) {
      const i = old[t * 3 + k] * 3;
      cx += p[i];
      cz += p[i + 2];
    }
    count[(of[t] = slice(Math.atan2(cx / 3 - x, cz / 3 - z))) + 1]++;
  }
  for (let i = 0; i < n; i++) count[i + 1] += count[i];
  const starts = count.slice(),
    at = count.slice(),
    total = old.length,
    index = new old.constructor(total * 2); // twice round, so that every run is in one piece
  for (let t = 0; t < of.length; t++) {
    const o = at[of[t]]++ * 3;
    index[o] = old[t * 3];
    index[o + 1] = old[t * 3 + 1];
    index[o + 2] = old[t * 3 + 2];
  }
  index.copyWithin(total, 0, total);
  g.index.array = index;
  g.index.count = total * 2;
  g.index.needsUpdate = true;
  // each slice as a row of small balls from the axis outward
  const balls = Array.from({ length: n }, (_, k) => {
    const rows = new Map(),
      from = starts[k] * 3,
      to = starts[k + 1] * 3;
    for (let i = from; i < to; i += 3) {
      v.fromArray(p, index[i] * 3);
      const row = Math.floor(Math.hypot(v.x - x, v.z - z) / 0.8);
      if (!rows.has(row)) rows.set(row, new Box3());
      const box = rows.get(row);
      for (let j = 0; j < 3; j++) box.expandByPoint(v.fromArray(p, index[i + j] * 3));
    }
    return [...rows.values()].map((box) => box.getBoundingSphere(new Sphere()));
  });
  const inside = (row) => {
    for (let i = 0; i < row.length; i++) if (frustum.intersectsSphere(row[i])) return true;
    return false;
  };
  g.setDrawRange(0, total);
  mesh.onBeforeRender = (r, s, cam) => {
    if (cam !== camera) {
      g.setDrawRange(0, total);
      return;
    }
    const e = camera.position,
      half = e.y > high ? n / 2 : Math.ceil((reach / TAU) * n); // reach: how far round its side one can see from below, in radians
    frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const mid = slice(Math.atan2(e.x - x, e.z - z));
    let a = half + 1,
      b = -half - 1;
    for (let k = -half; k <= half && k < n / 2; k++)
      if (inside(balls[(mid + k + n) % n])) {
        if (k < a) a = k;
        if (k > b) b = k;
      }
    // not even a call
    if (a > b) {
      g.setDrawRange(0, -1);
      return;
    }
    const from = (mid + a + n) % n,
      to = from + (b - a),
      first = starts[from],
      last = to < n ? starts[to + 1] : of.length + starts[to - n + 1];
    g.setDrawRange(first * 3, (last - first) * 3);
  };
  return mesh;
}
