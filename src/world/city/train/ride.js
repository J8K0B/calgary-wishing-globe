// "Ride the wind": hop on behind the Dome. One stands on the platform while the train comes in, goes aboard the last car with the others, sees the back of the
// Dome go by, and then, through the rear window, the rails, the Tower, and over the tunnel the turbines that make the wind power the train runs on.
// The camera follows the car itself. A hand on the globe ends the ride, as with every flight.
import { Vector3 } from 'three';
import { GROUND } from '../../../core/layout.js';
import { clamp, lerp, smoothstep } from '../../../core/random.js';
import { CAR, CARS } from './car.js';
import { RAIL, STOP, beside } from './line.js';

const { PI, atan2, atan, sin, abs } = Math,
  D = 4,
  /** Where one waits, and how one gets in: along the way, across it, height; which way one looks (0 ahead, PI / 2 to the Dome), up, how wide, how far away what is sharp. */
  WAY_IN = [
    { t: 0, s: STOP - 0.26, w: 0.25, y: RAIL.floor + 0.168, turn: -PI + 0.16, up: -0.05, tan: 0.56, f: 0.9 },
    { t: 1.5, s: STOP - 0.86, w: 0.246, y: RAIL.floor + 0.168, turn: -PI + 0.62, up: -0.09, tan: 0.6, f: 0.45 },
    { t: 2.3, s: STOP - 1.0, w: 0.16, y: RAIL.floor + 0.17, turn: -PI / 2 - 0.1, up: -0.1, tan: 0.64, f: 0.4 },
    { t: 3.6, s: STOP - CAR.pitch - 0.25, w: 0.004, y: RAIL.floor + 0.158, turn: -0.1, up: -0.13, tan: 0.68, f: 0.5 },
  ],
  /** In the car, by seconds since it began to move. */
  LOOK = [
    { t: 0, turn: -0.1, up: -0.13, tan: 0.68, f: 0.5 },
    { t: 1.4, turn: 0.35, up: -0.1, tan: 0.68, f: 0.7 },
    { t: 4.2, turn: 1.5, up: 0.02, tan: 0.7, f: 1.6 },
    { t: 5.6, turn: 1.75, up: 0.03, tan: 0.7, f: 1.8 },
    { t: 7.4, turn: PI - 0.12, up: 0.0, tan: 0.66, f: 3.4 },
    { t: 10.6, turn: PI + 0.06, up: 0.05, tan: 0.6, f: 5 },
    { t: 13.2, turn: PI + 0.3, up: 0.02, tan: 0.66, f: 3 },
  ],
  FOUND = 8.6,
  OFF = 13.2,
  PACE = 0.62;
const between = (keys, t, out) => {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1].t) i++;
  const a = keys[i],
    b = keys[i + 1],
    k = smoothstep(a.t, b.t, t);
  for (const n in a) if (n !== 't') out[n] = lerp(a[n], b[n], k);
  return out;
};

