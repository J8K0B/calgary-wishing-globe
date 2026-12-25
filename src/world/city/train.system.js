// The CTrain. Out of the foothills it comes, stops behind the Dome, runs on past the Tower and downtown and into the ski hill, or the other way round.
// It keeps no timetable: two minutes go by, or five, and then there it is again.
//
//   ctx.train.at             [x, y, z] of the middle car while it is out, else null
//   ctx.train.pass({ dir })  send it now. Resolves when it is gone again. dir: 1 from the foothills, -1 from the ski hill
//   ctx.train.holiday(on)    lights along the roof and a wreath on the nose. When the rota names the train it wears them all night
//   ctx.train.ride()         hop on: secret "ride-the-wind"
//   bus: train { at: 'station' | 'away' }
import { makeRig } from '../../core/rig.js';
import { extend } from '../../core/services.js';
import { clamp, damp, smoothstep } from '../../core/random.js';
import { GROUND } from '../../core/layout.js';
import { BONES, CAR, CARS, build } from './train/car.js';
import { CROSSING, MOUTH, RAIL, STOP, at } from './train/line.js';
import { makeRide } from './train/ride.js';

const { atan2, min, max, abs, sin, random } = Math,
  PULL = 0.2, //          how hard it pulls and brakes
  PACE = 0.72, //         how fast it runs
  HALF = CAR.pitch + CAR.l, // half of the whole train
  BOGIE = 0.25;
/** From standing to running, or from running to standing, over d. */
const legs = {
  in: (d, v) => {
    const b = (v * v) / (2 * PULL),
      T = (d - b) / v + v / PULL;
    return { T, at: (t) => (t < T - v / PULL ? v * t : d - 0.5 * PULL * (T - min(t, T)) ** 2), pace: (t) => min(v, PULL * max(0, T - t)) };
  },
  out: (d, v) => {
    const b = (v * v) / (2 * PULL),
      T = (d - b) / v + v / PULL;
    return { T, at: (t) => (t < v / PULL ? 0.5 * PULL * t * t : b + v * (t - v / PULL)), pace: (t) => min(v, PULL * t) };
  },
};

