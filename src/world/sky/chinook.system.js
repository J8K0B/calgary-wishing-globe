import { BufferAttribute, BufferGeometry, NormalBlending, Points, ShaderMaterial, Vector3 } from 'three';
import { DOME, GROUND, LAMPS, ROCKIES, VIEW, rimAt } from '../../core/layout.js';
import { sunTimes } from '../../core/astro.js';
import { GLSL_NOISE, GLSL_UNIFORMS } from '../../core/glsl.js';
import { angleDelta, clamp, rng, smoothstep, TAU } from '../../core/random.js';
import { poke } from '../nature/lib/live.js';

// The chinook. Whoever holds a hand over the mountains until they feel it gets one: a warm wind drops off the Rockies, a roof of cloud slides over the city
// and stops short of the peaks, and under its edge lies a band of clear light. Scarves fly, the eaves drip, snow slides off the roof and off the boughs, the
// sign on the plaza jumps from -17 to +13. After a minute winter comes back, as it always does.
//
// Some winter days are like that by themselves (weather.system.js): then the wind and the dripping are here all day, only quieter.
//
// The roof of cloud and its light are painted by the sky (clouds.glsl.js), the thaw is the business of the snow (snow.system.js), both by what the weather says.
const HOLD = 0.75, //    seconds after the press has become a hold
  LAST = 58, //          seconds of warm wind
  WEST = new Vector3(-0.35, 0, 0.94).normalize(), // off the mountains and over the Dome
  PEAKS = new Set(['rockies', 'hope', 'charity', 'faith']),
  CLIMB = ['-17', '-9', '-2', '+6', '+13'];

/** Where meltwater drips: the edge of the Saddledome, the arms of the lamps. x, y, z and how deep it falls. */
function eaves() {
  const r = rng('eaves'),
    p = [],
    k = [];
  const put = (x, y, z, floor) => {
    p.push(x, y, z);
    k.push(r(), r(), y - floor);
  };
  for (let i = 0; i < 96; i++) {
    const [x, y, z] = rimAt(((i + r() * 0.8) / 96) * TAU, 0.07 + 0.05 * r());
    put(x, y - 0.12, z, GROUND);
  }
  for (const l of LAMPS) for (let j = 0; j < 2; j++) put(l.x + 0.09 * (j ? 1 : -1), GROUND + 0.86, l.z + 0.03, GROUND);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('aDrop', new BufferAttribute(new Float32Array(k), 3)); // its pace, its turn, how deep it falls
  return g;
}

