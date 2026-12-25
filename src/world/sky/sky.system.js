import { Vector3 } from 'three';
import { skyState, bodyDome, starMatrix, DOME_R, FACING, HORIZON_Y } from '../../core/astro.js';
import { smoothstep, lerp, clamp, DEG } from '../../core/random.js';
import { extend } from '../../core/services.js';
import { makePalette, sample, AT } from './hours.js';
import { makeSkyUniforms, makeDome, makeAmbient, washAt } from './dome.js';
import { makeStars } from './stars.js';
import { makeMoon } from './moon.js';
import { moonDome, TURN } from './arc.js';

// Sky and light. Everything is driven by the true altitude of the sun for the visitor's clock (core/astro.js) and by one
// table of colours (hours.js). This file writes, every frame, so that later systems may add to them:
//   ctx.u.{uSunDir, uSunColor, uSkyColor, uGroundColor, uNight, uLamp, uHaze, uMist}, the ambient cube, post.look.exposure and tint
//
// Beyond the services in core/services.js, ctx.sky offers:
//   shift(hours, seconds)   the sky (not the clock) drifts to an hour of day, or back to the present with null
//   shifted                 true while it is away from the present
//   borrow(hour, seconds)   the same for a show that gives the hour back: { there: a promise, back(seconds) }. back() does nothing if somebody has moved the sky since
//   palette                 linear colours of this moment (hours.js: AT)
//   dark, moonlight         0..1: how much of night there is, and how much of it the moon lights; sunAlt in degrees
const SNOW = [0.8, 0.85, 0.92]; // mean albedo of settled snow: the ambient light is set so that this looks like `shade`
const OPEN = new Vector3(-0.35, 0.9, 0.45).normalize(); // starlight has no direction; from here it models best
const ROOFED = [1.0, 0.975, 1.05]; // the grey of the shade under a roof of cloud

