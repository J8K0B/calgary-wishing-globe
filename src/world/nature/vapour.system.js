import { InstancedMesh, IcosahedronGeometry, ShaderMaterial, DynamicDrawUsage, Vector2, Vector3, Vector4, NormalBlending } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { extend } from '../../core/services.js';
import { col } from '../../core/palette.js';
import { clamp, lerp, smoothstep } from '../../core/random.js';
import { front, sight } from '../../core/sight.js';
import { VERT, FRAG } from './vapour.glsl.js';

// Smoke and steam, made the way a model-maker makes them: small lumps of teased cotton wool. One draw call for all of them, and one more for those close by.
//
//   const h = ctx.vapour.plume({ at, rise = 1, size = .08, rate = 1, color = 'canvas', opacity = .5, spread = .3, area = 0 }); // area: radius of the surface it rises from
//       h.set({ rate: 2 });  h.stop();              // what is in the air drifts on and fades
//   ctx.vapour.puff({ at, count = 10, size = .1, spread = .3, color = 'canvas', seconds = 1.6 });
//   ctx.vapour.part({ at, r, amount, seconds })     // open a window in the steam for a while
//
// The shader moves every lump from its birth: when, where, how large, how far it may rise. Those sixteen numbers travel in the
// instance matrix. The current that carries them is summed up here once a frame, so a lump keeps what it has drifted when the
// wind turns. The processor only knows roughly where each lump is, which is enough to draw them from far to near, and to leave out
// those that cannot be in the picture.
const MOST = 420,
  F = 16;
const DRIFT = 0.42; //  smoke in water goes with the current, but slowly
const STEADY = 340; //  plumes leave the rest of the room to puffs
const NEAREST = 160; // of these the finer ball