export function makeRide(ctx, { run, cars, start, sound }) {
  let now = null;
  const eye = new Vector3(),
    p = {},
    v = {};
  const fresh = () => ({ T: new Vector3(), az: 0, el: 0, d: D, tan: 0.6, near: 0, iris: 1, side: 'in' });

  /** From an eye, a heading and the rest, what the camera rig wants to know. */
  function aim(h, { turn, up, tan, f }, out) {
    const H = h - turn;
    out.T.set(eye.x + sin(H) * Math.cos(up) * D, eye.y + sin(up) * D, eye.z + Math.cos(H) * Math.cos(up) * D);
    out.az = H - PI;
    out.el = -up;
    out.d = D;
    out.tan = tan * (ctx.camera.aspect < 0.8 ? 1.14 : 1);
    out.near = D - f;
    out.iris = 0.55;
    out.side = 'in';
    return out;
  }
  /** On the platform, and through the door. */
  function onFoot(t, out) {
    between(WAY_IN, clamp(t, 0, WAY_IN.at(-1).t), v);
    beside(v.s, v.w, p);
    eye.set(p.x, GROUND + v.y + 0.004 * abs(sin(t * 5)) * smoothstep(0, 0.4, t) * (1 - smoothstep(2.8, 3.6, t)), p.z);
    return aim(atan2(p.tx, p.tz), v, out);
  }
  /** In the last car, t seconds after it has set off. */
  function aboard(t, out) {
    between(LOOK, clamp(t, 0, LOOK.at(-1).t), v);
    const seat = WAY_IN.at(-1),
      c = cars[CARS - 1],
      along = seat.s - (STOP - CAR.pitch),
      lively = clamp(run.v / PACE);
    // toward the window one looks out of
    const lean = -0.035 * smoothstep(0.5, 1.4, v.turn) * (1 - smoothstep(1.9, 2.8, v.turn));
    const tx = sin(c.h),
      tz = Math.cos(c.h),
      w = seat.w + lean,
      s = along;
    eye.set(
      c.x + tx * s - tz * w,
      GROUND + seat.y + lively * 0.0022 * sin(t * 9.1) + lively * 0.0014 * sin(t * 14.3),
      c.z + tz * s + tx * w,
    );
    return aim(c.h, v, out);
  }

  /** The one that is due can be boarded, or a new one has to come. */
  const boardable = () => run.on && run.dir > 0 && (run.phase === 'in' || (run.phase === 'stand' && run.rang < 3));
  async function go() {
    if (now) return now.done;
    const me = (now = { t: 0, phase: 'wait', found: false });
    let settle;
    me.done = new Promise((r) => (settle = r));
    const end = (whole) => {
      if (now !== me) return;
      now = null;
      run.guest = null;
      settle(whole);
    };
    if (run.on && !boardable()) ctx.say?.('You just missed it. There is another one right behind it.', { seconds: 5 });
    if (!run.on) start({ dir: 1, pace: 0.95 });
    if (boardable()) run.guest = me;
    if (ctx.calm) return calm(me, end);

    const p0 = onFoot(0, fresh());
    const there = await ctx.rig.play([{ at: p0.T, dist: p0.d, az: p0.az, el: p0.el, seconds: 4, fov: (atan(p0.tan) * 360) / PI }]);
    if (!there || now !== me) {
      end(false);
      return me.done;
    }
    const path = {
      length: 240,
      side: 'in',
      snug: true,
      t: 0,
      end: p0,
      /** What happens is up to the train, so the pose is asked of the train and not of the clock. */
      at(t, out, quiet) {
        return pose(out, quiet);
      },
      done: (whole) => end(whole),
    };
    me.path = path;
    me.phase = 'platform';
    ctx.rig.pilot.take(path);
    const whole = await me.done;
    if (whole) await ctx.rig.flyTo({ at: [1.7, -2.15, -4.9], dist: 6.4, az: 0.62, el: 0.5, seconds: 3.4 });
    return whole;
  }
  function pose(out) {
    const me = now;
    if (!me) return onFoot(0, out);
    if (me.phase === 'aboard') return aboard(run.phase === 'out' ? run.t : run.on ? 0 : OFF, out);
    return onFoot(me.phase === 'enter' ? me.t : 0, out);
  }
  /** Whoever wants it calm stays on the platform and watches it come and go. */
  async function calm(me, end) {
    me.phase = 'calm';
    run.guest = null;
    if (await ctx.rig.flyTo({ at: [-3.1, -2.7, -5.2], dist: 3.4, az: 1.05, el: 0.24 })) {
      await new Promise((r) => (me.gone = r));
    }
    end(true);
    return me.done;
  }
  function found(me) {
    me.found = true;
    ctx.discover?.('ride-the-wind');
    ctx.stage.pieces.get('turbines')?.api.gust?.();
  }

  return {
    go,
    get riding() {
      return !!now;
    },
    update(dt) {
      const me = now;
      if (!me) return;
      me.t += dt;
      if (me.phase === 'calm') {
        if (!run.on) start({ dir: 1 });
        if (run.phase === 'out' && run.t > 2.5 && !me.found) {
          found(me);
          me.gone?.();
        }
        return;
      }
      // the next one comes as soon as the last one is gone
      if (!run.on) start({ dir: 1, pace: 0.95 });
      if (!run.guest && boardable()) run.guest = me;
      if (me.phase === 'platform' && run.guest === me && run.phase === 'stand' && run.doors > 0.55) {
        me.phase = 'enter';
        me.t = 0;
        sound('train.bell', 0.2, { rate: 1.2 });
      } else if (me.phase === 'enter' && me.t >= WAY_IN.at(-1).t) {
        me.phase = 'aboard';
        me.in = true; // the doors may close
      } else if (me.phase === 'aboard' && run.phase === 'out') {
        if (!me.found && run.t > FOUND) found(me);
        if (run.t >= OFF) me.path.until = 0;
      }
    },
    dispose() {
      now = null;
    },
  };
}
