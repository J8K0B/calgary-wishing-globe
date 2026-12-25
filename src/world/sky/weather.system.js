import { extend } from '../../core/services.js';
import { lerp, smoothstep, clamp } from '../../core/random.js';

// The weather of the day. One seed per local day picks it for everyone in the same way; ?weather= pins it.
//
//   ctx.weather.kind              'calm' | 'flurry' | 'clear' | 'mist'
//   ctx.weather.set(kind, secs)   cross-fades
//   ctx.weather.mix               what it amounts to now; the sky, the clouds and the snow read these numbers
const KINDS = {
  //        snowfall    current     density of haze  mist on the lake  bands of cloud  overcast    frost in the air
  calm: { falling: 0.5, wind: 0.2, haze: 0.0045, mist: 0.0, clouds: 0.72, gloom: 0.0, crisp: 0 },
  flurry: { falling: 1.0, wind: 0.7, haze: 0.032, mist: 0.02, clouds: 1.0, gloom: 0.62, crisp: 0 },
  clear: { falling: 0.02, wind: 0.14, haze: 0.0015, mist: 0.0, clouds: 0.34, gloom: 0.0, crisp: 1 },
  mist: { falling: 0.12, wind: 0.1, haze: 0.008, mist: 0.26, clouds: 0.8, gloom: 0.1, crisp: 0 },
};
const KEYS = Object.keys(KINDS.calm);

function pick(clock) {
  const { month, day } = clock.monthDay();
  if (month === 12 && day === 31) return 'calm'; //  the year turns under quiet snow
  if (month === 1 && day === 1) return 'clear'; //   and the first sun deserves an open sky
  const r = clock.daily('weather')();
  return r < 0.42 ? 'calm' : r < 0.62 ? 'flurry' : r < 0.84 ? 'clear' : 'mist';
}

export default {
  id: 'weather',
  order: 9, // before the sky, which asks for the haze in its first breath
  init(ctx) {
    const { clock, bus, flags } = ctx;
    const pinned = KINDS[flags.params.get('weather')] ? flags.params.get('weather') : null;
    const mix = { ...KINDS.calm },
      from = { ...mix },
      to = { ...mix };
    let kind = pinned || pick(clock),
      t = 1,
      span = 1,
      last = -1;

    /** Morning mist lifts at about ten. Whoever pins it or asks for it keeps it. */
    let kept = !!pinned;
    const aim = () => {
      const h = ctx.sky.hour ?? clock.hours(),
        lifted = kind === 'mist' && !kept ? smoothstep(8.9, 10.4, h) * (1 - smoothstep(23.2, 24, h)) : 0;
      for (const k of KEYS) to[k] = lerp(KINDS[kind][k], KINDS.calm[k], lifted);
    };
    const give = () => {
      ctx.snow.falling = mix.falling;
      ctx.wind.base = mix.wind;
    };
    aim();
    Object.assign(mix, to);
    give();

    extend(ctx.weather, {
      get kind() {
        return kind;
      },
      mix,
      set(k, seconds = 12) {
        if (!KINDS[k]) return;
        kind = k;
        kept = true;
        Object.assign(from, mix);
        t = 0;
        span = Math.max(0.01, seconds);
        bus.emit('weather', { kind });
      },
    });
    bus.on('day', () => {
      if (pinned) return;
      const k = pick(clock);
      if (k !== kind) {
        ctx.weather.set(k, 90);
      }
      kept = false;
    });

    return {
      update(dt) {
        aim();
        if (t < 1) {
          t = clamp(t + dt / span);
          const e = t * t * (3 - 2 * t);
          for (const k of KEYS) mix[k] = lerp(from[k], to[k], e);
          give();
        } else if (to.mist !== last) {
          last = to.mist;
          Object.assign(mix, to);
          give();
        }
      },
    };
  },
};
