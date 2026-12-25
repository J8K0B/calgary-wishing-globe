import { Vector3 } from 'three';
import { TAU, clamp, lerp, smoothstep } from '../../core/random.js';
import { WHEEL } from './wheel.js';

// One turn of the wheel, seen from a seat. The wheel fetches the visitor: a free gondola comes down to the deck while the camera flies there, then it goes up on
// the far side, waits at the top, and comes down toward the Dome. The camera follows the gondola itself and not a path made beforehand, so it sways with it.
// A hand on the globe ends the ride at once, as with every flight.
const { sin, cos, PI, atan2, asin } = Math,
  { hub: HUB, r: R } = WHEEL;
const RISE = 13.5, //  seconds up, at the top, and down
  STAY = 6,
  FALL = 13.5;
/** Goes from 0 to 1, starts and stops gently, and keeps an even pace in between. a: the share of the time it needs to get going. */
export function glide(x, a = 0.22) {
  x = clamp(x);
  const v = 1 / (1 - a),
    up = (u) => v * a * (u * u * u - (u * u * u * u) / 2); // the integral of smoothstep
  if (x < a) return up(x / a);
  if (x > 1 - a) return 1 - up((1 - x) / a);
  return up(1) + v * (x - a);
}
/** Where one looks: [seconds, turn, up, how wide, how far]. turn 0 is along the wheel toward the Dome, PI / 2 straight ahead of it, over the midway. */
const LOOK = [
  [0, 1.95, 0.02, 0.58, 2.2],
  [6, 1.68, -0.24, 0.6, 2.4], //         the midway from above, on the way up
  [11, 1.02, -0.2, 0.62, 5], //          the sign, the river and the Peace Bridge
  [15.5, -0.5, -0.02, 0.62, 7.5], //     over the roof of the Dome to the Tower
  [20, -0.44, -0.03, 0.62, 7.5],
  [26.5, 1.0, -0.17, 0.62, 5],
  [33, 1.8, -0.02, 0.58, 2.2],
];

