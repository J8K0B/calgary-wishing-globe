// The Rockies along the back of the glass: Mount Rundle's long tilted table on the left, the Three Sisters on the right, and between them the pass in which the December
// sun goes down. The shape is pushed up, worn and cut in a worker (peaks/carve.js); this file turns the numbers into meshes and gives the rest of the world the slopes to stand on.
//   peaks/sculpt.js   beds, water, frost      peaks/mesh.js     levels of detail     peaks/grid.js   the grid
//   peaks/carve.js    maps and meshes         peaks/surface.js  rock, snow, light
//
// ctx.systems.rockies: summits (id -> [x, y, z]), peaksAt(x, z), flash({ strength, seconds, from, to }) a light that runs along the range,
// glow { amount, color, low, high } the rose light on the summits (null: as the sun has it; low and high: heights where it begins and where it is full),
// answer(id) what a Sister does when she is greeted.
import { BufferAttribute, BufferGeometry, Mesh, Vector3 } from 'three';
import { GROUND, R_IN, ROCKIES } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { mosaic, squares } from '../../core/mosaic.js';
import { sight } from '../../core/sight.js';
import { clamp, damp, smoothstep } from '../../core/random.js';
import { nextFrame } from '../../core/context.js';
import { landHeight, riverField } from './heightfield.js';
import { NA, NR, colAngle, rowRadius, sampler } from './peaks/grid.js';
import { rockMaterial } from './peaks/surface.js';

/** The carved mountains, from a worker, or in slices on this thread where workers are not allowed. */
function carved() {
  const here = async () => {
    const it = (await import('./peaks/carve.js')).carve();
    let r,
      t = performance.now();
    do {
      r = it.next();
      if (performance.now() - t > 14) {
        await nextFrame();
        t = performance.now();
      }
    } while (!r.done);
    return r.value;
  };
  return new Promise((resolve, reject) => {
    let w;
    try {
      w = new Worker(new URL('./peaks/carve.worker.js', import.meta.url), { type: 'module' });
    } catch {
      resolve(here());
      return;
    }
    w.onmessage = (e) => {
      w.terminate();
      resolve(e.data);
    };
    w.onerror = (e) => {
      e.preventDefault?.();
      w.terminate();
      here().then(resolve, reject);
    };
  });
}
const carving = carved(); // begins as soon as the file has loaded, while other parts are still being fetched
carving.catch(() => {});

/** cut: into how many pieces the glass divides the cut through the rock; 0 for none.
 * Grid points to a mesh that stands on the land: fused with it at the foot, and tucked under the snow field where the mountains run out (nature/lib/sites.js knows by how much). */
