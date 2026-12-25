import { Group } from 'three';
import { Clay } from '../../core/clay.js';
import { mixColor } from '../../core/kit.js';
import { clamp, lerp } from '../../core/random.js';

// Red mitts on a string, the way one never loses them: over the mailbox, one on each side. Three days in a row have hung them there. They turn a little in the
// wind, and whoever touches them gets a round of applause.
//
//   api.show(on, fresh)     fresh: somebody has hung them there just now
const { PI, abs, cos, sin, max } = Math;
const TILT = [-0.035, -0.5, 0.062], //  how the mailbox stands (world/plaza/mailbox.piece.js), and the box on it
  ON = { at: [0, 0.284, 0.016], rot: [0.035, 0.05, -0.03] },
  R = 0.052,
  S = 0.054,
  Z = 0.0765, //                        between the flag and the edge of the door
  LONG = 0.021; //                      so far below the box the string ends
const RED = mixColor('signal', 'crimson', 0.55),
  YARN = { kind: 'cloth', color: RED, snow: 0.1 },
  WHITE = { kind: 'cloth', color: 'wool', snow: 0.1 };

/** The string, over last night's snow and pressed into it a little. a 0..PI from the left side to the right */
const over = (a) => {
  const u = a / PI,
    h = max(0, 1 - abs(u * 2 - 1) ** 2.6) ** 0.6,
    r = R + 0.0032 + 0.0115 * h;
  return [-cos(a) * r, S + sin(a) * r, Z + 0.002 * sin(a * 3)];
};
function string(k) {
  const n = k.d ? 18 : 7,
    pts = [[-R - 0.0052, -0.004, Z]];
  for (let i = 0; i <= n; i++) pts.push(over((i / n) * PI));
  pts.push([R + 0.0052, -0.004, Z]);
  k.tube(pts, 0.0021, { ...YARN, seg: k.d ? 6 : 4, steps: k.d ? 54 : 14 });
}
/** One mitt, hanging from the corner of its cuff. The origin is where its string leaves the box. s: 1 a right hand, -1 a left one; its back is toward +z. */
function mitt(k, s) {
  const near = k.d === 2;
  k.tube([[0, 0.002, 0], [s * 0.0012, -LONG * 0.5, 0.0008], [0, -LONG, 0]], 0.0021, { ...YARN, seg: near ? 6 : 4, steps: 5 }); // prettier-ignore
  k.at([0, -LONG, 0], [0, 0, s * 0.2], () => {
    const X = -s * 0.0132; // it hangs from the side where the thumb is not
    // the cuff, knitted in ribs
    const rib = near ? 20 : 10;
    k.sheet(
      (u, v) => {
        const a = u * 2 * PI,
          r = (0.0168 + 0.0012 * sin(v * PI) - 0.0016 * v) * (1 + (near ? 0.045 * cos(a * rib) : 0));
        return [X + sin(a) * r, -0.0005 - v * 0.0215, cos(a) * r * 0.66];
      },
      near ? rib * 6 : 12,
      near ? 8 : 2,
      { ...WHITE, exact: true, two: true, thick: near ? 0.0016 : 0 },
    );
    k.at([X, 0, 0], null, () => {
      k.tube(Array.from({ length: 13 }, (_, i) => [sin((i / 12) * 2 * PI) * 0.0172, -0.0012, cos((i / 12) * 2 * PI) * 0.0114]), 0.0019, { ...WHITE, closed: true, seg: near ? 7 : 4, steps: near ? 36 : 12 }); // prettier-ignore
      const c = new Clay({ blend: 0.007, color: RED });
      c.ball([0, -0.0285, 0], 0.0172, { scale: [1, 0.8, 0.64] });
      c.ball([-s * 0.0006, -0.0485, 0], 0.0212, { scale: [1, 1.24, 0.56] });
      c.limb([[s * 0.0125, -0.0365, 0.001, 0.0078], [s * 0.0225, -0.0435, 0.002, 0.0078], [s * 0.0272, -0.0525, 0.0028, 0.0064]], { blend: 0.004 }); // prettier-ignore
      k.clay(c, { kind: 'cloth', snow: 0.1, cell: 0.0024 });
      if (!k.d) return;
      // a star of eight arms on the back of the hand, as somebody's grandmother knits them
      const face = (x, y) => 0.0212 * 0.56 * Math.sqrt(max(0, 1 - ((x + s * 0.0006) / 0.0212) ** 2 - ((y + 0.0485) / 0.0263) ** 2)) + 0.0006,
        yarn = (x0, y0, x1, y1) => k.tube([0, 0.5, 1].map((t) => [lerp(x0, x1, t), lerp(y0, y1, t), face(lerp(x0, x1, t), lerp(y0, y1, t))]), 0.00115, { ...WHITE, seg: near ? 5 : 3, steps: near ? 5 : 2 }); // prettier-ignore
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 4,
          r = i % 2 ? 0.0098 : 0.0118;
        yarn(-cos(a) * r, -0.047 - sin(a) * r, cos(a) * r, -0.047 + sin(a) * r);
      }
      if (near)
        for (let i = 0; i < 4; i++) {
          const a = (i * PI) / 2,
            q = 0.0078;
          for (const w of [0.3, -0.3]) yarn(cos(a) * q, -0.047 + sin(a) * q, cos(a + w) * 0.0118, -0.047 + sin(a + w) * 0.0118);
        }
    });
  });
}

