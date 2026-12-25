// The Saddledome as somebody uses it: the roof that clears, the house light, the lamps on the rim, the board, the crowd (core/services.js, ctx.dome).
import { extend } from '../../core/services.js';
import { smoothstep } from '../../core/random.js';

/** A number on its way to another one. */
const slide = (value) => {
  let from = value,
    to = value,
    t = 1,
    long = 1,
    done = [];
  return {
    value,
    to(x, seconds) {
      from = this.value;
      to = x;
      t = 0;
      long = Math.max(0.01, seconds);
      return new Promise((r) => done.push(r));
    },
    step(dt) {
      if (t >= 1) return false;
      t = Math.min(1, t + dt / long);
      this.value = from + (to - from) * smoothstep(0, 1, t);
      if (t >= 1) {
        for (const f of done) f();
        done = [];
      }
      return true;
    },
  };
};

export default {
  id: 'dome',
  order: 45,
  init(ctx) {
    const roof = slide(0),
      light = slide(0.9);
    let house = null; // what a show has asked for; null: as the hour has it
    const byItself = () => 0.75 + 0.2 * ctx.u.uNight.value;
    extend(ctx.dome, {
      clear: (amount = 1, seconds = 2.5) => roof.to(amount, seconds),
      house(level, seconds = 1.5) {
        house = level;
        light.to(level ?? byItself(), seconds);
      },
    });
    return {
      update(dt) {
        if (roof.step(dt)) ctx.dome.clearness = roof.value;
        if (light.step(dt) || house == null) ctx.u.uHouse.value.w = light.value;
      },
    };
  },
};
