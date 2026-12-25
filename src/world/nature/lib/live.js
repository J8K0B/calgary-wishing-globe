import { treeMaterial } from './substance.js';

/** Poke a branch: it dips, springs, and drops its snow. One at a time, shared by every tree. */
const pokes = new WeakMap();
export function poke(ctx, at, { reach = 0.05, power = 0.5, radius = 0.35, sound = 'step.snow', gain = 0.5, rate = 1 } = {}) {
  let p = pokes.get(ctx);
  if (!p) {
    const k = treeMaterial(ctx).live.uKick.value;
    p = { t: 99, a: 0, k };
    p.update = (dt) => {
      if (p.t > 3) return;
      p.t += dt;
      k.w = p.t > 3 ? 0 : p.a * Math.exp(-2.6 * p.t) * Math.cos(9.5 * p.t);
    };
    pokes.set(ctx, p);
    ctx.engine.updaters.push(p);
  }
  p.k.set(at[0], at[1], at[2], reach);
  p.a = ctx.calm ? reach * 0.4 : reach;
  p.t = 0;
  ctx.snow.burst({ at, power, radius });
  ctx.audio.play(sound, { at, gain, rate });
}
