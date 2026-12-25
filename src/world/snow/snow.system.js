import { Vector3, Vector4 } from 'three';
import { Flakes } from './flakes.js';
import { clamp, damp, smoothstep } from '../../core/random.js';
import { extend } from '../../core/services.js';
import { col } from '../../core/palette.js';
import { CONFLUENCE, GROUND, WATER, R } from '../../core/layout.js';

// What the snow does, and how much of it: ctx.snow. The flakes themselves are in flakes.js, their water in flakes.glsl.js.
//
//   falling   0..1, written by the weather: 0 nothing, .05 a few drift on a clear night, .4 it simply snows, 1 heavy fall
//   cover     0..1, how much lies on things (u.uSnowCover). A shake throws it off; it grows back as the flakes land, and
//             over minutes toward what the weather keeps. A chinook eats it in a few seconds, and winter soon has it back
//   landed    0..1, share of the snow at rest since the last shake
//   burst({ at, power, radius })   a puff of flakes, taken from those at rest
//   gold(seconds), blizzard(seconds), flash({ at, r, color, seconds })
//   whirl({ at, seconds, power, radius, height })   a whirlwind of snow. One rises by itself when the visitor stirs the water
//        in circles. `funnel` tells where it is: on 0..1, at, and point(h, turn, out), a place on its wall for whoever rides it
const lively = (f) => (f <= 0 ? 0 : 60 + 9000 * f ** 1.9 + 7000 * f ** 5); // flakes in the ordinary snowfall, whatever the quality tier

