import { DynamicDrawUsage, Euler, InstancedMesh, Matrix4, Quaternion, Vector3 } from 'three';
import { Kit } from '../../../core/kit.js';
import { LAYER } from '../../../core/layers.js';
import { TAU, clamp, fbm3, lerp, smoothstep as ss } from '../../../core/random.js';
import { grid } from '../lib/sculpt.js';

// A jackrabbit at rest is a drift: snow on her back, snow over her ears, and only the face is free, with the eyes shut. All the drifts together are one draw call. From
// a little way off that is all there is, with a face of a few triangles; near by the hare herself lies in it, and the drift leaves the face to her.
//
// The unit is a hare, nose toward +z, feet at y = 0. These numbers fit the pose she has at `low = 1` (hare-moves.js).
const HIGH = 0.108,
  MIDDLE = -0.022,
  BROW = 0.116; // the snow ends here, and her face begins

/** How far it reaches in a direction; a = 0 is where she looks. */
const outline = (a) => {
  const c = Math.cos(a);
  return 1 / Math.hypot(c / (c > 0 ? BROW - MIDDLE : 0.2), Math.sin(a) / 0.118);
};
function high(x, z) {
  const dz = z - MIDDLE,
    a = Math.atan2(x, dz),
    r = Math.hypot(x, dz) / outline(a),
    front = ss(0.55, 0.96, Math.cos(a)),
    soft = Math.exp(-((r * 1.72) ** 2.3)), //                   it runs out into the field,
    steep = r < 1 ? (1 - r ** 5) ** 0.6 * (1 - 0.27 * ss(0.4, 0.98, r)) : 0, // but before her face the wind has cut it off
    sill = 0.017 * Math.exp(-(((r - 1.02) / 0.2) ** 2)) * front,
    // what the wind has laid behind it, a little to one side
    tail = 0.03 * Math.exp(-(((x - 0.035) / 0.062) ** 2) - ((z + 0.185) / 0.085) ** 2),
    w = fbm3(x * 11 + 3, 1.7, z * 9, 3) - 0.5;
  return HIGH * lerp(soft, steep, front) + sill + tail + 0.024 * w * Math.exp(-0.9 * r * r) * (1 - 0.8 * front);
}
function mound(k, round, out) {
  const raw = grid(
    (u, t) => {
      const a = u * TAU,
        // rings close together where it is steep
        q = t < 0.75 ? 1.06 * (1 - (1 - t / 0.75) ** 1.55) : 1.06 + 0.42 * ((t - 0.75) / 0.25) ** 1.3,
        r = outline(a) * q,
        x = Math.sin(a) * r,
        z = MIDDLE + Math.cos(a) * r;
      return [x, high(x, z) - 0.02 * ss(1.1, 1.48, q), z];
    },
    round,
    out,
    { wrap: true, inside: (u, t, c) => [c[0], c[1] - 1, c[2]], uv: (u, t) => [u, t] },
  );
  k.emit(raw, { kind: 'snow', color: 'snow', snow: 0, shade: (x, y) => 0.84 + 0.16 * ss(0, 0.08, y) });
}
/** Where the black ends of her ears come out of the snow. */
const TIPS = [
  [0.012, -0.018],
  [-0.0135, -0.024],
];
/** What one sees of her from a few steps off: a white face, two lines for the eyes, a nose, and two small black things that might be twigs. */
function face(k) {
  const fur = { kind: 'fur', rough: 0.3, snow: 0 };
  k.ball(0.0185, { ...fur, color: 0xe6dfd2, at: [0, 0.0495, 0.0945], scale: [0.92, 0.98, 1.1], sub: 2 });
  k.ball(0.0128, { ...fur, color: 0xdccfb8, at: [0, 0.0425, 0.1235], rot: [0.12, 0, 0], scale: [0.86, 0.9, 1.6], sub: 2 });
  k.ball(0.0034, { ...fur, color: 0xb8897f, at: [0, 0.0435, 0.1435], sub: 1 });
  for (const s of [1, -1])
    k.ball(0.0042, { ...fur, color: 0x3b2c26, at: [s * 0.0158, 0.05, 0.1075], rot: [0.12, s * 0.35, 0], scale: [0.35, 0.3, 1.3], sub: 1 });
  for (const [x, z] of TIPS) k.ball(0.008, { ...fur, color: 0x191516, at: [x, high(x, z) + 0.001, z], scale: [0.62, 0.42, 1.5], sub: 1 });
}
const build = (round, out, near) => {
  const k = new Kit({ detail: 1, name: 'hare-drift' });
  mound(k, round, out);
  if (!near) face(k);
  return k.build();
};

const m = new Matrix4(),
  q = new Quaternion(),
  p = new Vector3(),
  s = new Vector3(),
  e = new Euler();

export class Drifts {
  constructor(ctx, count) {
    this.sets = [build(26, 11, false), build(56, 22, true)].map((g, i) => {
      const x = new InstancedMesh(g, ctx.mat.kit, count);
      x.name = `hares:drifts${i ? ':near' : ''}`;
      x.customDepthMaterial = ctx.mat.kit.depthMaterial;
      x.castShadow = x.receiveShadow = true;
      x.layers.enable(LAYER.SHADOW);
      x.frustumCulled = false;
      x.instanceMatrix.setUsage(DynamicDrawUsage);
      x.count = 0;
      x.visible = false;
      ctx.scene.add(x);
      return x;
    });
    this.live = [0, 0];
    this.was = '';
  }
  /** near: she lies in it herself. amount 0 (no snow) .. 1. slope: how the ground tilts along and across */
  set(near, x, y, z, h, size, amount, tilt = 0, roll = 0) {
    const a = clamp(amount);
    if (a < 0.01) return;
    const k = ss(0, 1, a),
      i = near ? 1 : 0;
    q.setFromEuler(e.set(tilt, h, roll, 'YXZ'));
    s.set(size * (0.9 + 0.1 * k), size * (0.06 + 0.94 * k), size * (0.92 + 0.08 * k));
    this.sets[i].setMatrixAt(this.live[i]++, m.compose(p.set(x, y - 0.006 - 0.012 * (1 - k), z), q, s));
  }
  flush() {
    this.sets.forEach((x, i) => {
      x.visible = this.live[i] > 0;
      x.count = this.live[i];
      if (this.live[i]) x.instanceMatrix.needsUpdate = true;
      this.live[i] = 0;
    });
  }
  dispose() {
    for (const x of this.sets) {
      x.removeFromParent();
      x.geometry.dispose();
      x.dispose();
    }
  }
}