async function geometry({ grid, index }, h, terrain, cut) {
  const n = grid.length,
    extra = cut ? (cut + 1) * 4 : 0,
    pos = new Float32Array((n + extra) * 3),
    nor = new Int8Array((n + extra) * 4),
    foot = new Uint8Array((n + extra) * 4),
    over = new Float32Array(n),
    W = NA + 1,
    at = sampler(h),
    N = new Vector3();
  let t0 = performance.now();
  for (let v = 0; v < n; v++) {
    if ((v & 511) === 511 && performance.now() - t0 > 9) {
      await nextFrame();
      t0 = performance.now();
    }
    const j = Math.floor(grid[v] / W),
      i = grid[v] - j * W,
      a = colAngle(i);
    let r = rowRadius(j),
      f = h[grid[v]];
    const lim = Math.sqrt(R_IN * R_IN - (GROUND + Math.max(0, f)) ** 2);
    if (r > lim) {
      // ends on the glass
      r = lim;
      f = at(Math.sin(a) * r, -Math.cos(a) * r);
      r = Math.sqrt(R_IN * R_IN - (GROUND + Math.max(0, f)) ** 2);
    }
    const x = Math.sin(a) * r,
      z = -Math.cos(a) * r;
    let y = GROUND + f,
      fused = 1;
    if (f < 1.65) {
      const land = landHeight(x, z);
      over[v] = f - land;
      fused = smoothstep(0, 0.4, f - land);
      y = terrain.heightAt(x, z) - 0.07 * (1 - smoothstep(-0.02, 0.22, f - land)) - 0.4 * smoothstep(0, -0.15, riverField(x, z));
    } else over[v] = 9;
    pos.set([x, y, z], v * 3);
    if (fused < 1) terrain.normalAt(x, z, N, 0.05);
    else {
      const e = 0.03;
      N.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize();
    }
    nor.set([Math.round(N.x * 127), Math.round(N.y * 127), Math.round(N.z * 127), 0], v * 4);
    foot[v * 4] = Math.round(fused * 255);
  }
  const tri = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t],
      b = index[t + 1],
      c = index[t + 2];
    if (Math.max(over[a], over[b], over[c]) > -0.12) tri.push(a, b, c);
  }
  // Where the glass cuts through the range one looks into it from behind: the beds, one on the other, as they lie inside
  if (cut) {
    const S = cut,
      a0 = -1.46;
    for (let k = 0; k <= S; k++) {
      const a = a0 + (k / S) * -2 * a0,
        sx = Math.sin(a),
        sz = -Math.cos(a);
      let r = R_IN;
      for (let q = 0; q < 6; q++) r = Math.sqrt(R_IN * R_IN - (GROUND + at(sx * r, sz * r)) ** 2);
      const top = GROUND + at(sx * r, sz * r) + 0.012,
        base = GROUND + landHeight(sx * r, sz * r) - 0.25;
      for (let q = 0; q < 4; q++) {
        const v = n + k * 4 + q,
          y = Math.max(base, top) + ((base - Math.max(base, top)) * q) / 3,
          e = Math.sqrt(R_IN * R_IN - y * y);
        pos.set([sx * e, y, sz * e], v * 3);
        nor.set([Math.round(sx * 127), 0, Math.round(sz * 127), 0], v * 4);
        foot.set([0, 255, 0, 0], v * 4);
        if (k && q) tri.push(v - 5, v - 1, v - 4, v - 4, v - 1, v);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setIndex(new BufferAttribute(n + extra < 65536 ? new Uint16Array(tri) : new Uint32Array(tri), 1));
  g.setAttribute('normal', new BufferAttribute(nor, 4, true));
  g.setAttribute('aFoot', new BufferAttribute(foot, 4, true));
  g.computeBoundingSphere();
  return g;
}

/** The three on the right, from the smallest to the tallest. n: which of ROCKIES.peaks; note: what she sings, as a share of the music box's A. */
const SISTERS = [
  {
    id: 'hope',
    n: 6,
    name: 'Hope, the Little Sister',
    meaning: 'The smallest of the Three Sisters above Canmore, and the first one to say hello to.',
    note: 0.75,
  },
  {
    id: 'charity',
    n: 7,
    name: 'Charity, the Middle Sister',
    meaning: 'She stands between the other two and gets along with both.',
    note: 0.9434,
  },
  { id: 'faith', n: 8, name: 'Faith, the Big Sister', meaning: 'The tallest of the three, just over 2,900 metres.', note: 1.1225 },
];

export default {
  id: 'rockies',
  order: 15,
  async init(ctx) {
    const { terrain, scene } = ctx,
      data = await carving,
      { h } = data;
    terrain.setPeaks(sampler(h));
    ctx.works?.field(h);
    await nextFrame();

    // ---- one mesh for the nose, one for the desk, one for the river to mirror
    const mat = rockMaterial(ctx, data),
      u = mat.userData.uniforms;
    const add = async (name, made, layer, tile, cut = 0) => {
      const m = new Mesh(await geometry(made, h, terrain, cut), mat);
      m.name = name;
      m.matrixAutoUpdate = false;
      m.receiveShadow = true;
      if (layer === LAYER.SOLID) m.layers.enable(layer);
      else m.layers.set(layer);
      if (tile) mosaic(m, ctx, squares(m.geometry, tile));
      scene.add(m);
      await nextFrame();
      return m;
    };
    const near = await add('rockies', data.meshes[0], LAYER.SOLID, 1.6, 240),
      far = await add('rockies-far', data.meshes[1], LAYER.SOLID, 2.4, 160),
      mirror = await add('rockies-reflection', data.meshes[2], LAYER.REFLECT);
    near.visible = false;

    // ---- where the summits really are: the highest point of the grid near the place in the layout
    const top = (n) => {
      const { a, r } = ROCKIES.peaks[n];
      let best = [0, -9, 0];
      for (let i = -14; i <= 14; i++)
        for (let j = -14; j <= 14; j++) {
          const b = a + i * 0.004,
            q = r + j * 0.03,
            x = Math.sin(b) * q,
            z = -Math.cos(b) * q,
            y = terrain.heightAt(x, z);
          if (y > best[1]) best = [x, y, z];
        }
      return best;
    };
    const summits = { rundle: top(2) };
    for (const s of SISTERS) summits[s.id] = top(s.n);
    {
      const { a } = ROCKIES.pass,
        x = Math.sin(a) * 8.6,
        z = -Math.cos(a) * 8.6;
      summits.pass = [x, terrain.heightAt(x, z), z];
    }

    // ---- light on the stone
    const glow = { amount: null, color: null, low: null, high: null },
      run = { t: 0, seconds: 0, strength: 0, from: 0, to: 0, done: null },
      lit = [0, 0, 0],
      want = [0, 0, 0];
    ctx.sky.alpenglow = (k) => (glow.amount = k);
    let alt = 90;
    /** In the morning the summits have the sun long before the city: first the tips, pink, then lower and lower and more like gold. In the evening it goes down behind them, and there is only a breath of it. */
    const rose = (dt) => {
      const now = ctx.sky.sunAlt ?? 30,
        dawn = (ctx.sky.hour ?? 12) < 12,
        jump = Math.abs(now - alt) > 2,
        R = u.uRose.value,
        k = glow.amount ?? (dawn ? 1 : 0.3) * smoothstep(-6.5, -2.5, now) * smoothstep(9, 3.5, now) * (1 - (ctx.weather?.mix?.gloom ?? 0)),
        down = smoothstep(-2.5, 5, now),
        gold = smoothstep(-0.5, 5.5, now);
      alt = now;
      R.w = jump ? clamp(k) : damp(R.w, clamp(k), 3, dt);
      if (glow.color) R.set(...glow.color, R.w);
      else R.set(1.8, 0.46 + 0.5 * gold, 0.42 + 0.04 * gold, R.w);
      u.uRoseFrom.value.set(glow.low ?? 2.7 - 2.6 * down, glow.high ?? 4.4 - 3 * down);
    };
    /** A band of evening light runs along the range, from one angle to another (0 straight behind the Dome, growing to the right). Resolves when it has passed. */
    const flash = ({ strength = 1, seconds = 3.5, from = -1.3, to = 1.3 } = {}) =>
      new Promise((done) => {
        run.done?.();
        Object.assign(run, {
          t: 0,
          seconds: ctx.calm ? seconds * 1.6 : seconds,
          strength: ctx.calm ? strength * 0.6 : strength,
          from: from * ROCKIES.crest,
          to: to * ROCKIES.crest,
          done,
        });
      });

    /** The wind takes snow off a ridge: not one puff but a banner, let go of bit by bit. */
    const banners = [];
    const banner = (at, long = 0.5) => {
      const n = ctx.calm ? 2 : 6;
      for (let i = 0; i < n; i++) banners.push({ at, t: (i / n) * 1.5, far: (i / n) * long, i });
    };
    const blow = (dt) => {
      const w = ctx.u.uWind.value,
        l = Math.hypot(w.x, w.z) || 1,
        x = l > 0.02 ? w.x / l : 0.8,
        z = l > 0.02 ? w.z / l : 0.6;
      for (let k = banners.length - 1; k >= 0; k--) {
        const b = banners[k];
        if ((b.t -= dt) > 0) continue;
        ctx.snow.burst({
          at: [b.at[0] + x * b.far, b.at[1] + 0.04 + 0.12 * b.far, b.at[2] + z * b.far],
          power: 0.16 + 0.05 * (b.i % 2),
          radius: 0.22 + 0.5 * b.far,
        });
        banners.splice(k, 1);
      }
    };

    // ---- the Three Sisters
    let order = 0,
      last = -99;
    const greet = (k, sure = false) => {
      const s = SISTERS[k],
        at = summits[s.id],
        now = ctx.engine.time;
      if (now - last > 40) order = 0;
      last = now;
      // a plume of snow leaves the summit with the wind, and she sings one note
      banner(at);
      ctx.audio.play('gust', { at, gain: 0.35, caption: '' });
      ctx.audio.play('musicbox.note', { at, rate: s.note, gain: 0.8 });
      want[k] = 1;
      order = k === order ? order + 1 : k === 0 ? 1 : 0;
      if (order < 3 && !sure) return;
      order = 0;
      ctx.audio.play('musicbox.note', { at, rate: 1.4983, gain: 0.7, delay: 0.5 });
      flash({ strength: 1.15, seconds: 4.5, from: 0.42, to: 1.12 });
      want.fill(1.4);
      ctx.discover('three-sisters');
    };
    const touches = SISTERS.map((s, k) =>
      ctx.touch.add({
        id: s.id,
        name: s.name,
        meaning: s.meaning,
        at: summits[s.id],
        r: 0.3,
        order: 61 + k,
        focus: { dist: 5.2, az: -0.42, el: 0.12 },
        act: () => greet(k),
      }),
    );
    const at = [-0.63, 8.0];
    touches.push(
      ctx.touch.add({
        id: 'rockies',
        name: 'The Rockies',
        meaning: 'An hour west of the city, and in every photograph of it.',
        at: [Math.sin(at[0]) * at[1], terrain.heightAt(Math.sin(at[0]) * at[1], -Math.cos(at[0]) * at[1]), -Math.cos(at[0]) * at[1]],
        r: 0.8,
        order: 60,
        focus: { dist: 7, az: 0.5, el: 0.25 },
        act: () => {
          // the wind lifts snow off Rundle's long edge
          ctx.audio.play('gust', { at: summits.rundle, gain: 0.6 });
          for (const a of ctx.calm ? [-0.66] : [-0.63, -0.74, -0.85]) {
            const x = Math.sin(a) * 8.3,
              z = -Math.cos(a) * 8.3;
            banner([x, terrain.heightAt(x, z), z], 0.35);
          }
        },
      }),
    );
    ctx.eggs.define('three-sisters', async () => {
      const here = ctx.walk?.leg;
      await ctx.rig.flyTo({ at: summits.charity, dist: 5.6, az: -0.42, el: 0.12, seconds: 3.5 });
      if (ctx.walk?.leg !== here) return;
      for (let k = 0; k < 3; k++) {
        greet(k, k === 2);
        await new Promise((r) => setTimeout(r, 1100));
      }
    });

    // ---- how near is the visitor to the walls
    const feelers = [];
    for (const r of [7.2, 8.1])
      for (let i = 0; i <= 12; i++) {
        const a = -1.25 + (i / 12) * 2.5,
          x = Math.sin(a) * r,
          z = -Math.cos(a) * r;
        feelers.push(new Vector3(x, terrain.heightAt(x, z), z));
      }
    return {
      summits,
      uniforms: u,
      flash,
      glow,
      answer: (id) => greet(SISTERS.findIndex((s) => s.id === id)),
      peaksAt: (x, z) => terrain.peaksAt(x, z),
      update(dt) {
        const c = ctx.camera.position,
          s = sight(ctx),
          more = near.visible ? 1.1 : 1;
        let seen = 1e9;
        for (const p of feelers) {
          const e = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2;
          if (e < seen && s.sees(p, 1.4)) seen = e;
        }
        seen = Math.sqrt(seen);
        near.visible = seen < 8.5 * ctx.quality.s.lodBias * more && s.blur(Math.max(0, seen - 0.5), seen + 1) < 0.02 * more;
        far.visible = !near.visible; // out of focus the plain one looks the same

        rose(dt);
        if (banners.length) blow(dt);
        for (let i = 0; i < 3; i++) {
          lit[i] = damp(lit[i], want[i], want[i] > lit[i] ? 3.5 : 0.7, dt);
          if (lit[i] > want[i] * 0.94) want[i] = 0;
        }
        u.uSisters.value.set(lit[0], lit[1], lit[2]).multiplyScalar(0.55);
        if (run.strength) {
          run.t += dt / run.seconds;
          const q = Math.min(1, run.t);
          u.uRun3.value.set(
            run.from + (run.to - run.from) * (q * q * (3 - 2 * q)),
            1.1,
            run.strength * smoothstep(0, 0.12, q) * smoothstep(1, 0.82, q),
            0,
          );
          if (q >= 1) {
            run.strength = 0;
            u.uRun3.value.z = 0;
            run.done?.();
            run.done = null;
          }
        }
      },
      dispose() {
        for (const t of touches) ctx.touch.remove(t);
        for (const m of [near, far, mirror]) {
          m.geometry.dispose();
          m.removeFromParent();
        }
        for (const t of mat.userData.textures) t.dispose();
        mat.dispose();
      },
    };
  },
};
