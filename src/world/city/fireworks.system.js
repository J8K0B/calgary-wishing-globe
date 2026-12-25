// Fireworks over the Dome. The rockets go up behind it and burst high under the glass.
//
//   ctx.fireworks.launch({ at, color, size, delay, shape })     one shell. Resolves when it has burst
//       at      [x, y, z] where it bursts; left out: somewhere fitting       color   a colour of the palette, or two of them: 'amber', ['signal', 'canvas']
//       size    1 is a radius of 1.5       delay  seconds until it bursts, at least the time it takes to rise
//       shape   'chrysanthemum' 'willow' 'horseshoe' 'saddle' 'star', or a number to be written in the sky: '88', '2027'
//   ctx.fireworks.show(seconds)          a whole show, with a beginning, a middle and an end. Resolves when it is dark again
//
// Safe by construction. Whatever is asked for, and by however many at once, bursts are kept GAP seconds apart, so the whole picture never flashes more than
// three times a second, and the light they throw swells and fades instead of jumping. For whoever wants it calm there are only slow willows, one at a time.
import { extend } from '../../core/services.js';
import { col } from '../../core/palette.js';
import { rng } from '../../core/random.js';
import { GROUND } from '../../core/layout.js';
import { SLOTS, makeSparks } from './fireworks/sparks.js';
import { shell } from './fireworks/shapes.js';

const { min, max, hypot, atan2, sqrt, exp, random } = Math,
  GAP = 0.38,
  GAP_CALM = 2.6,
  /** Behind the Dome, between the tracks and the wall. */
  FROM = [
    [-1.4, GROUND + 0.1, -5.28],
    [-0.5, GROUND + 0.1, -5.36],
    [0.5, GROUND + 0.1, -5.36],
    [1.3, GROUND + 0.1, -5.26],
  ],
  PAIRS = [
    ['signal', 'canvas'],
    ['amber', 'lantern'],
    ['neonBlue', 'canvas'],
    ['neonGreen', 'amber'],
    ['canvas', 'neonBlue'],
    ['neonRed', 'amber'],
    ['turquoise', 'canvas'],
  ],
  GOLD = ['lantern', 'amber'];

