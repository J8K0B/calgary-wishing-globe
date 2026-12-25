import { clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { AT } from './hours.js';

// What the clouds of the day are like. They are painted by the sky itself (clouds.glsl.js, dome.js); here are only their amounts, their colours and their drift.
// The weather says how much there is of each kind, the day where it lies: no two days have the same sky, and everybody sees the same one.
//
// The roof of a chinook grows from overhead toward the mountains and stops short of them: EDGE is how high over the land its edge then stands behind the Dome.
const EDGE = 1 / Math.tan((40 * Math.PI) / 180),
  AWAY = -2.6; // the edge has not come over the city yet

export default {
  id: 'clouds',
  order: 41,
  init(ctx) {
    const S = ctx.sky.uniforms;
    if (!S) return {}; // no sky, no clouds
    const cloud = S.uCloud.value,
      run = S.uCloudRun.value,
      lens = S.uLens.value,
      roof = S.uRoof.value;
    const lay = () => {
      const r = ctx.clock.daily('clouds');
      run.set(r() * 30, r() * 30, r() * 30, 3 + r() * 40);
      const left = r() < 0.5; //  over the shoulder of Mount Rundle, or between the pass and the Three Sisters
      lens.set((left ? -0.3 : 0.36) + 0.12 * (r() - 0.5), 0.55 + 0.07 * r(), 0.3 + 0.1 * r(), left ? -1 : 1);
    };
    const want = (dt) => {
      const m = ctx.weather.mix,
        dark = ctx.sky.dark || 0;
      const to = (k, v) => (cloud[k] = dt > 1 ? v : damp(cloud[k], v, 0.5, dt)),
        clear = 1 - clamp(roof.y);
      to('x', (m?.clouds ?? 0.5) * lerp(1, 0.62, dark) * clear);
      to('y', (m?.rows ?? 0.3) * clear);
      to('z', clamp((m?.gloom ?? 0) / 0.62));
      to('w', (m?.lens ?? 0) * clear);
      const a = m?.arch ?? 0,
        e = 1 - (1 - a) ** 2.4;
      roof.x = lerp(AWAY, EDGE, e);
      roof.y = clamp(a * 9);
      roof.z = lerp(2.9, 1.35, smoothstep(9, 0, ctx.sky.sunAlt ?? 10)); // a low sun looks far in under it
    };
    const tint = () => {
      const V = ctx.sky.palette?.v;
      if (!V) return;
      const m = 1 + 0.5 * (ctx.sky.moonlight || 0),
        g = ctx.weather.mix?.gloom || 0;
      S.uCloudLit.value.fromArray(V, AT.cloudLit).multiplyScalar(m * (1 - 0.22 * g));
      S.uCloudDim.value.fromArray(V, AT.cloudShade).multiplyScalar(m * (1 - 0.1 * g));
      S.uRoofLow.value.fromArray(V, AT.roofLow).multiplyScalar(m);
      S.uRoofLit.value.fromArray(V, AT.roofLit).multiplyScalar(m);
    };
    lay();
    want(9);
    tint();
    const off = ctx.bus.on('day', lay);
    return {
      update(dt) {
        const w = dt * (ctx.calm ? 0.4 : 1) * (0.6 + 0.6 * ctx.wind.strength);
        run.x += 0.0065 * w;
        run.y -= 0.0045 * w;
        run.z += 0.016 * w;
        want(dt);
        tint();
      },
      dispose() {
        off?.();
      },
    };
  },
};
