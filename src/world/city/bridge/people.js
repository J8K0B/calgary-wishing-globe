// Who uses the Peace Bridge: walkers on the two sides, wheels in the middle, and somebody who stops halfway to look at the Dome through the red bands.
// They come from the camp and from the bench, turn round when they have seen enough, and meet each other in the tube.
import { Folk } from '../../people/folk.js';
import { MOVES } from '../../people/moves.js';
import { TAU, angleDelta, clamp, damp } from '../../../core/random.js';
import { B, deckAt } from './shape.js';

const { sin, cos, PI, abs, atan2, hypot } = Math,
  SIZE = 0.86, //   so that hats clear the roof
  STRIDE = 0.33, // so far does one get in two steps
  FAR = 15;

/** A town bicycle, drawn where the rider stands at rest. */
function bicycle(color) {
  return {
    root: (k, b) => {
      const R = 0.074,
        n = k.d ? 18 : 10,
        wheel = (z) =>
          k.tube(
            Array.from({ length: n }, (_, i) => [0, R + sin((i / n) * TAU) * (R - 0.006), z + cos((i / n) * TAU) * (R - 0.006)]),
            0.0062,
            { closed: true, seg: 9, steps: 30, kind: 'leather', color: 'ink', snow: 0.2, ...b },
          ),
        pole = (p, q, r = 0.0055, o = {}) =>
          k.tube([p, q], r, { straight: true, seg: 9, caps: false, kind: 'lacquer', color, snow: 0, ...o, ...b });
      wheel(-0.112);
      wheel(0.118);
      const hub = [0, R, -0.112],
        crank = [0, 0.066, -0.012],
        seat = [0, 0.168, -0.052],
        head = [0, 0.19, 0.078];
      pole(crank, seat);
      pole(crank, [0, 0.165, 0.086]);
      pole(seat, head);
      pole(crank, hub, 0.004);
      pole(seat, hub, 0.004);
      pole([0, 0.215, 0.07], [0, R, 0.118]);
      pole([-0.052, 0.226, 0.058], [0.052, 0.226, 0.058], 0.005, { kind: 'metal', color: 'silver' });
      k.ball(0.02, { at: [0, 0.178, -0.055], scale: [0.8, 0.45, 1.5], sub: 2, kind: 'leather', color: 'leatherDark', snow: 0, ...b });
      if (k.d) {
        for (const z of [-0.112, 0.118]) k.cyl(R - 0.012, R - 0.012, 0.0016, { at: [0, R, z], rot: [0, 0, PI / 2], seg: 14, kind: 'metal', color: 'steel', snow: 0, ...b }); // prettier-ignore
        // a basket with bread in it, and a lamp
        k.box(0.052, 0.036, 0.04, { at: [0, 0.206, 0.112], bevel: 0.006, kind: 'straw', color: 'straw', ...b });
        k.ball(0.011, {
          at: [0.008, 0.23, 0.112],
          scale: [1, 1, 2],
          rot: [0.5, 0.3, 0],
          sub: 2,
          kind: 'leather',
          color: 'straw',
          snow: 0,
          ...b,
        });
        k.ball(0.0085, { at: [0, 0.178, 0.136], sub: 2, kind: 'neon', color: 'lantern', ...b });
        k.ball(0.007, { at: [0, 0.158, -0.082], sub: 1, kind: 'neon', color: 'neonRed', ...b });
      }
    },
  };
}
/** t: turns of the cranks. k: 0 stands with one foot down .. 1 rides. */
const cycle = (b, t, { k = 1 } = {}) => {
  const a = t * TAU,
    leg = (side, u) => {
      const s = sin(u),
        c = cos(u);
      b[`leg${side}`].rx = -(0.92 + 0.36 * c);
      b[`shin${side}`].rx = 0.98 + 0.5 * c + 0.18 * s;
    };
  leg('L', a);
  leg('R', a + PI);
  b.hips.y = 0.022;
  b.hips.z = -0.052;
  b.chest.rx = 0.36;
  b.head.rx = -0.3;
  for (const [s, L] of [
    [1, 'L'],
    [-1, 'R'],
  ]) {
    b[`arm${L}`].rx = -1.02;
    b[`arm${L}`].rz = s * 0.06;
    b[`fore${L}`].rx = -0.24;
  }
  if (k < 1) {
    // one foot on the ground
    b.legL.rx *= k;
    b.shinL.rx *= k;
    b.legL.rz = 0.24 * (1 - k);
    b.root.rz = 0.09 * (1 - k);
  }
};

