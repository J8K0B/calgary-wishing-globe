import { Box3, Frustum, Matrix4, Sphere, Vector3 } from 'three';
import { sight } from './sight.js';

// A shore, a hall or a row of lanterns is longer than a picture is wide, above all on a phone. This sorts the triangles of a mesh along its
// longest side, like the slices of a loaf, and each picture draws only the run from the first slice in it to the last: still one call, and no
// shader knows of it.
//
//   slice(geometry)          puts the index in that order. The points stay where they are
//   run(geometry, frustum)   how many indices such a picture needs, from run.from on: all of them if nothing is known about their order
//   narrow(mesh, ctx)        from now on the mesh keeps to it, before the visitor and in the shadow map. Any other camera still gets the whole of it
//   shade(mesh, ctx)         for what is small or moves: it stays out of the shadow map while its shadow cannot fall into the picture
//
// Several meshes may share a geometry, so the draw range is put back after each picture. A range that somebody else has set holds, and so does an
// order that somebody else has made since (the small globe takes the foot of the big one out of the stall).
const SIDES = [
  [1, 0, 0],
  [0, 0, 1],
  [Math.SQRT1_2, 0, Math.SQRT1_2],
  [Math.SQRT1_2, 0, -Math.SQRT1_2],
  [0, 1, 0],
];
const PAD = 0.05; //  leaves sway, ropes swing
const known = new WeakMap(),
  box = new Box3(),
  view = new Matrix4(),
  frame = new Frustum(),
  mid = new Vector3(),
  ball = new Sphere();
export const frustumOf = (c, out = frame) => out.setFromProjectionMatrix(view.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));

export function slice(g, { thick = 0.2, most = 40, least = 0.7 } = {}) {
  const p = g.attributes.position.array,
    idx = g.index.array,
    T = idx.length / 3;
  if (T < 600) return g;
  let side = null,
    long = 0,
    from = 0; // upright only what is much taller than wide: a picture on a phone is tall as well
  for (const s of SIDES) {
    let a = Infinity,
      b = -Infinity;
    for (let i = 0; i < p.length; i += 3) {
      const q = p[i] * s[0] + p[i + 1] * s[1] + p[i + 2] * s[2];
      if (q < a) a = q;
      if (q > b) b = q;
    }
    if ((b - a) * (s[1] ? 0.5 : 1) > long * 1.02) {
      side = s;
      long = b - a;
      from = a;
    }
  }
  if (long < least) return g;
  const n = Math.min(most, Math.max(4, Math.round(long / thick))),
    of = new Uint8Array(T),
    starts = new Uint32Array(n + 1),
    [x, y, z] = side,
    k = n / long / 3;
  for (let t = 0; t < T; t++) {
    const a = idx[t * 3] * 3,
      b = idx[t * 3 + 1] * 3,
      c = idx[t * 3 + 2] * 3,
      m = (p[a] + p[b] + p[c]) * x + (p[a + 1] + p[b + 1] + p[c + 1]) * y + (p[a + 2] + p[b + 2] + p[c + 2]) * z;
    starts[(of[t] = Math.max(0, Math.min(n - 1, Math.floor((m - from * 3) * k)))) + 1]++;
  }
  for (let i = 0; i < n; i++) starts[i + 1] += starts[i];
  const at = starts.slice(),
    out = new idx.constructor(idx.length),
    boxes = new Float32Array(n * 6);
  for (let i = 0; i < n * 6; i++) boxes[i] = i % 6 < 3 ? Infinity : -Infinity;
  for (let t = 0; t < T; t++) {
    // those of one slice keep their order
    const s = of[t],
      o = at[s]++ * 3,
      e = s * 6;
    for (let j = 0; j < 3; j++) {
      const v = (out[o + j] = idx[t * 3 + j]) * 3;
      for (let q = 0; q < 3; q++) {
        const w = p[v + q];
        if (w < boxes[e + q]) boxes[e + q] = w;
        if (w > boxes[e + 3 + q]) boxes[e + 3 + q] = w;
      }
    }
  }
  for (let i = 0; i <= n; i++) starts[i] *= 3;
  for (let i = 0; i < n * 6; i++) boxes[i] += i % 6 < 3 ? -PAD : PAD;
  idx.set(out);
  g.index.needsUpdate = true;
  known.set(g, { n, starts, boxes, order: g.index.version });
  return g;
}

/** Is the i-th of these boxes in the picture? An empty one is not. shown: and could its shadow fall into what is seen there? */
export function met(boxes, i, frustum, shown = null) {
  box.min.fromArray(boxes, i * 6);
  box.max.fromArray(boxes, i * 6 + 3);
  if (box.min.x > box.max.x || !frustum.intersectsBox(box)) return false;
  return !shown || shown.shades(box.getCenter(mid), box.min.distanceTo(box.max) / 2);
}
export function run(g, frustum, shown = null) {
  const s = known.get(g);
  run.from = 0;
  if (!s || s.order !== g.index.version) return g.index.count;
  let a = 0,
    b = s.n - 1;
  while (a <= b && !met(s.boxes, a, frustum, shown)) a++;
  if (a > b) return 0;
  while (b > a && !met(s.boxes, b, frustum, shown)) b--;
  run.from = s.starts[a];
  return s.starts[b + 1] - s.starts[a];
}
run.from = 0;

export function narrow(mesh, ctx) {
  let held = false;
  const cut = (c, shown) => {
    const g = mesh.geometry,
      r = g.drawRange,
      ball = g.boundingSphere;
    if (r.start || r.count !== Infinity) return;
    // -1: not even a call
    if (known.has(g)) {
      r.count = run(g, frustumOf(c), shown) || -1;
      r.start = run.from;
      held = true;
    } else if (shown && ball && !shown.shades(ball.center, ball.radius)) {
      r.count = -1;
      held = true;
    }
  };
  // a rehearsal (works/rehearsal.js) looks through another layer and wants all of it
  mesh.onBeforeRender = (_, __, c) => {
    if (c === ctx.camera && c.layers.mask & 1) cut(c, null);
  };
  mesh.onBeforeShadow = (_, __, c, light) => cut(light, c === ctx.camera ? sight(ctx) : null);
  mesh.onAfterRender = mesh.onAfterShadow = () => {
    if (held) {
      held = false;
      mesh.geometry.setDrawRange(0, Infinity);
    }
  };
  return mesh;
}

export function shade(mesh, ctx) {
  let held = false;
  mesh.onBeforeShadow = (_, __, c) => {
    const g = mesh.geometry,
      r = g.drawRange,
      own = mesh.boundingSphere ?? g.boundingSphere;
    if (c !== ctx.camera || !own || r.start || r.count !== Infinity) return;
    ball.copy(own).applyMatrix4(mesh.matrixWorld);
    if (!sight(ctx).shades(ball.center, ball.radius)) {
      r.count = -1;
      held = true;
    }
  };
  mesh.onAfterShadow = () => {
    if (held) {
      held = false;
      mesh.geometry.drawRange.count = Infinity;
    }
  };
  return mesh;
}
