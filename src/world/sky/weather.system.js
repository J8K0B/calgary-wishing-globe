import { extend } from '../../core/services.js';
import { sunTimes } from '../../core/astro.js';
import { lerp, smoothstep, clamp, damp } from '../../core/random.js';

// The weather of the day. One seed per local day picks it for everyone in the same way; ?weather= pins it.
//
//   ctx.weather.kind              'calm' | 'flurry' | 'clear' | 'mist' | 'chinook'
//   ctx.weather.set(kind, secs)   cross-fades
//   ctx.weather.chinook(secs)     the warm wind for a while, whatever the day is like; resolves when winter is back
//   ctx.weather.arch(0..1 | null) holds the arch over the mountains where it is wanted; null: as the weather has it
//   ctx.weather.warm              how warm the wind is, 0..1
//   ctx.weather.mix               what it all amounts to now; the sky, the clouds and the snow read these numbers
const KINDS = {
  //         snowfall       current    density of haze  mist on the river  mares' tails  rows of cloud  lens cloud  overcast    frost in the air  the arch
  calm: { falling: 0.42, wind: 0.2, haze: 0.0036, mist: 0.0, clouds: 0.6, rows: 0.34, lens: 0.0, gloom: 0.0, crisp: 0, arch: 0 },
  flurry: { falling: 1.0, wind: 0.7, haze: 0.028, mist: 0.02, clouds: 0.0, rows: 0.0, lens: 0.0, gloom: 0.62, crisp: 0, arch: 0 },
  clear: { falling: 0.02, wind: 0.14, haze: 0.0012, mist: 0.0, clouds: 0.24, rows: 0.0, lens: 1.0, gloom: 0.0, crisp: 1, arch: 0 },
  mist: { falling: 0.1, wind: 0.08, haze: 0.012, mist: 0.3, clouds: 0.5, rows: 0.0, lens: 0.0, gloom: 0.08, crisp: 0, arch: 0 },
  chinook: { falling: 0.0, wind: 0.8, haze: 0.001, mist: 0.0, clouds: 0.0, rows: 0.0, lens: 0.0, gloom: 0.0, crisp: 0, arch: 1 },
};
const KEYS = Object.keys(KINDS.calm);

function pick(clock) {
  const { month, day } = clock.monthDay();
  if (month === 12 && day === 31) return 'calm'; //  the year turns under quiet snow
  if (month === 1 && day === 1) return 'clear'; //   and the first sun deserves an open sky
  const r = clock.daily('weather')();
  if (r > 0.86) return month >= 11 || month <= 4 ? 'chinook' : 'clear'; // about one winter day in seven
  return r < 0.42 ? 'calm' : r < 0.58 ? 'flurry' : r < 0.78 ? 'clear' : 'mist';
}

export default {
  id: 'weather',
  order: 9, // before the sky, which asks for the haze in its first breath
  init(ctx) {
    const { clock, bus, flags } = ctx;
    const pinned = KINDS[flags.params.get('weather')] ? flags.params.get('weather') : null;
    const mix = { ...KINDS.calm },
      day = { ...mix },
      from = { ...mix },
      to = { ...mix };
    let kind = pinned || pick(clock),
      t = 1,
      span = 1,
      last = -1,
      rise = 9.6,
      held = null, //  the arch, held by somebody
      arch = 0,
      warm = 0;
    /** A chinook that somebody called: it comes, stays and goes again. */
    const call = { now: 0, left: 0, come: 5, go: 9, done: null };

    /** Morning mist lifts when the sun has been up for a while. Whoever pins it or asks for it keeps it. */
    let kept = !!pinned;
    const wake = () => {
      rise = sunTimes(clock.sceneDate()).rise;
    };
    const aim = () => {
      const h = ctx.sky.hour ?? clock.hours(),
        lifted = kind === 'mist' && !kept ? smoothstep(rise + 0.7, rise + 2, h) * (1 - smoothstep(23.2, 24, h)) : 0;
      for (const k of KEYS) to[k] = lerp(KINDS[kind][k], KINDS.calm[k], lifted);
    };
    const give = () => {
      ctx.snow.falling = mix.falling;
      ctx.wind.base = mix.wind;
    };
    wake();
    aim();
    Object.assign(day, to);
    Object.assign(mix, to);
    arch = mix.arch;
    warm = 0.7 * arch;
    give();

    extend(ctx.weather, {
      get kind() {
        return kind;
      },
      get warm() {
        return warm;
      },
      mix,
      set(k, seconds = 12) {
        if (!KINDS[k]) return;
        kind = k;
        kept = true;
        call.left = 0; // whoever asks for a weather gets that one, and a chinook that was only visiting goes home
        Object.assign(from, day);
        t = 0;
        span = Math.max(0.01, seconds);
        bus.emit('weather', { kind });
      },
      arch(v) {
        held = v == null ? null : clamp(v);
      },
      chinook(seconds = 60) {
        call.left = Math.max(call.left, seconds);
        call.done?.(false);
        return new Promise((r) => {
          call.done = r;
        });
      },
      /** 0..1: how much of the called chinook is here. */
      get called() {
        return call.now;
      },
    });
    bus.on('day', () => {
      wake();
      if (pinned) return;
      const k = pick(clock);
      if (k !== kind) ctx.weather.set(k, 90);
      kept = false;
    });

    return {
      update(dt) {
        aim();
        let fresh = false;
        if (t < 1) {
          t = clamp(t + dt / span);
          const e = t * t * (3 - 2 * t);
          for (const k of KEYS) day[k] = lerp(from[k], to[k], e);
          fresh = true;
        } else if (to.mist !== last) {
          last = to.mist;
          Object.assign(day, to);
          fresh = true;
        }
        const was = call.now;
        if (call.left > 0) {
          call.left -= dt;
          call.now = Math.min(1, call.now + dt / call.come);
        } else if (call.now > 0) {
          call.now = Math.max(0, call.now - dt / call.go);
          if (!call.now) {
            call.done?.(true);
            call.done = null;
          }
        }
        const want = held ?? Math.max(day.arch, call.now);
        const next = held != null ? damp(arch, want, 1.2, dt) : want;
        if (fresh || was !== call.now || Math.abs(next - arch) > 1e-4) {
          arch = next;
          const e = call.now * call.now * (3 - 2 * call.now);
          for (const k of KEYS) mix[k] = lerp(day[k], KINDS.chinook[k], e);
          mix.falling = day.falling * (1 - smoothstep(0, 0.45, call.now)); // first it stops snowing, then the sky opens
          mix.arch = arch;
          give();
        }
        // the air warms more slowly than the sky opens, and stays warm a little longer
        warm = damp(warm, Math.max(0.7 * day.arch, call.now), call.now > warm ? 0.55 : 0.28, dt);
        if (warm < 1e-3) warm = 0;
      },
    };
  },
};