export default {
  id: 'train',
  order: 54,
  init(ctx) {
    const { bus, audio } = ctx,
      rig = makeRig(ctx, { name: 'ctrain', bones: BONES, build: (k, B) => build(k, B, ctx), lod: [2.6, 8] }).spawn(),
      { root, bones } = rig,
      station = () => ctx.stage.pieces.get('station')?.api,
      track = () => ctx.stage.pieces.get('track')?.api,
      where = [0, 0, 0],
      a = {},
      b = {},
      cars = Array.from({ length: CARS }, () => ({ s: 0, x: 0, z: 0, h: 0, out: false }));
    root.visible = false;
    ctx.scene.add(root);
    const run = {
      on: false,
      dir: 1,
      phase: 'away',
      t: 0,
      s: 0,
      v: 0,
      leg: null,
      hold: 0,
      waited: 0,
      doors: 0,
      v0: PACE,
      rang: 0,
      guest: null,
    };
    let next = 24,
      dressed = 0,
      want = 0,
      glow = null,
      settle = null,
      gone = null,
      sway = 0,
      ride = null;

    const start = ({ dir, pace = PACE } = {}) => {
      run.on = true;
      run.dir = dir ?? 1; // like a model railway: it always comes round the same way, unless somebody asks for the other one
      run.v0 = pace;
      run.phase = 'in';
      run.t = 0;
      run.from = run.dir > 0 ? MOUTH[0] - HALF - 0.36 : MOUTH[1] + HALF + 0.36;
      run.s = run.from;
      run.leg = legs.in(abs(STOP - run.from), pace);
      run.rang = 0;
      root.visible = true;
      gone = new Promise((r) => (settle = r));
      sound('train.pass', 0.5);
      return gone;
    };
    const sound = (name, gain, o) => audio.play(name, { at: where, gain, ...o });
    const phase = (p) => {
      run.phase = p;
      run.t = 0;
    };
    const end = () => {
      run.on = false;
      phase('away');
      root.visible = false;
      ctx.train.at = null;
      glow?.off();
      glow = null;
      next = 120 + random() * 180;
      bus.emit('train', { at: 'away' });
      settle?.(true);
    };

    /** Put the cars on the rails. */
    function place() {
      const { dir, s } = run;
      for (let i = 0; i < CARS; i++) {
        const c = cars[i];
        c.s = s + dir * (1 - i) * CAR.pitch;
        at(c.s + dir * BOGIE, a);
        at(c.s - dir * BOGIE, b);
        c.x = (a.x + b.x) / 2;
        c.z = (a.z + b.z) / 2;
        c.h = atan2(a.x - b.x, a.z - b.z);
        c.out = c.s > MOUTH[0] - CAR.l - 0.32 && c.s < MOUTH[1] + CAR.l + 0.32;
      }
      const m = cars[1];
      root.position.set(m.x, GROUND + RAIL.top, m.z);
      const lively = min(1, run.v / PACE);
      for (let i = 0; i < CARS; i++) {
        const c = cars[i],
          bone = bones[`car${i}`],
          // it rocks a little, and leans into a curve that nobody else notices
          rock = lively * (0.006 * sin(sway * 5.1 + i * 1.7) + 0.004 * sin(sway * 8.3 + i));
        bone.position.set(c.x - m.x, lively * 0.0016 * sin(sway * 11 + i * 2), c.z - m.z);
        bone.rotation.set(0, c.h, rock, 'YXZ');
        bone.scale.setScalar(c.out ? 1 : 1e-4);
        const o = run.doors * 0.046;
        bones[`fore${i}`].position.z = o;
        bones[`back${i}`].position.z = -o;
        const f = clamp(dressed * CARS - (CARS - 1 - i));
        bones[`fest${i}`].scale.setScalar(max(1e-4, f));
      }
      where[0] = m.x;
      where[1] = GROUND + RAIL.top + 0.2;
      where[2] = m.z;
    }
    const touch = ctx.touch.add({
      id: 'ctrain',
      name: 'The CTrain',
      meaning: 'It has bought as much wind power as it uses since 2001. Touch it, and you are aboard.',
      at: [0, 0, 0],
      r: 0.6,
      order: 30,
      enabled: () => run.on && cars[1].out,
      focus: { dist: 2.6, az: -2.3, el: 0.4 },
      act: () => ctx.train.ride(),
    });

    extend(ctx.train, {
      pass(o) {
        if (run.on) return gone;
        next = 1e9;
        return start(o);
      },
      holiday(on) {
        want = on ? 1 : 0;
        if (!root.visible) dressed = want;
      },
      ride: () => ride.go(),
    });
    ride = makeRide(ctx, { run, cars, start, sound });
    const offs = [
      bus.on('rota:out', ({ id, out }) => id === 'train' && ctx.train.holiday(out)),
      bus.on('world:built', () => ctx.eggs?.define?.('ride-the-wind', () => ride.go())),
      bus.on('world:built', () => ctx.rota.is?.('train') && (ctx.sky?.night ?? 0) > 0.5 && ctx.train.holiday(true)),
    ];

    function drive(dt) {
      run.t += dt;
      const { dir } = run;
      if (run.phase === 'in') {
        run.s = run.from + dir * run.leg.at(run.t);
        run.v = run.leg.pace(run.t);
        if (run.rang < 1 && run.leg.T - run.t < 3.4) {
          run.rang = 1;
          sound('train.bell', 0.45, { caption: 'The bell of the CTrain' });
        }
        if (run.t >= run.leg.T) {
          run.s = STOP;
          run.v = 0;
          run.waited = 0;
          phase('stand');
          bus.emit('train', { at: 'station' });
        }
      } else if (run.phase === 'stand') {
        // doors: open after a breath, a bell, closed again when the last one is in. With a visitor aboard nobody dawdles
        const { t, guest } = run;
        if (t > (guest ? 0.35 : 0.7) && run.rang < 2) {
          run.rang = 2;
          sound('train.doors', 0.4);
          station()?.queue.open(!!guest);
        }
        if (run.rang === 2 && t > (guest ? 3.4 : 8.6)) {
          run.rang = 3;
          sound('train.bell', 0.4);
          station()?.queue.bell();
        }
        const shut = run.rang === 3 && t > (guest ? 5 : 11) && (!guest || guest.in) && (!station()?.queue.busy || t > 17);
        if (shut) {
          run.rang = 4;
          run.waited = t;
          sound('train.doors', 0.35);
        }
        run.doors = damp(run.doors, run.rang >= 2 && run.rang < 4 ? 1 : 0, run.rang < 4 ? 3.4 : 4.2, dt);
        if (run.rang === 4 && t > run.waited + (guest ? 1.3 : 2.1)) {
          run.doors = 0;
          run.from = STOP;
          run.leg = legs.out((dir > 0 ? MOUTH[1] - STOP : STOP - MOUTH[0]) + HALF + 0.36, guest ? 0.62 : PACE);
          phase('out');
          sound('train.pass', 0.45);
        }
      } else if (run.phase === 'out') {
        run.s = run.from + dir * run.leg.at(run.t);
        run.v = run.leg.pace(run.t);
        if (run.t >= run.leg.T) {
          run.s = run.from + dir * run.leg.at(run.leg.T);
          place();
          end();
          return;
        }
      }
      sway += dt * min(1, run.v / PACE);
      place();
      ctx.train.at = where;
      // the crossing closes a little before it comes and opens behind its last car
      const ahead = (CROSSING - run.s) * dir;
      track()?.crossing.close(run.v > 0.05 && ahead > -HALF - 0.25 && ahead < HALF + 2.3);
    }

    /** The light from its windows on the snow, one of the few that move. */
    function shine() {
      const night = ctx.u.uLamp.value,
        near = ctx.camera.position.distanceTo(root.position) < 30;
      if (night > 0.25 && near && !glow) glow = ctx.lights.glow();
      if (!glow) return;
      const e = 0.62 * night * smoothstep(0, 0.6, min(run.s + HALF - MOUTH[0], MOUTH[1] - run.s + HALF)),
        f = 0.35 + 0.1 * dressed;
      glow.set(where[0], where[1] + 0.05, where[2], 1.5, e, e * 0.72, e * f);
      if (night < 0.2 || !near) {
        glow.off();
        glow = null;
      }
    }

    return {
      update(dt) {
        ride.update(dt);
        if (!run.on) {
          station()?.say(next < 9 ? 'ANY MINUTE' : 'SOON');
          if ((next -= dt) > 0) return;
          start();
        }
        dressed = damp(dressed, want, 1.6, dt);
        station()?.say(run.phase === 'stand' ? 'NOW' : run.phase === 'in' ? 'ANY MINUTE' : 'SOON');
        drive(dt);
        if (!run.on) return;
        touch.at[0] = where[0];
        touch.at[1] = where[1];
        touch.at[2] = where[2];
        shine();
        rig.update(ctx.camera);
      },
      ahead: () => rig,
      run, // for whoever wants to look: where it is and what it does
      dispose() {
        for (const off of offs) off?.();
        glow?.off();
        ride.dispose();
        rig.dispose();
      },
    };
  },
};
