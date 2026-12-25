import { Vector3 } from 'three';
import { DOME_R, HORIZON_Y, bodyDome, skyState, sunTimes } from '../../core/astro.js';
import { DOME, GROUND, R_IN, saddleAt } from '../../core/layout.js';
import { extend } from '../../core/services.js';
import { DEG, angleDelta, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { makeBand } from './band.js';
import { moonDome } from './arc.js';

// What the sky does on rare occasions.
//
//   The sun in the saddle    Whoever turns the globe until the low sun, or a full moon, lies exactly in the dip of the roof sees it strike a star, and
//                            the red band lights up from end to end.
//   The first light          On the morning of 1 January the peaks have the sun long before the city does. The Dome answers.
//
//   ctx.sky.flare(0..1)            the star in the saddle, by hand
//   ctx.sky.firstLight(seconds)    the first sunrise performs
const RADIUS = { sun: 0.45, moon: 0.62 }, // how large they are on the dome
  NEEDS = 9; //                             CSS pixels: a hand cannot aim better than that

export default {
  id: 'omens',
  order: 42,
  init(ctx) {
    const { sky, engine, clock, camera, eggs } = ctx,
      look = engine.post.look,
      S = sky.uniforms;
    if (!S) return null; // no sky, no omens
    const v = new Vector3(),
      way = new Vector3(),
      band = makeBand(ctx),
      SUN = [1, 0.34, 0.07],
      MOON = [0.62, 0.36, 0.42],
      ROSE = [1, 0.4, 0.3];

    // ---- the roof against the sky -----------------------------------------------------------------------
    /** Where the edge of the roof stands against the sky in this direction from the camera: the tangent of its height, or null if the look goes past the Dome. */
    const over = { near: 0, far: 0 };
    function outline(az) {
      const c = camera.position,
        s = Math.sin(az),
        k = Math.cos(az),
        x = DOME.x - c.x,
        z = DOME.z - c.z,
        b = x * s + z * k,
        q = DOME.r * DOME.r - (x * x + z * z - b * b);
      if (q <= 0) return null;
      const w = Math.sqrt(q),
        t0 = Math.max(0.3, b - w),
        t1 = b + w;
      if (t1 < 0.5) return null;
      let best = -9;
      for (let i = 0; i <= 8; i++) {
        const t = lerp(t0, t1, i / 8),
          y = GROUND + saddleAt(c.x + s * t, c.z + k * t) + (i % 8 ? 0.02 : 0.1); // at both ends it has the lip of the ring
        best = Math.max(best, (y - c.y) / t);
      }
      over.near = t0;
      over.far = t1;
      return best;
    }
    /** Nothing but air between the camera and the light, apart from the Dome. */
    function clear(it, D) {
      const field = ctx.rig.field;
      if (!field?.march) return true;
      const c = camera.position,
        l = way.set(it[0] - c.x, it[1] - c.y, it[2] - c.z).length(),
        slant = l / D;
      way.multiplyScalar(1 / l);
      let from = 0.05;
      const b = c.dot(way),
        q = b * b - c.lengthSq() + R_IN * R_IN;
      if (c.lengthSq() > R_IN * R_IN) from = q > 0 ? -b - Math.sqrt(q) + 0.05 : l;
      const near = over.near * slant - 0.35,
        far = over.far * slant + 0.35;
      return (near < from || field.march(c, way, from, near) === Infinity) && field.march(c, way, Math.max(from, far), l - 0.75) === Infinity;
    }
    /** 0..1: how exactly it lies in the dip of the roof, as seen from here. */
    function lies(it, radius) {
      const c = camera.position,
        x = it[0] - c.x,
        z = it[2] - c.z,
        D = Math.hypot(x, z);
      if (D < 3) return 0;
      const az = Math.atan2(x, z),
        here = outline(az);
      if (here === null) return 0;
      const toDome = Math.hypot(DOME.x - c.x, DOME.z - c.z),
        px = (2 * D) / (camera.projectionMatrix.elements[5] * engine.cssH),
        r = Math.max(radius, NEEDS * px),
        gap = ((it[1] - c.y) / D - here) * (D / r); // how high its middle stands over the edge, in its own radii
      if (gap < -0.7 || gap > 2.2) return 0;
      // a dip: to both sides of it the roof is higher
      const d = Math.min(0.6, (0.45 * DOME.r) / Math.max(3, toDome)),
        left = outline(az - d) ?? -9,
        right = outline(az + d) ?? -9,
        deep = (Math.min(left, right) - here) * toDome;
      return smoothstep(-0.7, -0.15, gap) * smoothstep(2.2, 1.3, gap) * smoothstep(0.015, 0.1, deep);
    }

    // ---- the star in the saddle -----------------------------------------------------------------------------
    const jewel = { hand: 0, now: 0, pearl: 0, held: 0, lit: false, free: true, ask: 0 };
    let last = 0;
    function align(dt) {
      const st = sky.state;
      last = 0;
      if (!st || (ctx.weather.mix?.gloom ?? 0) > 0.45 || !engine.cssH) return 0;
      const sun = sky.sunAlt > -0.6 && sky.sunAt[1] > HORIZON_Y + 0.4,
        full = !sun && st.fullMoon && sky.sunAlt < -2 && st.moon.alt > 2 * DEG;
      if (!sun && !full) return 0;
      const it = sun ? sky.sunAt : sky.moonAt,
        k = lies(it, sun ? RADIUS.sun : RADIUS.moon);
      if (k > 0.02) {
        if ((jewel.ask -= dt) <= 0) {
          jewel.ask = 0.2;
          outline(Math.atan2(it[0] - camera.position.x, it[2] - camera.position.z));
          jewel.free = clear(it, Math.hypot(it[0] - camera.position.x, it[2] - camera.position.z));
        }
        if (!jewel.free) return 0;
        jewel.pearl = damp(jewel.pearl, full ? 1 : 0, 4, 0.05);
      } else jewel.ask = 0;
      return (last = k);
    }
    /** Where on the ring that light lies: the near edge of the roof, below the sun. */
    const under = (it) => {
      const c = camera.position;
      return Math.atan2(c.x - DOME.x - 0.35 * (it[0] - DOME.x), c.z - DOME.z - 0.35 * (it[2] - DOME.z)) - DOME.h;
    };
    function shine(dt) {
      const auto = align(dt),
        want = Math.max(auto, jewel.hand);
      if (jewel.hand > 0 && auto === 0) jewel.pearl = sky.dark > 0.5 ? 1 : 0;
      jewel.now += clamp(want - jewel.now, -dt / 1.9, dt / 1.5); // one swell, however the hand trembles
      const e = jewel.now * jewel.now * (3 - 2 * jewel.now),
        p = jewel.pearl,
        it = p > 0.5 ? sky.moonAt : sky.sunAt;
      S.uJewel.value = e * (1 - 0.8 * p);
      S.uPearl.value = e * p;
      const far = smoothstep(16, 40, camera.position.length());
      look.flare.size = 1 - 0.45 * far;
      look.flare.amount = e * (1 - 0.95 * p) * (1 + 0.05 * Math.sin(engine.time * 0.9)) * (1 - 0.1 * far);
      if (e > 0.002) {
        const q = ctx.rig.project(it);
        look.flare.x = q.x / engine.cssW;
        look.flare.y = 1 - q.y / engine.cssH;
        look.flare.color.setRGB(1 - 0.24 * p, 0.74 + 0.14 * p, 0.38 + 0.62 * p);
      }
      // the red band answers, from end to end
      if (!first.on) {
        if (jewel.now > 0.35 && !jewel.lit) {
          jewel.lit = true;
          band.run(under(it), { seconds: 2.6, color: p > 0.5 ? MOON : SUN });
        } else if (jewel.now < 0.05) jewel.lit = false;
        band.want = jewel.lit ? e * (p > 0.5 ? 0.5 : 1) : 0;
      }
      jewel.held = auto > 0.55 ? jewel.held + dt : jewel.held > 0 ? 0 : jewel.held;
      if (jewel.held > 0.45) {
        jewel.held = -1e9;
        found(p > 0.5);
      }
      if (auto === 0 && jewel.held < 0 && jewel.now === 0) jewel.held = 0;
    }
    function found(moon) {
      ctx.discover('sun-in-the-saddle', moon ? { title: 'Moon in the Saddle' } : {});
      ctx.audio.play('chime', { at: [DOME.x, GROUND + DOME.mid + 0.3, DOME.z], gain: 0.5, rate: moon ? 0.75 : 1 });
    }

    // ---- borrowed hours -------------------------------------------------------------------------------------
    let loan = null;
    /** Let the sky wait at an hour for as long as the visitor stays about. */
    async function borrow(hour, seconds) {
      const it = sky.borrow(hour, seconds);
      loan = { it, at: null, from: engine.time + seconds + 15 };
      await it.there;
    }
    function settle() {
      if (!loan || engine.time < loan.from) return;
      loan.at ??= camera.position.clone();
      if (camera.position.distanceTo(loan.at) < 1.2 && engine.time < loan.from + 60) return;
      loan.it.back(7);
      loan = null;
    }
    /** The best hour of this day for it, and from where: low enough to lie on the roof, nothing before it, and the roof a saddle from there. { hour, az, el } or null. */
    function best() {
      const now = clock.hours(),
        t0 = clock.sceneDate().getTime(),
        d = new Date(),
        st = skyState(clock.sceneDate()),
        field = ctx.rig.field,
        dip = v.set(DOME.x, GROUND + DOME.mid + 0.02, DOME.z).clone(),
        at = new Vector3(),
        to = new Vector3();
      let good = null,
        score = 0;
      for (let h = 0; h < 24; h += 0.1) {
        d.setTime(t0 + (h - now) * 3.6e6);
        skyState(d, st);
        const day = st.sun.alt > 0.3 * DEG,
          night = !day && st.sun.alt < -9 * DEG && st.fullMoon && st.moon.alt > 3 * DEG;
        if (!day && !night) continue;
        (day ? bodyDome(st.sun.alt, st.sun.az, at) : moonDome(st.moon.alt, st.moon.az, at)).multiplyScalar(day ? DOME_R : sky.moon.orbit);
        to.copy(at).sub(dip);
        const l = to.length(),
          up = Math.asin(to.y / l) - 0.5 * ((day ? RADIUS.sun : RADIUS.moon) / l),
          az = Math.atan2(-to.x, -to.z),
          off = Math.min(Math.abs(angleDelta(az, DOME.h)), Math.abs(angleDelta(az, DOME.h + Math.PI)));
        if (up < 0.02 || up > 0.135 || off > 0.95) continue;
        to.multiplyScalar(1 / l);
        if (field?.march && field.march(at.set(dip.x, dip.y + 0.12, dip.z), to, 0.4, l - 0.75) !== Infinity) continue;
        const s = (1 - Math.abs(up - 0.085) / 0.09) * (1 - 0.4 * off) * (day ? 1 : 0.55) * (h > 12 ? 1.25 : 1);
        if (s > score) {
          score = s;
          good = { hour: h, az, el: -up };
        }
      }
      return good;
    }
    eggs.define('sun-in-the-saddle', async () => {
      const { leg } = ctx.walk,
        w = ctx.weather;
      if ((w.mix?.gloom ?? 0) > 0.25) w.set('clear', 4);
      const b = best() || { hour: sunTimes(clock.sceneDate()).set - 1.1, az: DOME.h - 0.14, el: -0.08 };
      ctx.rig.flyTo({ at: [DOME.x, GROUND + DOME.mid + 0.12, DOME.z], az: b.az, el: b.el, dist: 8.3, seconds: 5.5 });
      await borrow(b.hour, 5);
      if (leg !== ctx.walk.leg) return;
      await wait(1.6);
      // the camera may have had to step aside for something
      if (leg !== ctx.walk.leg || jewel.now > 0.3 || last > 0.3) return;
      sky.flare(1);
      found(false);
      await wait(7);
      sky.flare(0);
    });

    // ---- the first sunrise ------------------------------------------------------------------------------------
    const first = { on: null },
      timers = [],
      rays = { now: 0, to: 0, span: 4 };
    const wait = (s) => new Promise((r) => timers.push([engine.time + s, r]));
    /** Over the river, with the whole range before one: the sun comes up on the left, the Three Sisters stand on the right, and the Dome lies below in the dark. */
    function overlook() {
      const tall = smoothstep(1.25, 0.6, camera.aspect);
      return { at: [0, lerp(-0.4, -0.1, tall), 0], az: lerp(0.17, 0.02, tall), el: lerp(0.1, 0.12, tall), dist: 9.1, fov: lerp(56, 74, tall) };
    }
    async function firstLight(seconds, natural) {
      const { ceremony } = ctx,
        me = 'first-sunrise',
        k = seconds / 30,
        { leg } = ctx.walk,
        mine = () => ceremony.id === me; // the turn of the year outranks this and may take the stage from it
      for (let i = 0; !ceremony.begin(me, 60 * k); i++) {
        if (natural || i > 120) return;
        await wait(0.5);
        if (leg !== ctx.walk.leg) return;
      }
      loan = null;
      const { rise } = sunTimes(dawn),
        w = ctx.weather.mix || {};
      let lent = null;
      try {
        if ((w.gloom ?? 0) > 0.15 || (w.mist ?? 0) > 0.2 || (w.arch ?? 0) > 0.05) ctx.weather.set('clear', 5 * k);
        ctx.rig.flyTo({ ...overlook(), seconds: 6 * k });
        lent = sky.borrow(rise - 0.72, 5 * k);
        await lent.there;
        if (!mine()) return;
        // the city sleeps, and there is one line of rose along the horizon
        ctx.audio.play('gust', { at: [0, 1, -8], gain: 0.3, rate: 0.8 });
        lent = sky.borrow(rise + 0.62, 18 * k);
        await wait(5.5 * k);
        if (!mine()) return;
        // the peaks have it first
        sky.alpenglow(1);
        ctx.systems.rockies?.flash?.({ strength: 0.9, seconds: 6 * k, from: -1.3, to: 1.3 });
        ctx.systems.geese?.fly?.(17 * k);
        await wait(4 * k);
        if (!mine()) return;
        ctx.discover(me);
        if (due()) ctx.memory.set(me, true);
        if (!ctx.walk.playing) ctx.say(`The first sunrise of ${dawn.getFullYear()}. The mountains had it first.`, { kind: 'note', seconds: 8 });
        await wait(3 * k);
        if (!mine()) return;
        // then it comes down to the city, and the Dome answers
        rays.to = 1;
        rays.span = 5 * k;
        first.on = true;
        band.run(-1.75, { seconds: 4.5 * k, color: ROSE });
        band.want = 0.85;
        ctx.snow.gold(9 * k);
        ctx.dome.ring();
        ctx.audio.play('chime', { at: sky.sunAt, gain: 0.55 });
        await lent.there;
        await wait(5 * k);
      } finally {
        rays.to = 0;
        rays.span = 4 * k;
        band.want = 0;
        first.on = false;
        sky.alpenglow(null);
        lent?.back((mine() ? 7 : 2.5) * k);
        ceremony.end(me);
      }
    }
    let playing = null;
    extend(sky, {
      flare(amount) {
        jewel.hand = clamp(amount);
      },
      firstLight(seconds = 30, natural = false) {
        return (playing ??= firstLight(seconds, natural).finally(() => {
          playing = null;
        }));
      },
    });
    eggs.define('first-sunrise', () => sky.firstLight());
    /** The first dawn after the year has turned. */
    const dawn = new Date(clock.changeover + 12 * 3.6e6),
      rises = clock.changeover + sunTimes(dawn).rise * 3.6e6;
    const due = () => {
      const x = (clock.now() - rises) / 60000;
      return x > -20 && x < 60;
    };
    let next = 0,
      here = 0;
    /** Once a second: is it time? */
    function watch(dt) {
      if ((next -= dt) > 0) return;
      next = 1;
      if (!due() || !ctx.entered || playing || clock.scrubHours != null || ctx.rig.busy || ctx.memory.get('first-sunrise', false)) return;
      if (ctx.ceremony.busy) {
        next = 5; // a breath between two shows
        return;
      }
      if (ctx.ui?.panel || ctx.walk.playing || ctx.rig.idle < 2) return; // not into somebody's writing, nor out of a hand
      if (!ctx.memory.get('midnight') && ++here < 40) return; // whoever comes only now is first told how the year turned
      sky.firstLight(30, true);
    }

    return {
      band,
      /** For the workshop: how well the light lies in the saddle now, and the best hour of the day for it. */
      best,
      get lies() {
        return last;
      },
      probe() { // TEMP
        const it = sky.sunAt, c = camera.position, x = it[0] - c.x, z = it[2] - c.z, D = Math.hypot(x, z), az = Math.atan2(x, z), toDome = Math.hypot(DOME.x - c.x, DOME.z - c.z), px = (2 * D) / (camera.projectionMatrix.elements[5] * engine.cssH), r = Math.max(RADIUS.sun, NEEDS * px), d = Math.min(0.6, (0.45 * DOME.r) / Math.max(3, toDome));
        const here = outline(az), left = outline(az - d), right = outline(az + d); outline(az);
        const l = way.set(x, it[1] - c.y, z).length(), slant = l / D; way.multiplyScalar(1 / l);
        const b = c.dot(way), q = b * b - c.lengthSq() + R_IN * R_IN, from = c.lengthSq() > R_IN * R_IN ? -b - Math.sqrt(q) + 0.05 : 0.05, near = over.near * slant - 0.35, far = over.far * slant + 0.35, f = ctx.rig.field;
        return { gap: ((it[1] - c.y) / D - here) * (D / r), deep: (Math.min(left, right) - here) * toDome, r, lies: lies(it, RADIUS.sun), free: clear(it, D), from, near, far, l, a: f?.march?.(c, way, from, near), b: f?.march?.(c, way, far, l - 0.75), alt: sky.sunAlt, y: it[1], H: engine.cssH, gloom: ctx.weather.mix?.gloom };
      },
      update(dt) {
        for (let i = timers.length - 1; i >= 0; i--) if (engine.time >= timers[i][0]) timers.splice(i, 1)[0][1]();
        rays.now += clamp(rays.to - rays.now, -dt / rays.span, dt / rays.span);
        S.uSunLook.value.z = rays.now * rays.now * (3 - 2 * rays.now);
        shine(dt);
        band.update(dt);
        settle();
        watch(dt);
      },
      dispose() {
        band.dispose();
      },
    };
  },
};