export const MITTS = {
  id: 'mitts',
  anchor: 'mailbox',
  setup(ctx, h) {
    const box = new Group(),
      post = new Group();
    post.rotation.set(...TILT);
    box.position.set(...ON.at);
    box.rotation.set(...ON.rot);
    h.group.add(post);
    post.add(box);
    const from = (s) => [s * (R + 0.0052), -0.004, Z],
      TURN = { 1: -0.62, '-1': 0.34 }; // both show their backs to whoever comes down from the bridge
    const far = h.mesh('far', (k) => {
        string(k);
        for (const s of [1, -1]) k.at(from(s), [0, TURN[s], 0], () => mitt(k, s));
      }, { parent: box, detail: 0 }), // prettier-ignore
      line = h.mesh('string', string, { parent: box, cast: false }),
      pair = [1, -1].map((s) => h.mesh(s > 0 ? 'right' : 'left', (k) => mitt(k, s), { parent: box, at: from(s) }));
    const swing = pair.map((m, i) => ({ m, s: i ? -1 : 1, x: 0, vx: 0, z: 0, vz: 0 })),
      at = h.world([0, 0.26, 0.09]).toArray(),
      here = h.world([0, 0.26, 0.09]);
    let shown = false,
      claps = 0,
      beat = 0;
    h.group.visible = false;
    h.api.show = (on, fresh = false) => {
      h.group.visible = shown = !!on;
      if (!on || !fresh) return;
      for (const w of swing) {
        w.vx = 5 + w.s;
        w.vz = w.s * 3.4;
      }
      ctx.audio.play('step.snow', { at, gain: 0.5, rate: 1.3, caption: '' });
      ctx.snow.burst({ at: [at[0], at[1] + 0.1, at[2]], power: 0.16, radius: 0.09 });
    };
    h.touch({
      id: 'mitts',
      name: 'Red mitts',
      meaning: 'For three days in a row. They are your size.',
      at: [0, 0.225, 0.1],
      r: 0.075,
      order: 14,
      enabled: () => shown,
      focus: { dist: 0.62, az: -0.2, el: 0.06, clear: 0.12 },
      act() {
        claps = 5;
        beat = 0;
      },
    });
    return {
      update(dt, t) {
        if (!shown) return;
        const near = here.distanceTo(ctx.camera.position) < 5.2;
        far.visible = !near;
        line.visible = pair[0].visible = pair[1].visible = near;
        if (!near) return;
        const d = Math.min(dt, 0.04),
          air = ctx.calm ? 0 : 0.05 + 0.1 * clamp(ctx.wind?.strength ?? 0.3);
        // five claps, the last one late
        if (claps > 0 && (beat -= dt) <= 0) {
          beat = claps === 2 ? 0.62 : 0.34;
          claps--;
          for (const w of swing) w.vz = -w.s * 13.5;
          ctx.audio.play('clap', { at, gain: 0.42, rate: 0.8, caption: claps === 4 ? 'Two mitts clap' : '' });
        }
        for (const w of swing) {
          const wind = air * sin(t * 1.3 + w.s * 0.8) + air * 0.5 * sin(t * 0.47 + w.s);
          w.vx += (-w.x * 58 + wind * 26) * d;
          w.vz += (-w.z * 58 + wind * 14) * d;
          const drag = Math.exp(-(claps ? 5.2 : 2.6) * d);
          w.x += (w.vx *= drag) * d;
          w.z += (w.vz *= drag) * d;
          // they meet in front of the post
          if (w.z * w.s < -0.86) {
            w.z = -w.s * 0.86;
            w.vz *= -0.4;
          }
          w.m.rotation.set(-w.x, TURN[w.s] * (1 - 0.6 * clamp(abs(w.z) * 1.2)), w.z);
        }
      },
    };
  },
};
