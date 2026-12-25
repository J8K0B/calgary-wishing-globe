// The Saddledome as somebody uses it: the roof that clears, the house light, the board, the lamps on the ring, the crowd (core/services.js, ctx.dome).
//   roof.js the saddle and how it clears     room.js the camera's way in     board.js the board over the middle     lamps.js the string on the ring
//   crowd.js the people in the seats         secrets.js what the Dome keeps to itself
//
// Two more things for whoever puts on a show:
//   ctx.dome.lift(up, seconds)            the board goes up under the roof, out of the way, or comes back
//   ctx.dome.clear(1, 2.5, { from })      from: the point of the world where the roof begins to clear
import { Group } from 'three';
import { DOME, GROUND } from '../../core/layout.js';
import { extend } from '../../core/services.js';
import { smoothstep } from '../../core/random.js';
import { kitMaterial } from '../../core/material.js';
import { BOARD, toDome, toWorld } from './shape.js';
import { TAU, saddle } from './outline.js';
import { makeBoard } from './board.js';
import { Crowd } from './crowd.js';
import { Lamps } from './lamps.js';
import { makeRoof } from './roof.js';
import { Room, looksIn, under } from './room.js';
import { secrets } from './secrets.js';

/** A number on its way to another one. */
export const slide = (value) => {
  let from = value,
    to = value,
    t = 1,
    long = 1,
    done = [];
  return {
    value,
    get goal() {
      return to;
    },

    /** Resolves when it is there, or when somebody has sent it elsewhere. */
    to(x, seconds) {
      from = this.value;
      to = x;
      t = 0;
      long = Math.max(0.01, seconds);
      for (const f of done.splice(0)) f(false);
      return new Promise((r) => done.push(r));
    },
    step(dt) {
      if (t >= 1) return false;
      t = Math.min(1, t + dt / long);
      this.value = from + (to - from) * smoothstep(0, 1, t);
      if (t >= 1) for (const f of done.splice(0)) f(true);
      return true;
    },
  };
};