const CAST = [
  { seed: 21, as: 'winter', kind: 'walk', v: 0.21 },
  { seed: 34, as: 'western', kind: 'walk', v: 0.18 },
  { seed: 58, as: 'winter', kind: 'walk', v: 0.24 },
  { seed: 73, as: 'fan', kind: 'walk', v: 0.2 },
  { seed: 90, as: 'winter', kind: 'walk', v: 0.26, scale: 0.68 },
  { seed: 102, as: 'winter', kind: 'wheel', v: 0.72, hat: 'helmet', hatColor: 'amber', carry: bicycle('turquoise') },
  { seed: 117, as: 'winter', kind: 'wheel', v: 0.6, hat: 'toque', hatColor: 'signal', carry: bicycle('goldLeaf') },
];

export function makeWalkers(ctx, h) {
  const { terrain } = ctx,
    v = h.world([0, 0, 0]);
  // the way, from the camp side to the bench side
  const over = [-1.82, -1.4, -0.7, 0, 0.7, 1.4, 2.02].map((x) => {
      h.world([x, 0, 0], v);
      return [v.x, v.z];
    }),
    way = [[-4.5, 6.86], [-4.3, 7.2], [-4.12, 7.56], ...over, [-0.3, 8.24], [0.42, 8.31]], // prettier-ignore
    run = [0];
  for (let i = 1; i < way.length; i++) run.push(run[i - 1] + hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const LEN = run.at(-1),
    MID = run[6],
    c = cos(h.at.h),
    s = sin(h.at.h),
    q = { x: 0, y: 0, z: 0, h: 0 };
  /** Where one is at s, w to the right of somebody who walks up the way. */
  const at = (d, w) => {
    d = clamp(d, 0, LEN);
    let i = 0;
    while (i < way.length - 2 && run[i + 1] < d) i++;
    const u = (d - run[i]) / (run[i + 1] - run[i]),
      [ax, az] = way[i],
      [bx, bz] = way[i + 1],
      tx = (bx - ax) / (run[i + 1] - run[i]),
      tz = (bz - az) / (run[i + 1] - run[i]);
    q.x = ax + (bx - ax) * u - tz * w;
    q.z = az + (bz - az) * u + tx * w;
    q.h = atan2(tx, tz);
    const dx = q.x - h.at.x,
      dz = q.z - h.at.z,
      lx = dx * c - dz * s,
      lz = dx * s + dz * c,
      ground = terrain.heightAt(q.x, q.z) + 0.004;
    q.on = abs(lx) < B.half;
    q.y =
      abs(lz) < 0.34 && lx > -1.84 && lx < 2.04
        ? Math.max(h.at.y + deckAt(lx) - (abs(lz) < 0.095 && q.on ? 0.012 : 0), q.on ? -9 : ground)
        : ground;
    return q;
  };

  const folk = new Folk(ctx, {
      name: 'peace-bridge',
      centre: h.world([0, 0.4, 0]).toArray(),
      radius: 2.2,
      near: 4.6,
      far: FAR,
      people: CAST,
    }),
    r = ctx.clock.daily('peace-bridge'),
    all = CAST.map((p, i) => ({
      ...p,
      i,
      s: LEN * ((i * 0.37 + 0.12 + r() * 0.1) % 1),
      dir: i % 2 ? -1 : 1,
      now: p.v,
      wait: 0,
      gaze: 0, //   seconds left at the middle, looking at the Dome
      seen: false,
      step: r() * 5,
      h: 0,
      side: 0,
      wave: 0,
      fresh: true,
    })),
    cap = (p) => (p.kind === 'wheel' ? 0.052 : B.lane);

  return {
    /** Somebody has touched the bridge: the bells ring, and whoever is in the tube looks up. */
    greet() {
      let n = 0;
      for (const p of all) {
        if (p.kind === 'wheel')
          ctx.audio.play('chime', { at: h.world([0, 0.5, 0]).toArray(), gain: 0.3, rate: 2.3 + p.i * 0.09, delay: 0.24 * n++ }); // prettier-ignore
        else p.wave = 2.4 + p.i * 0.2;
      }
    },
    update(dt) {
      if (ctx.camera.position.distanceTo(folk.centre) > FAR + 2.4) {
        folk.update();
        return;
      }
      for (const p of all) {
        let go = p.wait > 0 || p.gaze > 0 || p.wave > 0 ? 0 : p.v;
        // nobody walks into the one before him
        for (const o of all)
          if (o !== p && o.dir === p.dir && o.kind === p.kind) {
            const gap = (o.s - p.s) * p.dir;
            if (gap > 0 && gap < 0.34) go = Math.min(go, o.now * clamp((gap - 0.12) / 0.2));
          }
        const end = p.dir > 0 ? LEN - 0.12 * (p.i % 4) - p.s : p.s - 0.12 * (p.i % 4);
        if (p.kind === 'wheel') go = Math.min(go, 0.12 + abs(end) * 0.9);
        p.now = damp(p.now, go, 5, dt);
        p.s += p.dir * p.now * dt;
        p.step += (p.now * dt) / (p.kind === 'wheel' ? 0.44 : STRIDE * (p.scale ?? 1));
        if (p.wave > 0) p.wave -= dt;
        if (p.wait > 0) {
          if ((p.wait -= dt) <= 0) {
            p.dir = -p.dir;
            p.seen = false;
          }
        } else if (end <= 0.015) p.wait = p.kind === 'wheel' ? 5 + 16 * r() : 2.5 + 11 * r();
        // halfway across there is something to look at
        if (p.gaze > 0) p.gaze -= dt;
        else if (p.kind === 'walk' && !p.seen && abs(p.s - MID) < 0.75 && r() < dt * 0.35) {
          p.seen = true;
          p.gaze = 4 + 12 * r();
        }
        const lane = p.gaze > 0 && p.dir > 0 ? -B.lane : cap(p) * p.dir;
        p.side = p.fresh ? lane : damp(p.side, lane, p.gaze > 0 ? 1.4 : 2.4, dt);
        const a = at(p.s, p.side),
          still = p.now < 0.02,
          want = p.gaze > 0 ? h.at.h + PI : p.wait > 0 && p.wait < 1 ? a.h + (p.dir > 0 ? PI : 0) : a.h + (p.dir > 0 ? 0 : PI);
        p.h = p.fresh ? want : p.h + angleDelta(p.h, want) * (1 - Math.exp(-dt * (p.kind === 'wheel' ? 3.4 : 5)));
        p.fresh = false;
        const o = { x: a.x, y: a.y, z: a.z, h: p.h, scale: SIZE * (p.scale ?? 1) };
        if (p.kind === 'wheel') folk.put(p.i, { ...o, move: cycle, t: p.step, o: { k: clamp(p.now / 0.16) }, lean: 0 });
        else if (p.wave > 0) folk.put(p.i, { ...o, move: 'wave', t: ctx.u.uTime.value });
        else if (still) folk.put(p.i, { ...o, move: p.gaze > 0 && p.i % 2 ? 'lift' : 'stand', t: ctx.u.uTime.value });
        else folk.put(p.i, { ...o, move: MOVES.walk, t: p.step, o: { k: clamp(p.now / 0.16) } });
      }
      folk.update();
    },
    dispose: () => folk.dispose(),
  };
}
