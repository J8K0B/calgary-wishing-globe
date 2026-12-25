// The level crossing on the way to City Hall: two striped arms, two red lights that take turns, and a bell. It closes when the train comes near.
import { makeRig } from '../../../core/rig.js';
import { damp } from '../../../core/random.js';
import { GROUND } from '../../../core/layout.js';
import { CROSSING, at } from './line.js';

const { PI, atan2, abs } = Math,
  /** The posts: across, along. The arms reach along the track, over the path. Local x is to the left of the way. */
  POST = [
    [0.265, -0.225, 1],
    [-0.265, 0.225, -1],
  ],
  ARM = { y: 0.165, l: 0.42 },
  UP = 1.42;

/** What stands there all the time, for the static mesh of the track. */
export function posts(k) {
  const { d } = k,
    pole = { kind: 'metal', color: 'silver', snow: 0.3 };
  for (const [x, z, s] of POST)
    k.at([x, 0.03, z], [0, s > 0 ? PI / 2 : -PI / 2, 0], () => {
      // local +z looks away from the track, toward whoever wants to cross
      k.cyl(0.009, 0.0075, 0.36, { base: true, seg: d === 2 ? 12 : 7, ...pole });
      k.cyl(0.019, 0.017, 0.03, { base: true, seg: d === 2 ? 14 : 8, kind: 'concrete', color: 'concreteDark', aux: 1 });
      k.box(0.034, 0.05, 0.03, { at: [0, ARM.y - 0.03, 0], bevel: d === 2 ? 0.004 : 0, kind: 'paint', color: 'slate', snow: 0.6 });
      // the white cross
      for (const r of [0.78, -0.78]) {
        k.box(0.15, 0.024, 0.005, {
          at: [0, 0.325, 0.012 + (r > 0 ? 0.004 : 0)],
          rot: [0, 0, r],
          bevel: d === 2 ? 0.0015 : 0,
          kind: 'paint',
          color: 'signal',
          snow: 0.5,
        });
        k.box(0.142, 0.016, 0.0056, {
          at: [0, 0.325, 0.0125 + (r > 0 ? 0.004 : 0)],
          rot: [0, 0, r],
          bevel: 0,
          kind: 'paint',
          color: 'canvas',
          snow: 0,
        });
      }
      // two lamps under hoods, dark for now
      k.box(0.105, 0.012, 0.008, { at: [0, 0.248, 0.008], bevel: 0, kind: 'metal', color: 'iron', snow: 0.4 });
      for (const q of [-1, 1]) {
        k.cyl(0.021, 0.021, 0.006, {
          at: [q * 0.036, 0.248, 0.014],
          rot: [PI / 2, 0, 0],
          seg: d === 2 ? 18 : 10,
          kind: 'paint',
          color: 'ink',
          snow: 0,
        });
        k.cyl(0.0125, 0.0125, 0.004, {
          at: [q * 0.036, 0.248, 0.0185],
          rot: [PI / 2, 0, 0],
          seg: d === 2 ? 14 : 8,
          kind: 'paint',
          color: 'wine',
          rough: 0.2,
          snow: 0,
        });
        if (d === 2)
          k.cyl(0.0145, 0.0165, 0.02, {
            at: [q * 0.036, 0.248, 0.026],
            rot: [PI / 2, 0, 0],
            seg: 12,
            open: true,
            two: true,
            kind: 'paint',
            color: 'ink',
            snow: 0.3,
          });
      }
      if (d === 2) k.ball(0.012, { at: [0, 0.392, 0], scale: [1, 0.7, 1], sub: 2, kind: 'metal', color: 'brass', snow: 0.6 });
    });
}

export function makeCrossing(ctx) {
  const p = at(CROSSING, {}),
    rig = makeRig(ctx, {
      name: 'crossing',
      lod: [2.4],
      bones: {
        post: [null, [0, 0, 0]],
        arm0: [null, [POST[0][0], 0.03 + ARM.y, POST[0][1]]],
        arm1: [null, [POST[1][0], 0.03 + ARM.y, POST[1][1]]],
        lit0: [null, [0, 0.278, 0]],
        lit1: [null, [0, 0.278, 0]],
      },
      build(k, B) {
        POST.forEach(([x, z, s], i) => {
          const bone = B[`arm${i}`],
            y = 0.03 + ARM.y;
          for (let j = 0; j < 7; j++) {
            const l = ARM.l / 7;
            k.box(0.007, 0.019 - j * 0.001, l, {
              at: [x + s * 0.024, y, z + s * (0.02 + (j + 0.5) * l)],
              bevel: 0,
              kind: 'paint',
              color: j % 2 ? 'canvas' : 'signal',
              snow: 0.4,
              bone,
            });
          }
          k.box(0.012, 0.03, 0.07, { at: [x + s * 0.02, y, z - s * 0.035], bevel: 0.003, kind: 'paint', color: 'iron', snow: 0.4, bone });
          k.ball(0.007, {
            at: [x + s * 0.024, y + 0.013, z + s * (ARM.l + 0.005)],
            sub: 1,
            kind: 'neon',
            color: 'neonRed',
            aux: 0.2,
            bone,
          });
          for (const q of [-1, 1])
            k.ball(0.0145, {
              at: [x + s * 0.0215, 0.278, z + q * 0.036],
              scale: [0.5, 1, 1],
              sub: 2,
              kind: 'neon',
              color: 'neonRed',
              aux: 0,
              bone: B[`lit${q > 0 ? 1 : 0}`],
            });
        });
      },
    }).spawn({ shadow: false }),
    { root, bones } = rig;
  root.position.set(p.x, GROUND, p.z);
  root.rotation.y = atan2(p.tx, p.tz);
  root.visible = false;
  ctx.scene.add(root);
  let a = UP,
    shut = false,
    t = 0,
    ring = 0;
  const pose = () => {
    bones.arm0.rotation.x = -a;
    bones.arm1.rotation.x = a;
    const on = shut ? (t % 1.3 < 0.65 ? 0 : 1) : -1;
    bones.lit0.scale.setScalar(on === 0 ? 1 : 1e-4);
    bones.lit1.scale.setScalar(on === 1 ? 1 : 1e-4);
  };
  pose();
  return {
    /** Is the way closed? */
    get shut() {
      return shut;
    },
    close(on) {
      if (on === shut) return;
      shut = on;
      t = 0;
      ring = on ? 5 : 0;
    },
    at: [p.x, GROUND + 0.25, p.z],
    update(dt) {
      const to = shut ? 0.02 : UP;
      t += dt;
      if (abs(a - to) > 1e-3) a = damp(a, to, shut ? 2.2 : 1.6, dt);
      if (ring > 0 && t > (5 - ring) * 0.65) {
        ring--;
        ctx.audio.play('train.bell', { at: this.at, gain: 0.22, rate: 1.35 });
      }
      const { camera } = ctx,
        near = camera.position.distanceTo(root.position) < 13;
      root.visible = near;
      if (!near) return;
      pose();
      rig.update(camera);
    },
    dispose() {
      rig.dispose();
    },
  };
}