export default {
  id: 'dome',
  order: 45,
  init(ctx) {
    const { u } = ctx,
      frame = new Group();
    frame.name = 'dome-inside';
    frame.position.set(DOME.x, GROUND, DOME.z);
    frame.rotation.y = DOME.h;
    ctx.scene.add(frame);
    const roof = makeRoof(ctx),
      room = new Room(ctx),
      board = makeBoard(ctx, frame),
      lamps = new Lamps(ctx),
      crowd = new Crowd(ctx),
      clear = slide(0),
      light = slide(0.9),
      shine = slide(0),
      hoist = slide(0),
      horn = { t: 99, turn: 0, done: null, slots: [] };
    let warm = null; // the light that rises out of the open roof

    // What is lit from within, the concourse and the ways in, keeps its own hours: a little light by day, all of it at dusk, and whatever a show asks for.
    // The bowl follows the house light, which must not shine through the ceiling of the concourse and the ways in: those have one of their own.
    const uInner = { value: 0.4 },
      uOwn = { value: u.uHouse.value.clone() },
      inner = kitMaterial({ ...u, uLamp: uInner, uHouse: uOwn }),
      gates = kitMaterial({ ...u, uHouse: uOwn }),
      uHall = { value: 0.9 },
      hall = kitMaterial({ ...u, uLamp: uHall }),
      WARM = u.uHouse.value.clone();
    let house = null, // what a show has asked for; null: as the hour has it
      glow = null;
    const byItself = () => 0.95 + 0.05 * u.uNight.value,
      ownGlow = () => 0.35 + 0.65 * u.uLamp.value;

    extend(ctx.dome, {
      async clear(amount = 1, seconds = 2.5, { from = null } = {}) {
        if (clear.value < 0.02 && amount > 0) {
          const [x, , z] = from ? toDome(from) : [0, 0, 0];
          roof.from(x, z);
          clear.value = Math.min(amount, 0.1); // up to here nothing shows yet: whoever holds a finger there wants to see it at once
        }
        await clear.to(amount, ctx.calm ? Math.max(seconds, 1.5) : seconds);
      },
      house(level, seconds = 1.5) {
        house = level;
        light.to(level ?? byItself(), seconds);
      },
      glow(level) {
        glow = level;
        shine.to(level == null ? ownGlow() : 0.12 + 1.45 * level, 1.2);
      },
      board: (lines, seconds = 6) => board.say(lines, seconds),
      setLamps(count, o) {
        lamps.set(count, o);
        ctx.dome.lamps = lamps.count;
      },
      async light({ number }) {
        const burns = lamps.light(number);
        ctx.dome.lamps = lamps.count;
        await burns;
      },
      lampAt: (number, out) => lamps.at(number, out),
      ring: () => lamps.run(0),
      friend: (name) => lamps.friend(name),
      lift: (up = true, seconds = 2.2) => hoist.to(up ? 1 : 0, seconds),
      horn() {
        ctx.audio.play('goal.horn', { at: ctx.dome.at, gain: 1 });
        horn.t = 0;
        horn.turn = 0;
        horn.done?.();
        return new Promise((r) => (horn.done = r));
      },
    });
    extend(ctx.dome.crowd, {
      get level() {
        return crowd.goal;
      },
      fill: (level, seconds) => crowd.fill(level, seconds),
      cheer: (amount) => crowd.cheer(amount),
      wave: (o) => crowd.wave(o),
      wear: (colour) => crowd.wear(colour),
    });
    crowd.fill(0.7, 0.01);
    shine.value = ownGlow();

    /** What the board says by itself: where one is, and how late it is there. */
    let minute = -1,
      idle = ['SADDLEDOME'];
    const clock = () => {
      const h = ctx.clock.hours(),
        m = Math.floor((h % 1) * 60 + 1e-6),
        now = Math.floor(h) * 60 + m;
      if (now !== minute) {
        minute = now;
        idle = ['SADDLEDOME', `${((Math.floor(h) + 11) % 12) + 1}:${String(m).padStart(2, '0')}`, h % 24 < 12 ? 'AM' : 'PM'];
      }
      return idle;
    };

    /** The red light behind the goal goes round while the horn sounds, a little more than once in two seconds. In calm it only swells. */
    const LONG = 5.2;
    function sound(dt, seen) {
      if (horn.t > LONG && !horn.slots.length) return 0;
      horn.t += dt;
      horn.turn += dt * TAU * 0.55;
      const e = smoothstep(0, 0.25, horn.t) * smoothstep(LONG, LONG - 1.4, horn.t);
      if (horn.t > LONG - 1.4) {
        horn.done?.();
        horn.done = null;
      }
      if (horn.t > LONG) {
        for (const s of horn.slots.splice(0)) s?.off();
        return 0;
      }
      if (!horn.slots.length) horn.slots = [ctx.lights.glow(), ctx.lights.glow()];
      horn.slots.forEach((s, i) => {
        const a = ctx.calm ? i * Math.PI : horn.turn + i * Math.PI,
          swing = ctx.calm ? 1 : 0.45 + 0.55 * Math.cos(horn.turn) ** 2;
        // for whoever looks in, over the seats; for everybody else, out of the doors onto the snow
        const p = seen ? toWorld([Math.sin(a) * 2, 0.62, Math.cos(a) * 2]) : toWorld([i ? -1.3 : 1.3, 0.5, 4.25]),
          k = e * (seen ? 2.6 : 2.2 * swing);
        s?.set(p[0], p[1], p[2], seen ? 1.7 : 1.9, k, k * 0.05, k * 0.03);
      });
      return e;
    }

    const kept = secrets(ctx, { crowd, lamps, frame });

    // the building itself, for a finger: a little snow comes loose where it was touched, and a spark goes round the lamps
    const whole = ctx.touch.add({
      piece: 'dome',
      id: 'dome',
      name: 'The Saddledome',
      meaning: 'Home of the Flames, host of 1988, and the roof everybody here can draw.',
      at: toWorld([0, saddle(0, 0), 0]),
      r: 2.2,
      order: 1,
      focus: { dist: 9, az: 0.1, el: 0.35 },
      act: () => lamps.count && !lamps.spark && lamps.run(0),
    });
    const loose = ctx.bus.on('tap', ({ hit, touch }) => {
      if (touch !== whole || !ctx.view.inside || !hit) return;
      const [x, y, z] = toDome([hit.x, hit.y, hit.z]);
      if (Math.abs(y - saddle(x, z)) > 0.2) return;
      ctx.snow.burst({ at: [hit.x, hit.y + 0.04, hit.z], power: 0.85, radius: 0.6 });
      ctx.audio.play('snow.slide', { at: [hit.x, hit.y, hit.z], gain: 0.6 });
    });
    let away = 1;
    /** Every detail of a piece in this material, those that the workshop brings later too. */
    const wear = (id, material) => {
      const h = ctx.stage.get(id);
      if (h) for (const d in h.meshes) if (h.meshes[d].material !== material) h.meshes[d].material = material;
      return h;
    };
    return {
      crowd,
      roof,
      room,
      inner,
      update(dt, t) {
        if (clear.step(dt)) {
          ctx.dome.clearness = clear.value;
          roof.set(clear.value);
        }
        if (!light.step(dt) && house == null) light.value += (byItself() - light.value) * Math.min(1, dt * 2);
        if (!shine.step(dt) && glow == null) shine.value = ownGlow();
        uInner.value = shine.value;
        uOwn.value.w = 0.95 * Math.min(1.3, shine.value / ownGlow());

        whole.r = clear.value > 0.5 ? 0.001 : 2.2; // while one can look in, a finger means what is under the roof

        const eye = ctx.camera.position,
          inside = under(eye),
          open = clear.value > 0.5 || inside;
        room.set(open);
        // the lens never cuts through the pane: it clears wherever the camera comes close, once there is a way in
        away += ((open ? 1 : 0) - away) * Math.min(1, dt * 6);
        roof.update(clear.value, away < 0.01 ? 0 : away, !inside);

        const seen = clear.value > 0.001 || inside,
          shows = inside || (seen && looksIn(ctx.camera)),
          bowl = wear('bowl', hall);
        if (bowl) {
          bowl.hidden = !seen;
          // while nobody can look in, the plaza gets what the bowl would cost
          if (!shows && bowl.force == null) bowl.force = 0;
          else if (shows && bowl.force === 0) {
            bowl.force = null;
            bowl.late = true; // it may choose at once, even if the camera rests
          }
        }
        const red = sound(dt, shows),
          w = u.uHouse.value;
        w.x = WARM.x;
        w.y = WARM.y * (1 - 0.42 * red);
        w.z = WARM.z * (1 - 0.6 * red);
        w.w = light.value * (1 - 0.35 * red);
        uHall.value = 0.15 + 0.9 * w.w;
        // out of the open roof the light goes up into the falling snow
        const beam = clear.value * uInner.value * (0.25 + 0.75 * u.uNight.value) * (inside ? 0 : 1);
        if (beam > 0.05) {
          warm ??= ctx.lights.glow();
          warm?.set(DOME.x, GROUND + 3.5, DOME.z, 2.7, 0.3 * beam, 0.2 * beam, 0.115 * beam);
        } else if (warm) {
          warm.off();
          warm = null;
        }
        wear('concourse', inner);
        wear('doors', gates);

        lamps.update(dt, t);
        hoist.step(dt);
        board.move.position.y = hoist.value * (BOARD.up - BOARD.low);
        board.update(dt, t, clock(), seen);
        kept.update(dt);
        crowd.update(dt, shows);
      },
      dispose() {
        roof.dispose();
        board.dispose();
        lamps.dispose();
        kept.dispose();
        ctx.touch.remove(whole);
        loose();
        crowd.dispose();
        for (const s of [warm, ...horn.slots]) s?.off();
        room.bar(false);
        inner.dispose();
        gates.dispose();
        hall.dispose();
        frame.removeFromParent();
      },
    };
  },
};