export function rideOn(ctx, h, { w, pivot, bulbs, swing, N, STEP, hub, free }) {
  let now = null;
  const eye = new Vector3(),
    dir = new Vector3(),
    q = new Vector3(),
    total = RISE + STAY + FALL,
    seen = [0, 0, 0, 0];
  const look = (t) => {
    let i = 0;
    while (i < LOOK.length - 2 && t > LOOK[i + 1][0]) i++;
    const a = LOOK[i],
      b = LOOK[i + 1],
      k = smoothstep(a[0], b[0], t);
    for (let j = 1; j < 5; j++) seen[j - 1] = lerp(a[j], b[j], k);
    return seen;
  };
  /** The seat of gondola i, and the way one looks from it at second t of the ride, as a pose for the camera rig. */
  function pose(i, t, out) {
    const [turn, up, tan, D] = look(t);
    pivot(i, eye);
    // one sits low and leans toward the rim: the tub and the umbrella frame the picture, and do not fill it
    const a = swing[i].a,
      x = cos(turn) * 0.02,
      y = -0.072;
    eye.x += x * cos(a) - y * sin(a);
    eye.y += x * sin(a) + y * cos(a);
    eye.z += sin(turn) * 0.02;
    eye.applyMatrix4(h.matrix);
    dir.set(cos(turn) * cos(up), sin(up), sin(turn) * cos(up));
    h.dir(dir.toArray(), q);
    out.T.copy(eye).addScaledVector(q, D);
    out.az = atan2(-q.x, -q.z);
    out.el = asin(clamp(-q.y, -1, 1));
    out.d = D;
    out.tan = tan * (ctx.camera.aspect < 0.8 ? 1.12 : 1);
    out.near = 0;
    out.iris = 0.8;
    out.side = 'in';
    return out;
  }
  const fresh = () => ({ T: new Vector3(), az: 0, el: 0, d: 1, tan: 0.6, near: 0, iris: 1, side: 'in' });

  /** The free gondola that needs the least time to the deck, and the angle of the wheel at which it is there. */
  function fetch() {
    let best = null;
    for (let i = 0; i < N; i++) {
      if (!free(i)) continue;
      const a = (((w.angle + i * STEP + PI / 2) % TAU) + TAU) % TAU; //  how far it still has to go, backwards
      if (a > 0.5 && (!best || a < best.a)) best = { i, a };
    }
    return best;
  }

  async function go() {
    if (now) return now.done;
    const { i, a } = fetch(),
      from = w.angle,
      ride = (now = { i, t: 0, phase: 'fetch', from, to: from - a, need: clamp(a / 0.5, 2.6, 4), top: false });
    let settle;
    ride.done = new Promise((r) => (settle = r));
    const end = (whole) => {
      if (now !== ride) return;
      now = null;
      w.hold = null;
      bulbs.hush = 0;
      w.stop = 0;
      w.until = 30;
      settle(whole);
    };
    w.hold = (dt) => {
      ride.t += dt;
      if (ride.phase === 'fetch') return lerp(ride.from, ride.to, glide(ride.t / ride.need, 0.4));
      const t = ride.t,
        k = t < RISE ? glide(t / RISE) * 0.5 : t < RISE + STAY ? 0.5 : 0.5 + 0.5 * glide((t - RISE - STAY) / FALL);
      return ride.to - k * TAU;
    };
    ctx.audio.play('wheel.creak', { at: hub.toArray(), gain: 0.4, caption: 'The wheel brings down a gondola' });
    if (ctx.calm) return calm(ride, end);

    // to the seat, as it will stand at the deck
    const was = w.angle;
    w.angle = ride.to;
    const p0 = pose(i, 0, fresh());
    w.angle = was;
    const there = await ctx.rig.play([{ at: p0.T, dist: p0.d, az: p0.az, el: p0.el, seconds: Math.max(2.4, ride.need - 0.2), fov: (Math.atan(p0.tan) * 360) / PI }]); // prettier-ignore
    if (!there || now !== ride) {
      end(false);
      return ride.done;
    }
    ride.phase = 'ride';
    ride.t = 0;
    const last = fresh();
    pose(i, total, last);
    const path = {
      length: total,
      side: 'in',
      snug: true,
      t: 0,
      end: last,
      at(t, out, quiet) {
        if (!quiet) ride.t = Math.max(ride.t, t);
        return pose(i, t, out);
      },
      done(whole) {
        end(whole);
      },
    };
    ctx.rig.pilot.take(path);
    const whole = await ride.done;
    if (whole) await ctx.rig.flyTo({ at: h.world([0, HUB - 0.15, 0]).toArray(), dist: 4.8, az: h.at.h + 0.3, el: 0.12, seconds: 2.6 });
    return whole;
  }
  /** Whoever wants it calm is at the top at once, looks round in peace, and is brought down again. */
  async function calm(ride, end) {
    ride.need = 0.01;
    w.angle = ride.from = ride.to;
    ride.phase = 'ride';
    ride.t = RISE;
    w.hold = () => ride.to - PI;
    w.angle = ride.to - PI;
    const p = pose(ride.i, RISE + 4, fresh());
    if (await ctx.rig.flyTo({ at: p.T, dist: p.d, az: p.az, el: p.el })) {
      top(ride);
      const mine = ctx.rig.taken;
      await new Promise((r) => setTimeout(r, 7000));
      if (ctx.rig.taken === mine) await ctx.rig.flyTo({ at: h.world([0, HUB - 0.15, 0]).toArray(), dist: 4.8, az: h.at.h + 0.3, el: 0.12 });
    }
    end(true);
    return ride.done;
  }

  /** The top. After dark there is more to see than by day. */
  function top(ride) {
    ride.top = true;
    if (Math.max(ctx.sky.night ?? 0, ctx.u.uLamp.value) < 0.5) {
      ctx.say?.('The best seat in town. After dark it is even better.', { seconds: 6 });
      return;
    }
    ctx.discover?.('midway-wheel');
    ctx.fireworks.launch({ at: [-0.6, 1.15, -5], color: 'amber', size: 0.9, delay: 1.6 }); // beside the Tower, where one looks just then
    ctx.audio.play('chime', { at: hub.toArray(), gain: 0.4 });
  }

  return {
    go,
    get riding() {
      return !!now;
    },
    update() {
      if (!now || now.phase !== 'ride') return;
      const t = now.t;
      // up there the wheel dims its own lights for a moment, so that one sees all the others
      bulbs.hush = smoothstep(RISE - 1, RISE + 1.5, t) * (1 - smoothstep(RISE + STAY - 1, RISE + STAY + 2, t));
      if (!now.top && !ctx.calm && t > RISE + 0.8) top(now);
    },
    dispose() {
      now = null;
      w.hold = null;
    },
  };
}