export default {
  id: 'vapour',
  order: 40,
  init(ctx) {
    const { u, scene } = ctx;
    const lumps = new Float32Array(MOST * F),
      order = new Uint16Array(MOST),
      key = new Float32Array(MOST),
      free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
    let alive = 0,
      now = 0;
    const plumes = new Set(),
      drift = new Vector2(),
      part = new Vector4(0, -99, 0, 0.001),
      opening = { now: 0, to: 0, left: 0 };

    // two balls: a finer one for what is close, a plain one for the rest. Shared corners, so there are few of them to move.
    const ball = (detail) => {
      const raw = new IcosahedronGeometry(1, detail);
      raw.deleteAttribute('uv');
      raw.deleteAttribute('normal');
      const geo = mergeVertices(raw, 1e-4);
      raw.dispose();
      return geo;
    };
    const plain = ball(1),
      fine = ball(2);
    const own = { uDrift: { value: drift }, uPart: { value: part }, uParted: { value: 0 }, uCalm: { value: 1 } };
    const mat = new ShaderMaterial({
      name: 'vapour',
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { ...u, ...own },
      transparent: true,
      premultipliedAlpha: true,
      blending: NormalBlending,
      depthWrite: false,
    });
    const cloud = (geo, name, most) => {
      const m = new InstancedMesh(geo, mat, most);
      m.name = name;
      m.frustumCulled = m.matrixAutoUpdate = m.visible = false;
      m.renderOrder = 12;
      m.count = 0;
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      scene.add(m);
      return m;
    };
    const mesh = cloud(plain, 'vapour', MOST),
      close = cloud(fine, 'vapour:near', NEAREST),
      far = new Uint16Array(MOST),
      left = new Uint16Array(MOST),
      where = new Vector3(),
      first = front(mesh, ctx),
      nearest = front(close, ctx);

    /** A new lump. born may lie in the past. kind > 0: rises in a plume, < 0: thrown out by a puff; its size is the spread. */
    function lump(x, y, z, born, life, s0, s1, rise, c, opacity, spread) {
      // rather than fail, a puff takes the place of the farthest lump
      if (!free.length) {
        if (spread > 0) return;
        free.push(order[0]);
        order.copyWithin(0, 1, alive--);
      }
      const i = free.pop(),
        o = i * F;
      lumps[o] = x;
      lumps[o + 1] = y;
      lumps[o + 2] = z;
      lumps[o + 3] = born;
      lumps[o + 4] = life;
      lumps[o + 5] = s0;
      lumps[o + 6] = s1;
      lumps[o + 7] = rise;
      lumps[o + 8] = c.r;
      lumps[o + 9] = c.g;
      lumps[o + 10] = c.b;
      lumps[o + 11] = opacity;
      // one born in the past has drifted already
      const w = u.uWind.value,
        k = (now - born) * w.w * DRIFT;
      lumps[o + 12] = drift.x - w.x * k;
      lumps[o + 13] = drift.y - w.z * k;
      lumps[o + 14] = Math.random();
      lumps[o + 15] = spread;
      order[alive++] = i;
    }
    const at3 = (at) => (at.isVector3 ? [at.x, at.y, at.z] : at);

    class Plume {
      constructor(o) {
        Object.assign(this, { rise: 1, size: 0.08, rate: 1, color: 'canvas', opacity: 0.5, spread: 0.3, area: 0, on: true, wait: 0 });
        this.set(o);
        this.fill();
      }
      set(o = {}) {
        Object.assign(this, o);
        if (o.at) this.at = [...at3(o.at)];
        this.tint = col(this.color);
        this.life = 7 * Math.pow(Math.max(0.05, this.rise), 0.42) * (ctx.calm ? 1.35 : 1);
        return this;
      }
      get every() {
        return 1 / (2.5 * Math.max(0.01, this.rate) * this.share);
      }
      /** From far away fewer lumps, each a little larger, look the same. */
      get share() {
        const p = ctx.camera.position,
          d = Math.hypot(p.x - this.at[0], p.y - this.at[1], p.z - this.at[2]);
        return lerp(1, 0.6, smoothstep(6, 26, d));
      }
      emit(born) {
        const r = Math.random,
          a = r() * 6.2832,
          j = this.size * 0.55 * r() + this.area * Math.sqrt(r()),
          big = 1.5 - 0.5 * this.share;
        lump(
          this.at[0] + Math.sin(a) * j,
          this.at[1] + (r() - 0.5) * this.size * 0.2,
          this.at[2] + Math.cos(a) * j,
          born,
          this.life * lerp(0.75, 1.2, r()),
          this.size * lerp(0.6, 0.85, r()) * big,
          this.size * lerp(1.9, 3.1, r()) * big,
          this.rise * lerp(0.75, 1.15, r()),
          this.tint,
          this.opacity * lerp(0.7, 1.1, r()),
          this.spread,
        );
      }
      fill() {
        for (let a = this.life; a > 0; a -= this.every) if (alive < STEADY) this.emit(now - a);
      }
      step(dt) {
        if (!this.on || this.rate <= 0) return;
        this.wait -= dt;
        let n = 0;
        while (this.wait <= 0 && n++ < 4) {
          if (alive < STEADY) this.emit(now + this.wait);
          this.wait += this.every * lerp(0.7, 1.3, Math.random());
        }
        if (this.wait < 0) this.wait = 0;
      }
      stop() {
        this.on = false;
        plumes.delete(this);
      }
    }

    extend(ctx.vapour, {
      plume(o) {
        const p = new Plume(o);
        plumes.add(p);
        return p;
      },
      puff({ at, count = 10, size = 0.1, spread = 0.3, color = 'canvas', seconds = 1.6, opacity = 0.8 } = {}) {
        if (!at) return;
        const [x, y, z] = at3(at),
          c = col(color),
          n = Math.min(60, Math.round(count)),
          r = Math.random;
        for (let i = 0; i < n; i++) {
          const j = size * 0.35;
          lump(
            x + (r() - 0.5) * j,
            y + (r() - 0.5) * j,
            z + (r() - 0.5) * j,
            now - r() * 0.06,
            seconds * lerp(0.65, 1.15, r()) * (ctx.calm ? 1.3 : 1),
            size * lerp(0.45, 0.75, r()),
            size * lerp(1.0, 1.75, r()),
            spread * lerp(0.1, 0.6, r()),
            c,
            opacity * lerp(0.75, 1.1, r()),
            -spread * lerp(0.5, 1, r()),
          );
        }
      },
      /** The steam stands aside round a point. amount 0..1; it closes again after `seconds`. */
      part({ at, r = 0.3, amount = 1, seconds = 4 }) {
        const [x, y, z] = at3(at);
        part.set(x, y, z, r);
        opening.to = clamp(amount);
        opening.left = seconds;
      },
      get count() {
        return alive;
      },
    });

    /** Forget the spent lumps, then sort the others from far to near. From one frame to the next hardly any change places. Those in the picture come first, the nearest of them as finer balls. */
    function arrange() {
      const c = ctx.camera.position,
        s = sight(ctx);
      let n = 0;
      for (let i = 0; i < alive; i++) {
        const id = order[i],
          o = id * F,
          q = (now - lumps[o + 3]) / lumps[o + 4];
        if (q >= 1) {
          free.push(id);
          continue;
        }
        const s = Math.max(0, q),
          up = 1 - (1 - s) ** 1.3,
          k = 0.2 + 0.8 * s;
        const x = lumps[o] + (drift.x - lumps[o + 12]) * k - c.x,
          y = lumps[o + 1] + lumps[o + 7] * up - c.y,
          z = lumps[o + 2] + (drift.y - lumps[o + 13]) * k - c.z;
        key[id] = x * x + y * y + z * z;
        let j = n++;
        while (j > 0 && key[order[j - 1]] < key[id]) {
          order[j] = order[j - 1];
          j--;
        }
        order[j] = id;
      }
      alive = n;
      let a = 0,
        b = 0,
        e = 0; // the plain ones in the picture, all others, the fine ones
      for (let i = 0; i < n; i++) {
        const id = order[i],
          o = id * F,
          t = clamp((now - lumps[o + 3]) / lumps[o + 4]),
          up = 1 - (1 - t) ** 1.3,
          k = 0.2 + 0.8 * t,
          wide = lumps[o + 15],
          high = lumps[o + 7] * up;
        where.set(lumps[o] + (drift.x - lumps[o + 12]) * k, lumps[o + 1] + high, lumps[o + 2] + (drift.y - lumps[o + 13]) * k);
        if (!s.sees(where, 1.6 * lerp(lumps[o + 5], lumps[o + 6], 1 - (1 - t) ** 2) + (wide < 0 ? -wide : wide * high) * 1.2 + 0.08))
          left[b++] = id; // how far it may have strayed: see vapour.glsl.js
        else if (key[id] < 6 && e < NEAREST && s.blur(Math.sqrt(key[id])) < 0.015) {
          lay(close, e++, o);
          left[b++] = id;
        } else far[a++] = id;
      }
      for (let i = 0; i < a; i++) lay(mesh, i, far[i] * F);
      for (let i = 0; i < b; i++) lay(mesh, a + i, left[i] * F);
      send(mesh, n);
      send(close, e);
      first(a, n);
      nearest(e, 0); // any other picture gets all of them as plain ones, and none twice
    }
    const lay = (m, i, o) => {
      const to = m.instanceMatrix.array;
      i *= F;
      for (let j = 0; j < F; j++) to[i + j] = lumps[o + j];
    };
    const send = (m, n) => {
      const a = m.instanceMatrix;
      m.visible = n > 0;
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * F);
      a.needsUpdate = n > 0;
    };

    return {
      mesh,
      get plumes() {
        return plumes;
      },
      update(dt, t) {
        now = t;
        const w = u.uWind.value;
        drift.x += w.x * w.w * DRIFT * dt;
        drift.y += w.z * w.w * DRIFT * dt;
        own.uCalm.value = ctx.calm ? 0.5 : 1;
        opening.left -= dt;
        if (opening.left <= 0) opening.to = 0;
        own.uParted.value = opening.now += (opening.to - opening.now) * (1 - Math.exp(-dt * 1.8));
        for (const p of plumes) p.step(dt);
      },
      prepass: arrange,
      dispose() {
        for (const m of [mesh, close]) {
          m.removeFromParent();
          m.dispose();
        }
        plain.dispose();
        fine.dispose();
        mat.dispose();
      },
    };
  },
};