export default {
  id: 'fireworks',
  order: 56,
  init(ctx) {
    const { audio } = ctx,
      shells = Array.from({ length: SLOTS }, () => null),
      planned = [], //   the moments at which something bursts, in seconds of `now`
      flash = { r: 0, g: 0, b: 0, x: 0, y: 3.4, z: -0.6, want: 0 };
    let sparks = null,
      now = 0,
      glow = null,
      seed = 1,
      script = null,
      over = 0,
      settle = null,
      shown = null;

    /** The first free moment at or after t. */
    function moment(t) {
      const gap = ctx.calm ? GAP_CALM : GAP;
      for (let i = 0; i < planned.length; i++) if (planned[i] < now - 4) planned.splice(i--, 1);
      planned.sort((a, b) => a - b);
      for (const p of planned) if (t > p - gap && t < p + gap) t = p + gap + 1e-3;
      planned.push(t);
      return t;
    }
    const place = () => {
      const r = random;
      return [(r() * 2 - 1) * 3.6, 3.9 + r() * 1.6, -1.4 + (r() * 2 - 1) * 1.6];
    };
    const tint = (c) => {
      const k = typeof c === 'string' ? col(c).clone() : c.isColor ? c.clone() : col('amber').clone(),
        top = max(k.r, k.g, k.b, 1e-3);
      return k.multiplyScalar(1 / top); // the brightest a colour can be
    };

    function launch({ at, color, size = 1, delay = 0, shape = 'chrysanthemum' } = {}) {
      const { calm } = ctx;
      if (calm) shape = 'willow';
      const slot = shells.findIndex((s) => !s);
      if (slot < 0) return Promise.resolve(false);
      at = [...(at ?? place())];
      let R = 1.5 * size;
      // it stays inside the glass
      const l = hypot(...at),
        most = 9.3 - R * 0.92;
      if (l > most) for (let i = 0; i < 3; i++) at[i] *= max(0.3, most / l);
      const pair = Array.isArray(color) ? color : color ? [color, color === 'amber' || color === 'lantern' ? 'canvas' : 'lantern'] : shape === 'willow' ? GOLD : PAIRS[(random() * PAIRS.length) | 0]; // prettier-ignore
      const s = shell(shape, seed++),
        rise = calm ? 2.6 : 1.05 + 0.09 * (at[1] - GROUND),
        t = moment(now + max(delay, rise)),
        from = FROM.reduce((a, b) => (Math.abs(b[0] - at[0] * 0.3) < Math.abs(a[0] - at[0] * 0.3) ? b : a)),
        cam = ctx.camera.position,
        flat = s.flat;
      if (calm) {
        s.life *= 1.7;
        s.drag *= 0.42;
        s.fall *= 0.5;
        s.trail *= 1.6;
        s.glitter = 0;
      }
      if (s.solid || flat) R *= 0.94;
      sparks ??= makeSparks(ctx);
      sparks.load(slot, s, {
        at,
        from,
        rise,
        size: R,
        colors: pair.map(tint),
        turn: flat ? atan2(cam.x - at[0], cam.z - at[2]) : random() * 6.28,
      });
      const it = (shells[slot] = {
        at,
        from,
        rise,
        t,
        life: s.life * 1.2 + s.trail + 0.5,
        burst: false,
        up: false,
        light: tint(pair[0]),
        shape,
        size,
        calm,
      });
      return new Promise((r) => (it.done = r));
    }

    /** Sound takes its time, more than in life: one is to notice it. */
    const far = (p) => 0.05 + 0.014 * hypot(ctx.camera.position.x - p[0], ctx.camera.position.y - p[1], ctx.camera.position.z - p[2]);

    /** The order of a show: what, when, where. */
    function* programme(seconds) {
      const r = rng(`show:${(random() * 1e6) | 0}`),
        T = max(5, seconds),
        side = () => (r() * 2 - 1) * 3.2,
        big = (o) => ({ size: 1.35 + 0.45 * r(), ...o });
      let t = 1.2;
      // it opens with two willows, one on each side of the Dome
      yield { t, at: [-3, 4.3, -1.6], shape: 'willow', size: 1.45 };
      yield { t: t + 0.7, at: [3, 4.6, -1.4], shape: 'willow', size: 1.45 };
      t += 2.2;
      const pictures = ['saddle', 'horseshoe', '88', 'star'].sort(() => r() - 0.5);
      let k = 0;
      while (t < T - 3.4) {
        if (k % 4 === 1 && pictures.length) {
          // a picture stands alone for a moment
          const p = pictures.pop();
          yield { t: t + 0.3, at: [side() * 0.35, 4.9, -0.8], shape: p, size: 1.7, color: p === 'saddle' ? ['signal', 'canvas'] : p === '88' ? ['signal', 'lantern'] : p === 'star' ? ['lantern', 'canvas'] : ['canvas', 'neonRed'] }; // prettier-ignore
          t += 1.9;
        } else {
          const x = side();
          yield big({ t, at: [x, 3.9 + 1.7 * r(), -1.4 + 1.3 * (r() - 0.5)], shape: r() < 0.16 ? 'willow' : 'chrysanthemum' });
          if (r() < 0.55) yield { t: t + 0.42, at: [-x * 0.8, 3.4 + 1.6 * r(), -1.8], size: 0.95 + 0.3 * r() };
          t += 0.8 + 0.7 * r();
        }
        k++;
      }
      // and it ends with everything at once, or as much of it as is good for the eyes
      const n = min(8, max(4, ((T - 2) / 4) | 0));
      for (let i = 0; i < n; i++) {
        const a = (i / (n - 1) - 0.5) * 2;
        yield big({ t: T - 3.2 + i * 0.4, at: [a * 3.9, 5.4 - 1.3 * a * a, -1.5], shape: i % 3 === 1 ? 'willow' : 'chrysanthemum' });
      }
    }
    function show(seconds = 12) {
      if (ctx.calm) seconds = min(seconds, 20);
      over = max(over, now + seconds);
      if (script) return shown;
      const start = now;
      script = { start, it: programme(seconds), next: null };
      script.next = script.it.next().value ?? null;
      shown = new Promise((r) => (settle = r));
      return shown;
    }

    extend(ctx.fireworks, { launch, show, get burning() { return shells.some(Boolean); } }); // prettier-ignore

    function light(dt) {
      // the brightest burst lights the snow. It swells within a tenth of a second, and fades in one or two
      let r = 0,
        g = 0,
        b = 0,
        x = 0,
        y = 0,
        z = 0,
        w = 0;
      for (const s of shells) {
        if (!s) continue;
        const t = now - s.t;
        if (t < 0) continue;
        const e = (1 - exp(-t / (s.calm ? 0.9 : 0.09))) * exp(-t / (s.shape === 'willow' ? 1.5 : 0.62)) * s.size * (s.calm ? 0.5 : 1);
        if (e < 0.004) continue;
        r += s.light.r * e;
        g += s.light.g * e;
        b += s.light.b * e;
        x += s.at[0] * e;
        y += s.at[1] * e;
        z += s.at[2] * e;
        w += e;
      }
      if (w > 0.01 && !glow) glow = ctx.lights.glow();
      if (!glow) return;
      const f = min(1, 1.5 / max(w, 1e-3)),
        k = 1 - exp(-dt * 16);
      flash.r += (r * f - flash.r) * k;
      flash.g += (g * f - flash.g) * k;
      flash.b += (b * f - flash.b) * k;
      if (w > 0.01) {
        flash.x += (x / w - flash.x) * k;
        flash.y += (y / w - flash.y) * k;
        flash.z += (z / w - flash.z) * k;
      }
      const p = 0.9;
      glow.set(flash.x, max(1.4, flash.y - 1.2), flash.z + 0.8, 12, flash.r * p + 0.05 * w, flash.g * p + 0.05 * w, flash.b * p + 0.05 * w);
      if (w < 0.01 && flash.r + flash.g + flash.b < 0.01) {
        glow.off();
        glow = null;
      }
    }

    return {
      update(dt) {
        now += dt;
        if (script) {
          const { next } = script;
          if (next) {
            const lead = 2.2;
            if (now - script.start > next.t - lead) {
              launch({ ...next, delay: script.start + next.t - now });
              script.next = script.it.next().value ?? null;
            }
          } else if (now < over - 5) {
            // somebody has asked for more
            script = { start: now, it: programme(over - now), next: null };
            script.next = script.it.next().value ?? null;
          } else if (!shells.some(Boolean)) {
            script = null;
            settle?.(true);
          }
        }
        let top = 0;
        for (let i = 0; i < SLOTS; i++) {
          const s = shells[i];
          if (!s) continue;
          const t = now - s.t;
          if (!s.up && t > -s.rise) {
            s.up = true;
            if (!s.calm)
              audio.play('firework.launch', { at: s.from, gain: 0.35 * sqrt(s.size), delay: far(s.from), rate: 0.9 + random() * 0.25 });
          }
          if (!s.burst && t >= 0) {
            s.burst = true;
            const wait = far(s.at);
            audio.play('firework.burst', { at: s.at, gain: (s.calm ? 0.3 : 0.7) * sqrt(s.size), delay: wait, rate: 0.85 + random() * 0.3 });
            if (s.shape === 'willow' && !s.calm) audio.play('firework.crackle', { at: s.at, gain: 0.35, delay: wait + 1.4 });
            // the flakes round it catch the light, but not so many that they hide a picture
            if (!s.flat)
              ctx.snow.flash({ at: s.at, r: 1.3 * s.size, color: s.shape === 'willow' ? 'lantern' : 'moon', seconds: s.calm ? 2.4 : 0.8 });
            s.done?.(true);
          }
          if (t > s.life) {
            sparks.time(i, -99);
            shells[i] = null;
            continue;
          }
          sparks.time(i, t);
          top = i + 1;
        }
        sparks?.show(top);
        light(dt);
      },
      /** The first rocket should not have to wait for its program. */
      ahead: () => (sparks ??= makeSparks(ctx)),
      dispose() {
        glow?.off();
        sparks?.dispose();
      },
    };
  },
};