export default {
  id: 'snow',
  order: 30,
  draws: true,
  init(ctx) {
    const { u, bus } = ctx;
    const flakes = new Flakes(ctx);
    // A slow machine moves the world in several small steps for one picture. The water has to live through all of them, or it
    // would sleep through a whole shake. So every step leaves a note of what happens to the water, and the pass plays them back.
    const notes = Array.from({ length: 16 }, () => ({
      dt: 0,
      time: 0,
      called: 0,
      falling: 0,
      thick: 0,
      kickShare: 0,
      erupt: 0,
      phase: 0,
      drive: 0,
      murk: 0,
      cover: 0,
      wild: 0,
      slosh: new Vector3(),
      stir: new Vector4(),
      kick: new Vector4(),
      whirl: new Vector4(),
      whirlOf: new Vector3(),
    }));
    let noted = 0,
      phase = 0;
    const quiet = { erupt: 0, stir: 0, swirl: 0, thick: 0, kick: 0, share: 0, seed: 1, reach: 0, hand: 0, sloshX: 0, sloshY: 0, sloshZ: 0 };
    const v = new Vector3(),
      home = new Vector3(),
      funnel = {
        on: 0,
        at: new Vector3(),
        radius: 0.45,
        height: 3.4,
        power: 0,
        left: 0,
        age: 0,
        /** A place on the wall: h 0..1 from foot to crown, turn in radians. The snow there turns by -(4.8 - 2.2 h) radians a second. */
        point(h, turn = 0, out = new Vector3()) {
          const t = ctx.engine.time,
            k = this.radius * 1.3 * h,
            w = this.radius * (0.42 + 1.25 * h * h);
          return out.set(
            this.at.x + k * Math.sin(h * 3.1 - t * 1.1) + w * Math.cos(turn),
            this.at.y + h * this.height,
            this.at.z + k * Math.cos(h * 2.3 - t * 0.9) + w * Math.sin(turn),
          );
        },
      };
    let falling = ctx.snow.falling,
      eased = falling,
      cover = u.uSnowCover.value,
      wrote = cover,
      low = cover,
      high = cover,
      landed = 1,
      thawed = false,
      age = 0;
    let gold = 0,
      goldFor = 0,
      storm = 0,
      stormFor = 0,
      called = lively(eased);
    const haze = new Vector4().copy(u.uHaze.value),
      hazeWrote = new Vector4().copy(haze);
    let gloom = 0,
      gloomWrote = NaN;

    extend(ctx.snow, {
      get falling() {
        return falling;
      },
      set falling(v) {
        falling = clamp(v);
      },
      get cover() {
        return cover;
      },
      set cover(v) {
        cover = low = high = clamp(v);
        u.uSnowCover.value = wrote = cover;
      },
      get landed() {
        return landed;
      },
      get count() {
        return Math.round(flakes.shown);
      },
      get funnel() {
        return funnel;
      },
      burst({ at, power = 1, radius = 0.5 } = {}) {
        if (at && flakes.bursts.length < 12)
          flakes.bursts.push({
            at: [...at],
            power: 1.1 * power,
            radius: radius * 0.45,
            n: Math.round(clamp(330 * power * (0.5 + radius), 30, 600)),
          });
      },
      gold(seconds = 60) {
        goldFor = Math.max(goldFor, seconds);
      },
      blizzard(seconds = 20) {
        stormFor = Math.max(stormFor, seconds);
      },
      flash({ at, r = 1, color = 'moon', seconds = 0.6 } = {}) {
        if (!at || flakes.flashes.length > 2) return;
        flakes.flashes.push({ at: [...at], r, color: col(color), seconds: Math.max(0.35, seconds), t: 0 });
        if (flakes.bursts.length < 12)
          flakes.bursts.push({ at: [...at], power: 0.14, radius: r * 0.55, n: Math.round(clamp(70 * r, 24, 110)) }); // a little powder in the air, so that there is something to light
      },
      whirl({ at, seconds = 9, power = 1, radius = 0.45, height = 3.4 } = {}) {
        Object.assign(funnel, { radius, height, power: clamp(power), left: seconds });
        if (at) home.fromArray(at);
        else if (funnel.on < 0.02) rise();
      },
    });
    /** Where a whirlwind stands up by itself: on the river, in full view of the desk; or on open ground before a visitor who is inside. */
    function rise() {
      const c = ctx.camera,
        p = c.position;
      home.set(CONFLUENCE.x, 0, CONFLUENCE.z);
      if (p.length() > R) return;
      c.getWorldDirection(v);
      const l = Math.hypot(v.x, v.z) || 1;
      for (let d = 4.6; d > 1.8; d -= 0.7) {
        const x = p.x + (v.x / l) * d,
          z = p.z + (v.z / l) * d;
        if (Math.hypot(x, z) < 7.4 && ctx.topdown.heightAt(x, z) < GROUND + 0.4) {
          home.set(x, 0, z);
          return;
        }
      }
    }

    const off = [
      bus.on('shake', ({ strength = 1 }) => {
        high = Math.max(cover, high * 0.96);
        low = Math.min(low, cover * (1 - 0.68 * strength));
      }),
      bus.on('quality', ({ settings }) => {
        flakes.count = settings.flakes;
      }),
      // now there are roofs to land on
      bus.on('world:built', () => {
        flakes.landRow = 0;
        flakes.restart = true;
      }),
      bus.on('context:restored', () => flakes.restore()),
    ];

    return {
      flakes,
      get weather() {
        return notes[Math.max(0, noted - 1)];
      },
      update(dt, t = u.uTime.value) {
        age += dt;
        const W = ctx.shaker.water || quiet;
        // gold and storm swell and pass slowly
        goldFor = Math.max(0, goldFor - dt);
        gold = damp(gold, goldFor > 1.6 ? 1 : 0, 1.5, dt);
        u.uGold.value = gold < 0.004 ? 0 : gold;
        stormFor = Math.max(0, stormFor - dt);
        storm = damp(storm, stormFor > 1.2 ? (ctx.calm ? 0.55 : 1) : 0, stormFor > 1.2 ? 0.9 : 0.6, dt);
        if (storm < 0.004) storm = 0;
        eased = age < 3 || !ctx.entered ? falling : damp(eased, falling, 0.5, dt);
        landed = 1 - W.thick;
        const within = smoothstep(R + 4, R - 2, ctx.camera.position.length()); // 1: the visitor stands in the snow

        // what lies on things
        // someone set it by hand
        if (Math.abs(u.uSnowCover.value - wrote) > 1e-6) {
          cover = low = high = u.uSnowCover.value;
        }
        const warm = ctx.weather.warm || 0,
          keeps = clamp(0.62 + 0.24 * eased + 0.2 * storm) * (1 - 0.66 * warm);
        if (warm > 0.2 && cover > keeps + 0.04) thawed = true;
        if (W.thick > 0) {
          const back = low + (high - low) * smoothstep(0, 1, landed);
          cover = damp(cover, back, back < cover ? 5 : 1.5, dt);
        } else {
          cover += (keeps - cover) * (1 - Math.exp(-dt / (thawed ? (keeps < cover ? 9 : 16) : 200)));
          if (thawed && warm < 0.02 && cover > keeps - 0.03) thawed = false;
          low = cover;
          high = cover;
        }
        u.uSnowCover.value = wrote = cover;

        // A storm hides what is far, darkens the sky and bends the trees; a shaken globe is a little milky. Whoever owns these
        // numbers may write them whenever they like: this adds to whatever stands there.
        const h = u.uHaze.value;
        if (h.x !== hazeWrote.x || h.y !== hazeWrote.y || h.z !== hazeWrote.z || h.w !== hazeWrote.w) haze.copy(h);
        const S = u.uSkyColor.value,
          G = u.uGroundColor.value,
          L = u.uSunColor.value,
          pale = storm * 0.85; // white air glows with the light of sky, snow and sun
        const r = (S.r + G.r) * 0.4 + L.r * 0.05,
          g = (S.g + G.g) * 0.4 + L.g * 0.05,
          b = (S.b + G.b) * 0.4 + L.b * 0.05,
          grey = (r + g + b) * 0.2;
        h.set(
          haze.x + (grey + r * 0.5 - haze.x) * pale,
          haze.y + (grey + g * 0.5 - haze.y) * pale,
          haze.z + (grey + b * 0.5 - haze.z) * pale,
          haze.w + storm * (0.06 + 0.06 * within) + 0.016 * W.thick * W.thick,
        );
        hazeWrote.copy(h);
        const M = ctx.weather.mix;
        if (M) {
          if (M.gloom !== gloomWrote) gloom = M.gloom;
          M.gloom = gloomWrote = gloom + Math.max(0, 0.8 - gloom) * storm;
        }
        if (storm > 0) ctx.wind.boost = Math.max(ctx.wind.boost, storm * 1.1);

        // a whirlwind: raised by whirl(), or by a hand that stirs the water long enough
        const F = funnel;
        F.left = Math.max(0, F.left - dt);
        if (W.hand > (ctx.calm ? 0.35 : 0.6) && F.left < 5) {
          if (F.on < 0.02) {
            rise();
            F.radius = 0.45;
            F.height = 3.4;
            F.power = 0;
          }
          F.left = 5;
          F.power = Math.max(F.power, W.hand);
        }
        const wants = F.left > 0 ? F.power * (ctx.calm ? 0.6 : 1) : 0;
        F.on = damp(F.on, wants, wants > F.on ? 1.2 : 0.8, dt);
        if (F.on > 0.004) {
          if (!F.age) ctx.audio.play('gust', { at: [home.x, GROUND + 0.8, home.z], gain: 0.5, rate: 0.8 });
          F.age += dt;
          const x = home.x + 1.1 * Math.sin(F.age * 0.37) + 0.35 * Math.sin(F.age * 1.03),
            z = home.z + 0.6 * Math.sin(F.age * 0.29 + 0.6) - 0.34 + 0.25 * Math.sin(F.age * 0.91); // it wanders
          const y = Math.max(ctx.topdown.heightAt(x, z), WATER);
          F.at.set(x, F.age < 0.1 ? y : damp(F.at.y, y, 4, dt), z);
          ctx.wind.boost = Math.max(ctx.wind.boost, 0.45 * F.on);
        } else {
          F.on = F.age = 0;
        }

        // the water
        if (noted === notes.length) notes.push(notes.shift());
        else noted++; // more steps than anyone should need: the oldest is forgotten
        const w = notes[noted - 1],
          calm = ctx.calm ? 0.7 : 1;
        w.dt = dt;
        w.time = t;
        w.whirl.set(F.at.x, F.at.y, F.at.z, F.on);
        w.whirlOf.set(F.radius, F.height, F.on > 0 ? 620 : 0);
        // from inside one sees only a slice of it all, so more must fall
        called = damp(
          called,
          Math.min(flakes.shown, lively(eased) * (1 + (1.8 + 2.2 * (1 - eased)) * within) + storm * 40000),
          age < 3 ? 60 : 1.2,
          dt,
        );
        w.called = Math.floor(called);
        w.falling = eased;
        w.thick = W.thick;
        w.erupt = W.erupt * calm;
        w.drive = storm;
        w.kickShare = W.kick > 0 ? W.share : 0;
        w.kick.set(W.kick, w.kickShare, W.seed, W.reach);
        w.phase = phase += dt * (0.05 + 0.3 * W.stir + 0.2 * storm);
        w.stir.set(
          0.42 + 4.6 * W.stir * calm + storm * 2.4,
          0.24 + (2.3 * W.stir + 0.5 * W.swirl) * calm + storm * 1.2,
          2.7 * W.swirl * calm,
          0.0009 * W.swirl * calm,
        );
        w.slosh.set(W.sloshX, W.sloshY, W.sloshZ);
        w.murk = clamp(W.thick * 1.05 + storm * 0.4);
        w.cover = cover;
        w.wild = clamp(W.erupt * 3 + W.stir * 1.4 + storm * 0.5);
      },
      prepass() {
        const all = noted,
          each = Math.ceil(all / 8),
          time = u.uTime.value;
        noted = 0; // at most eight passes: a machine that slow gets two notes at a time
        let sum = 0;
        for (let i = 0; i < all; i++) sum += notes[i].dt;
        if (!(sum > 0)) return;
        flakes.frame(sum, notes[all - 1]);
        for (let i = 0; i < all; i += each) {
          const end = Math.min(i + each, all),
            w = notes[end - 1];
          let dt = 0;
          // whatever is left out, not the moment of lift-off
          for (let j = i; j < end; j++) {
            const o = notes[j];
            dt += o.dt;
            if (o.kick.x > w.kick.x) {
              w.kick.copy(o.kick);
              w.kickShare = o.kickShare;
            }
          }
          u.uTime.value = w.time;
          flakes.advance(dt, w);
        }
        u.uTime.value = time;
      },
      dispose() {
        for (const f of off) f();
        flakes.dispose();
      },
    };
  },
};