export default {
  id: 'chinook',
  order: 59,
  init(ctx) {
    const { bus, u, wind, weather } = ctx,
      home = wind.dir.clone(),
      r = rng('chinook');
    const show = { on: false, t: 0, step: -1, shifted: false },
      hold = { on: false, t: 0, x: 0, y: 0 };
    let slide = 6,
      bough = 4,
      gust = 3,
      drip = 1,
      loop = null;

    // ---- meltwater: only where one can see it, close by
    const amount = { value: 0 },
      mat = new ShaderMaterial({
        name: 'meltwater',
        transparent: true,
        depthWrite: false,
        blending: NormalBlending,
        uniforms: { ...u, uAmount: amount, uPx: { value: 900 } },
        vertexShader: /* glsl */ `
          ${GLSL_UNIFORMS}
          ${GLSL_NOISE}
          attribute vec3 aDrop; uniform float uAmount, uPx; varying vec2 vLook;
          void main(){
            float T = mix(1.5, 4.6, aDrop.x), n = uTime/T + aDrop.y*7., i = floor(n), t = (n - i)*T; vec3 p = position;
            float d = hash11(i + aDrop.y*91.); p.xz += (vec2(hash11(i*1.7 + aDrop.x*13.), d) - .5)*.05;
            // it gathers for a while, lets go and falls
            float hang = T - sqrt(2.*aDrop.z/2.6), f = max(t - hang, 0.); p.y -= 1.3*f*f;
            float on = step(d, uAmount)*smoothstep(0., .5*hang, t); vec4 v = viewMatrix*vec4(p, 1.);
            float px = .017*(.55 + .45*on)*uPx/max(-v.z, .1); vLook = vec2(on*smoothstep(.9, 1.8, px), 1. + 2.2*min(f*2., 1.));
            gl_Position = vLook.x < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix*v; gl_PointSize = min(px*vLook.y, 40.);
          }`,
        fragmentShader: /* glsl */ `
          ${GLSL_UNIFORMS}
          varying vec2 vLook;
          void main(){
            vec2 p = (gl_PointCoord*2. - 1.)*vec2(vLook.y, 1.); float q = dot(p, p); if (q > 1.) discard;
            float edge = smoothstep(.2, 1., q), glint = smoothstep(.35, .0, length(p - vec2(-.25, -.3)));
            vec3 c = uSkyColor*(.35 + .75*edge) + uSunColor*(.10*edge + .9*glint);
            gl_FragColor = vec4(c, vLook.x*(.35 + .5*edge + .4*glint));
          }`,
      });
    const drops = new Points(eaves(), mat);
    drops.name = 'meltwater';
    drops.frustumCulled = false;
    drops.matrixAutoUpdate = false;
    drops.visible = false;
    drops.renderOrder = 14;
    drops.onBeforeRender = (renderer, scene, camera) => {
      const to = renderer.getRenderTarget();
      mat.uniforms.uPx.value = 0.5 * (to ? to.height : ctx.engine.H) * camera.projectionMatrix.elements[5];
    };
    ctx.scene.add(drops);

    // ---- the hand over the mountains
    const over = (e) => {
      if (e.touch && PEAKS.has(e.touch.id)) return true;
      const p = e.hit;
      if (e.place !== 'in' || !p) return false;
      return Math.hypot(p.x, p.z) > ROCKIES.inner - 0.1 && Math.abs(Math.atan2(p.x, -p.z)) < 1.36 && p.y > GROUND + 0.35;
    };
    const off = [
      bus.on('hold:start', (e) => {
        if (show.on || !ctx.entered || !over(e)) return;
        Object.assign(hold, { on: true, t: 0, x: e.x, y: e.y });
        ctx.audio.play('gust', { at: [2, 1, -7], gain: 0.35, rate: 0.8 });
      }),
      bus.on('hold:move', (e) => {
        if (hold.on && Math.hypot(e.x - hold.x, e.y - hold.y) > 34) hold.on = false;
      }),
      bus.on('hold:end', () => {
        hold.on = false;
      }),
    ];

    function begin(how) {
      if (show.on) return;
      const staged = ctx.ceremony.begin('chinook', 30);
      if (!staged && how !== 'egg') return;
      Object.assign(show, { on: true, t: 0, step: -1, shifted: false });
      slide = 9;
      bough = 7;
      gust = 0;
      ctx.discover('chinook');
      if (how === 'egg' && ctx.view.tier === 'desk' && Math.abs(angleDelta(ctx.rig.state.az, VIEW.azimuth)) > 0.5) ctx.rig.home();
      weather.chinook(LAST);
      // its best hour is the late afternoon, when the sun looks in under the edge
      if (staged && !ctx.sky.shifted) {
        const { set } = sunTimes(ctx.clock.sceneDate()),
          h = ctx.sky.hour;
        if (!(h > set - 1.1 && h < set + 0.3)) {
          show.shifted = true;
          ctx.sky.shift(set - 0.42, ctx.calm ? 9 : 6.5);
        }
      }
      loop = ctx.audio.loop('chinook', { gain: 0.05 });
      ctx.systems.rockies?.flash?.({ strength: 0.5, seconds: 3 });
    }
    function end() {
      show.on = false;
      ctx.ceremony.end('chinook');
      if (show.shifted) ctx.sky.shift(null, 8);
      show.shifted = false;
      loop?.stop();
      loop = null;
    }
    ctx.eggs.define('chinook', () => begin('egg'));

    /** A load of snow lets go of the edge of the roof. */
    function letGo(strength) {
      const front = r() < 0.7,
        a = front ? r.range(-1.1, 1.1) : r() * TAU,
        [x, y, z] = rimAt(a, 0.12);
      ctx.snow.burst({ at: [x, y - 0.15, z], power: 0.9 * strength, radius: 0.8 });
      ctx.snow.burst({ at: [x * 1.02, y - 0.75, DOME.z + (z - DOME.z) * 1.02], power: 0.6 * strength, radius: 0.6 });
      ctx.audio.play('snow.slide', { at: [x, y, z], gain: 0.75 * strength, rate: r.range(0.86, 1.08) });
    }
    function shrug(strength) {
      const trees = ctx.systems.spruces?.trees;
      if (!trees?.length) return;
      const t = trees[r.int(0, trees.length - 1)],
        b = t.boughs[r.int(0, t.boughs.length - 1)];
      poke(ctx, b.point(0.7, 0).toArray(), { reach: 0.06, power: 0.75 * strength, radius: 0.45, sound: 'snow.slide', gain: 0.3, rate: 1.3 });
    }

    return {
      begin,
      update(dt) {
        if (hold.on && (hold.t += dt) > HOLD) {
          hold.on = false;
          begin('hand');
        }
        const warm = weather.warm || 0,
          k = smoothstep(0.03, 0.4, warm);
        if (show.on) {
          show.t += dt;
          // the thermometer on the sign takes a moment to believe it
          const step = show.t < 1 ? -1 : show.t < 3.4 ? 0 : Math.min(CLIMB.length - 1, 1 + Math.floor((show.t - 3.4) / 0.5));
          if (step > show.step) {
            show.step = step;
            ctx.marquee.say([CLIMB[step]], step === CLIMB.length - 1 ? 9 : 3);
          }
          if (show.t > 24) ctx.ceremony.end('chinook');
          loop?.set({ gain: 0.9 * k * smoothstep(LAST + 8, LAST - 4, show.t) });
          if (show.t > LAST + 1) end();
        }
        if (k > 0 || !wind.dir.equals(home)) wind.dir.lerpVectors(home, WEST, k).normalize();
        amount.value = clamp(warm * 1.15) * 0.92;
        drops.visible = warm > 0.05 && ctx.camera.position.length() < 13;
        if (warm < 0.2) return;
        const lively = show.on ? 1 : 0.35;
        if ((gust -= dt) < 0) {
          gust = r.range(3.5, 9) / (0.4 + 0.6 * lively);
          wind.gust((ctx.calm ? 0.3 : 0.75) * (0.5 + 0.5 * lively));
          if (r() < 0.7) ctx.audio.play('gust', { at: [r.range(-4, 4), 1.5, -6], gain: 0.3 + 0.35 * lively, rate: r.range(0.75, 0.95) });
        }
        if ((slide -= dt) < 0) {
          slide = r.range(4, 9) / lively;
          letGo(show.on ? 1 : 0.6);
        }
        if ((bough -= dt) < 0) {
          bough = r.range(2.5, 6) / lively;
          shrug(show.on ? 1 : 0.6);
        }
        if ((drip -= dt) < 0) {
          drip = r.range(0.5, 2.2) / (0.3 + 0.7 * lively);
          const [x, y, z] = rimAt(r.range(-1.2, 1.2), 0.1);
          ctx.audio.play('drop', { at: [x, y - 1, z], gain: r.range(0.2, 0.5), rate: r.range(0.9, 1.3) });
        }
      },
      dispose() {
        for (const f of off) f?.();
        loop?.stop();
        drops.removeFromParent();
        drops.geometry.dispose();
        mat.dispose();
      },
    };
  },
};