export default {
  id: 'sky',
  order: 10,
  init(ctx) {
    const { u, scene, clock, engine, bus } = ctx;
    const S = makeSkyUniforms(),
      P = makePalette(),
      V = P.v;
    const dome = makeDome(ctx, S),
      ambient = makeAmbient(ctx, S),
      stars = makeStars(ctx, S),
      moon = makeMoon(ctx, S);
    scene.add(dome);
    const st = skyState(clock.sceneDate());
    const key = new Vector3(),
      tmp = new Vector3(),
      up = [0, 0, 0],
      shade = [0, 0, 0],
      sum = [0, 0, 0],
      hz = [0, 0, 0];
    const base = {
      night: 0,
      lamp: 0,
      haze: [0, 0, 0, 0.01],
      mist: 0,
      exposure: 1,
      sun: [0, 0, 0],
      sky: [0, 0, 0],
      ground: [0, 0, 0],
      halo: [0, 0, 0],
    };
    const still = { gloom: 0, haze: 0.004, mist: 0, arch: 0 }; // until the weather system says otherwise
    const drift = { now: 0, from: 0, to: 0, t: 1, span: 1, turns: 0 }; // hours added to the clock while an omen performs
    let lastAt = -1e9,
      lastScrub = null,
      lastShift = 0,
      lastGloom = 0,
      lastArch = 0,
      envKey = 1e9;

    /** The key light seldom comes straight from the painted sun: a lamp behind the set would leave the face of the Dome dark all afternoon.
     *  It keeps the sun's side and height but is carried round toward the viewer, as a photographer of models would place it. */
    function keyFrom(alt, az, floor, out) {
      const th = Math.atan2(Math.sin(az - FACING), Math.cos(az - FACING)), // 0 right behind the Dome
        a = 1.86 * Math.tanh(th / 0.66),
        lift = 16 * Math.max(0, Math.cos(a)) ** 2 * smoothstep(5, 25, alt);
      const e = (floor + Math.max(0, alt) * 1.08 + lift) * DEG;
      return out.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    }

    function compute(now) {
      const W = ctx.weather.mix || still,
        date = clock.sceneDate();
      if (drift.now) date.setTime(date.getTime() + drift.now * 3.6e6);
      skyState(date, st);
      const alt = st.sun.alt / DEG,
        mAlt = st.moon.alt / DEG,
        g = W.gloom;
      sample(P, alt, st.hours);
      const ov = clamp(g / 0.62),
        pearl = clamp((W.mist - 0.02) / 0.24),
        crisp = W.crisp || 0,
        nk = smoothstep(-3, -10, alt); // nk: by night grey is blue
      for (let i = 0; i < 24; i += 3) {
        const l = V[i] * 0.25 + V[i + 1] * 0.55 + V[i + 2] * 0.2;
        if (ov > 0.001) {
          // snow clouds: the blue goes out of the sky, pearl grey over the land and darker at the crown
          const k = ov * (i === 12 ? 0.72 : 0.9),
            m = l * (i === 12 ? 0.62 : i === 9 ? 0.8 : 0.92);
          V[i] = lerp(V[i], m * lerp(0.97, 0.95, nk), k);
          V[i + 1] = lerp(V[i + 1], m * lerp(1, 1.18, nk), k);
          V[i + 2] = lerp(V[i + 2], m * lerp(1.1, 1.95, nk), k);
        }
        if (pearl > 0.001 && i !== 12) {
          // mist: the lower sky is mother-of-pearl
          const k = pearl * (i === 9 ? 0.34 : 0.62),
            m = l * (i === 9 ? 1.05 : 1.0);
          V[i] = lerp(V[i], m * lerp(1.03, 1.0, nk), k);
          V[i + 1] = lerp(V[i + 1], m * lerp(0.995, 1.15, nk), k);
          V[i + 2] = lerp(V[i + 2], m * lerp(1.03, 1.8, nk), k);
        }
        // frost: the blue is twice as deep
        if (crisp > 0.001 && (i === 9 || i === 12 || i === 6)) {
          const k = crisp * (i === 6 ? 0.5 : 1);
          V[i] *= 1 - 0.3 * k;
          V[i + 1] *= 1 - 0.17 * k;
          V[i + 2] *= 1 - 0.04 * k;
        }
      }

      // where they are painted
      bodyDome(st.sun.alt, st.sun.az, S.uSunAt.value);
      moonDome(st.moon.alt, st.moon.az, S.uMoonAt.value);
      S.uSunAt.value.toArray(sky.sunAt);
      S.uMoonAt.value.toArray(sky.moonAt);
      for (let i = 0; i < 3; i++) {
        sky.sunAt[i] *= DOME_R;
        sky.moonAt[i] *= moon.orbit;
      }
      sky.sunDir.copy(st.sun.dir);
      sky.moonDir.copy(st.moon.dir);

      // a chinook: under its roof of cloud the city lies in the shade, and all light comes in low from the clear band over the mountains
      const arch = W.arch || 0,
        A = S.uSunAt.value,
        roofed = arch * smoothstep(-0.12, 0.2, (A.z * DOME_R) / Math.max(0.5, A.y * DOME_R - HORIZON_Y) + S.uRoof.value.x); // does the roof hide the sun?
      if (arch > 0.001) {
        const k = 1 + 0.12 * arch * smoothstep(-6, 2, alt);
        for (let i = 0; i < 9; i++) V[i] *= k;
        const r = V[AT.shade] * 0.25 + V[AT.shade + 1] * 0.55 + V[AT.shade + 2] * 0.2,
          grey = 0.4 * arch * smoothstep(-7, 1, alt);
        for (let i = 0; i < 3; i++) V[AT.shade + i] = lerp(V[AT.shade + i], r * ROOFED[i], grey) * (1 - 0.2 * arch * (1 - 0.6 * smoothstep(-4, -9, alt)));
      }

      // the key light: sun, then moon, then a breath of starlight; they hand over while it is weakest
      const dark = smoothstep(-5, -10.5, alt),
        moonK = smoothstep(1, 10, mAlt) * dark * (0.1 + 0.9 * st.moon.illuminated ** 1.5) * (1 - 0.6 * g);
      const starK = dark * (1 - 0.85 * moonK);
      const sunK = (1 - 0.72 * g) * (1 - 0.7 * roofed) * (1 + 0.1 * arch),
        sr = V[AT.sun] * sunK,
        sg = V[AT.sun + 1] * sunK,
        sb = V[AT.sun + 2] * sunK;
      key.set(0, 0, 0);
      const lum = (r, gg, b) => r * 0.3 + gg * 0.5 + b * 0.2;
      key.addScaledVector(keyFrom(alt, st.sun.az, 11, tmp), lum(sr, sg, sb) + 1e-5);
      key.addScaledVector(keyFrom(mAlt, st.moon.az, 26, tmp), moonK * 1.0);
      key.addScaledVector(OPEN, starK * 0.42);
      u.uSunDir.value.copy(key.normalize());
      base.sun[0] = sr + 0.7 * moonK + 0.3 * starK;
      base.sun[1] = sg + 0.9 * moonK + 0.38 * starK;
      base.sun[2] = sb + 1.36 * moonK + 0.62 * starK;

      // ambient: what white snow should look like in the shade fixes its strength
      up[0] = up[1] = up[2] = 0;
      for (let i = 0; i < 6; i++) {
        // cosine-weighted mean of the upper sky
        const y = Math.sqrt((i + 0.5) / 6),
          h = domeHeight(y);
        washAt(V, h, 0.85, 1 / 12, up);
        washAt(V, h, 0.15, 1 / 12, up);
      }
      const U = ambient.uniforms,
        moonlit = 1 + 0.38 * moonK,
        tintK = 1 - 0.18 * g;
      for (let i = 0; i < 3; i++) {
        shade[i] = (V[AT.shade + i] / SNOW[i]) * moonlit * (1 + g * (dark > 0.5 ? 0.05 : 0.28));
        base.sky[i] = shade[i];
        // the ground answers with a bounce of snow light, dimmer than the snow itself because much of it lies in shade
        base.ground[i] = SNOW[i] * (0.62 * shade[i] + base.sun[i] * Math.max(0.1, u.uSunDir.value.y) * 0.16) * tintK;
      }
      U.uTint.value.setRGB(shade[0] / Math.max(up[0], 1e-4), shade[1] / Math.max(up[1], 1e-4), shade[2] / Math.max(up[2], 1e-4));
      U.uGround.value.setRGB(base.ground[0], base.ground[1], base.ground[2]);
      const gl = smoothstep(-4, 4, alt) * (1 - g * 0.8);
      U.uGlowCol.value.setRGB(V[AT.sun] * 0.16 * gl, V[AT.sun + 1] * 0.16 * gl, V[AT.sun + 2] * 0.16 * gl);

      // the painted sky
      for (let i = 0; i < 5; i++) S.uBand.value[i].fromArray(V, i * 3);
      for (let i = 0; i < 3; i++) S.uFar.value[i].fromArray(V, AT.far + i * 3);
      const sunShows = smoothstep(-5.5, -0.5, alt);
      S.uDisc.value.setRGB(V[AT.disc], V[AT.disc + 1], V[AT.disc + 2]).multiplyScalar(1 - 0.72 * g);
      // a pale coin behind the snow clouds
      if (ov > 0.01) {
        sum[0] = sum[1] = sum[2] = 0;
        washAt(V, clamp((S.uSunAt.value.y * DOME_R - HORIZON_Y) / (DOME_R - HORIZON_Y)), 0.9, 1, sum);
        const c = S.uDisc.value,
          k = 0.62 * ov;
        c.setRGB(lerp(c.r, sum[0], k), lerp(c.g, sum[1], k), lerp(c.b, sum[2], k));
      }
      S.uGlow.value.setRGB(1, lerp(0.44, 0.9, smoothstep(-3, 14, alt)), lerp(0.13, 0.72, smoothstep(-2, 20, alt)));
      S.uSunLook.value.x = lerp(0.052, 0.037, smoothstep(1, 12, alt));
      S.uSunLook.value.y = sunShows * (0.55 + 0.45 * smoothstep(20, 0, alt)) * (1 - 0.65 * g);
      S.uDogs.value = crisp * smoothstep(6, 13, alt) * (1 - ov);
      const full = st.moon.illuminated ** 2,
        halo = smoothstep(-2, 6, mAlt) * (0.12 + 0.88 * dark) * full * (0.75 + 0.8 * g);
      base.halo[0] = 0.082 * halo;
      base.halo[1] = 0.11 * halo;
      base.halo[2] = 0.172 * halo;
      S.uStarry.value = dark * (1 - 0.65 * full * smoothstep(0, 15, mAlt)) * (1 - g) * ctx.sky.milkyWay;
      starMatrix(st.sidereal, S.uStarMat.value).premultiply(TURN);

      sum[0] = sum[1] = sum[2] = 0;
      washAt(V, 0.1, 0.5, 0.5, sum);
      washAt(V, 0.34, 0.5, 0.5, sum); // the colour of the distance: half the horizon, half the blue above it
      const low = smoothstep(13, 3, alt) * smoothstep(-11, -3, alt),
        sl = (sum[0] * 0.25 + sum[1] * 0.55 + sum[2] * 0.2) * 1.04; // when the sun is low the air over the river lies in shade already: pale lilac, not the fire of the horizon
      sum[0] = lerp(sum[0], sl * 1.06, 0.72 * low);
      sum[1] = lerp(sum[1], sl * 0.96, 0.72 * low);
      sum[2] = lerp(sum[2], sl * 1.17, 0.72 * low);
      base.haze[0] = sum[0];
      base.haze[1] = sum[1];
      base.haze[2] = sum[2];
      base.haze[3] = W.haze;
      base.mist = W.mist;
      base.night = 1 - smoothstep(-9, 1.5, alt);
      base.lamp = Math.max(1 - smoothstep(-2.5, 5.5, alt), 0.8 * g); // under snow clouds the lamps are lit by day
      base.exposure = P.exposure;
      sky.state = st;
      sky.night = base.night;
      sky.hour = st.hours;
      sky.dark = dark;
      sky.sunAlt = alt;
      sky.moonlight = moonK;
      write();
      stars.set(st, dark, g, date, crisp);
      moon.set(st, V, dark, g, ov);

      // the ambient cube follows when the light has moved enough to be seen
      const k = alt + (dark > 0 ? mAlt * 0.12 * moonK : 0) + g * 9 + arch * 6;
      if (now) {
        ambient.now();
        envKey = k;
      } else if (Math.abs(k - envKey) > (Math.abs(alt) < 12 ? 0.18 : 0.8)) {
        ambient.touch();
        envKey = k;
      }
    }
    /** Every frame: later systems (blizzard, omens) may then add to these. */
    function write() {
      const L = engine.post.look,
        j = S.uJewel.value;
      u.uNight.value = base.night;
      u.uLamp.value = base.lamp;
      u.uSunColor.value.setRGB(base.sun[0], base.sun[1], base.sun[2]).multiplyScalar(1 + 0.35 * j);
      u.uSkyColor.value.setRGB(base.sky[0], base.sky[1], base.sky[2]);
      u.uGroundColor.value.setRGB(base.ground[0], base.ground[1], base.ground[2]);
      u.uHaze.value.set(base.haze[0], base.haze[1], base.haze[2], base.haze[3]);
      u.uMist.value.set(base.mist, -3.2, 2.3, 0); // lies on the river, about knee-high to the footbridge
      S.uHalo.value.setRGB(base.halo[0], base.halo[1], base.halo[2]);
      L.exposure = base.exposure * (1 - 0.14 * j);
      L.tint.setRGB(1, 1, 1);
      const inDay = (1 - base.night) * smoothstep(12, 8.5, ctx.camera.position.length());
      L.contrast = 1.03 + 0.12 * inDay;
      L.lift.setRGB(-0.028 * inDay, -0.024 * inDay, -0.014 * inDay);
    }

    const sky = ctx.sky;
    extend(sky, {
      state: st,
      night: 0,
      hour: 12,
      dark: 0,
      sunAlt: 0,
      moonlight: 0,
      sunDir: new Vector3(),
      moonDir: new Vector3(),
      sunAt: [0, 5, -8],
      moonAt: [0, 5, -8],
      palette: P,
      uniforms: S,
      dome,
      moon,
      starry: stars,
      refresh() {
        compute(true);
      },
      /** Let the sky (not the clock) drift to an hour of day in `seconds`; null: back to the present. Resolves on arrival. */
      shift(hour, seconds = 6) {
        let d = hour == null ? 0 : hour - clock.hours();
        if (d) d += 24 * Math.round((drift.now - d) / 24); // the short way: from evening to dawn lies the night, not the day
        drift.from = drift.now;
        drift.to = d;
        drift.t = 0;
        drift.span = Math.max(0.01, seconds);
        drift.turns++;
        drift.done?.();
        return new Promise((r) => {
          drift.done = r;
        });
      },
      get shifted() {
        return drift.now !== 0 || drift.t < 1;
      },
      borrow(hour, seconds = 5) {
        const there = sky.shift(hour, seconds),
          mine = drift.turns;
        return { there, back: (s = 7) => (mine === drift.turns ? sky.shift(null, s) : null) };
      },
      stars: { find: stars.find, light: stars.light, about: stars.about },
    });
    sky.refresh();
    bus.on('context:restored', () => sky.refresh());

    return {
      update(dt, t) {
        if (drift.t < 1) {
          drift.t = Math.min(1, drift.t + dt / drift.span);
          const e = drift.t * drift.t * (3 - 2 * drift.t);
          drift.now = drift.t >= 1 ? drift.to : lerp(drift.from, drift.to, e);
          if (drift.t >= 1) {
            drift.done?.();
            drift.done = null;
          }
        }
        const now = clock.now(),
          W = ctx.weather.mix || still;
        if (
          clock.scrubHours !== lastScrub ||
          drift.now !== lastShift ||
          Math.abs(W.gloom - lastGloom) > 0.004 ||
          Math.abs((W.arch || 0) - lastArch) > 0.004 ||
          Math.abs(now - lastAt) > 700
        ) {
          lastAt = now;
          lastScrub = clock.scrubHours;
          lastShift = drift.now;
          lastGloom = W.gloom;
          lastArch = W.arch || 0;
          compute(false);
        } else write();
        stars.update(dt, t);
        moon.update(dt, t);
      },
      prepass() {
        ambient.step();
      },
      dispose() {
        ambient.dispose();
        dome.geometry.dispose();
        dome.material.dispose();
        stars.dispose();
        moon.dispose();
      },
    };
  },
};

/** Height on the dome (0 land .. 1 crown) of the part of the sky that stands at sin(altitude) = y for someone at the river. */
const CAPK = Math.tan((Math.PI / 2 - Math.asin(HORIZON_Y / DOME_R)) / 2) ** 2;
function domeHeight(y) {
  const p = 1 + y,
    q = CAPK * (1 - y);
  return clamp((((p - q) / (p + q)) * DOME_R - HORIZON_Y) / (DOME_R - HORIZON_Y));
}
