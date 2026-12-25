import { DataTexture, RGBAFormat, HalfFloatType, LinearFilter, ClampToEdgeWrapping, DataUtils } from 'three';
import { col } from './palette.js';

// Dozens of lanterns would be far too expensive as real lights. Instead each one is painted
// into a 128 x 128 plan of the ground (rgb: light, a: mean lamp height) that every material
// reads. Level and flicker come from uLamp. Four `glow` slots cover moving magical lights.
//
//   ctx.lights.add({ at: [x, y, z], color: 'amber', power: 1, radius: 1.4 });   // world space
//   const g = ctx.lights.glow(); g.set(x, y, z, radius, r, g, b);  g.off();
const N = 128,
  HALF = 9.6;
export class Lights {
  constructor(u) {
    this.u = u;
    this.list = [];
    this.dirty = true;
    this.tex = new DataTexture(new Uint16Array(N * N * 4), N, N, RGBAFormat, HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = LinearFilter;
    this.tex.wrapS = this.tex.wrapT = ClampToEdgeWrapping;
    u.uLightMap.value = this.tex;
    this.used = [false, false, false, false];
  }
  add({ at, color = 'amber', power = 1, radius = 1.4 }) {
    const l = { at: [...at], color, power, radius, on: true };
    this.list.push(l);
    this.dirty = true;
    return {
      set: (o) => {
        Object.assign(l, o);
        this.dirty = true;
      },
      remove: () => {
        this.list = this.list.filter((x) => x !== l);
        this.dirty = true;
      },
    };
  }
  /** Borrow one of four moving point glows. Returns null if all are taken. */
  glow() {
    const i = this.used.indexOf(false);
    if (i < 0) return null;
    this.used[i] = true;
    const p = this.u.uGlowPos.value[i],
      c = this.u.uGlowCol.value[i];
    return {
      set: (x, y, z, r, cr, cg, cb) => {
        p.set(x, y, z, r);
        c.set(cr, cg, cb);
      },
      off: () => {
        p.w = 0;
        c.set(0, 0, 0);
        this.used[i] = false;
      },
    };
  }
  /** Called by the engine each frame; repaints only when lamps changed. */
  update() {
    if (!this.dirty) return;
    this.dirty = false;
    const acc = new Float32Array(N * N * 4);
    for (const l of this.list) {
      if (!l.on || l.power <= 0) continue;
      const c = col(l.color),
        [x, y, z] = l.at,
        r = l.radius;
      const i0 = Math.max(0, Math.floor(((x - r) / (2 * HALF) + 0.5) * N)),
        i1 = Math.min(N - 1, Math.ceil(((x + r) / (2 * HALF) + 0.5) * N));
      const j0 = Math.max(0, Math.floor(((z - r) / (2 * HALF) + 0.5) * N)),
        j1 = Math.min(N - 1, Math.ceil(((z + r) / (2 * HALF) + 0.5) * N));
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++) {
          const dx = ((i + 0.5) / N - 0.5) * 2 * HALF - x,
            dz = ((j + 0.5) / N - 0.5) * 2 * HALF - z;
          const d2 = (dx * dx + dz * dz) / (r * r);
          if (d2 >= 1) continue;
          const w = (l.power * (1 - d2) * (1 - d2)) / (1 + d2 * 6);
          const k = (j * N + i) * 4;
          acc[k] += c.r * w;
          acc[k + 1] += c.g * w;
          acc[k + 2] += c.b * w;
          acc[k + 3] += y * w;
          acc._w ??= new Float32Array(N * N);
          acc._w[j * N + i] += w;
        }
    }
    const out = this.tex.image.data,
      W = acc._w;
    for (let i = 0; i < N * N; i++) {
      for (let c = 0; c < 3; c++) out[i * 4 + c] = DataUtils.toHalfFloat(acc[i * 4 + c]);
      out[i * 4 + 3] = DataUtils.toHalfFloat(W && W[i] > 1e-6 ? acc[i * 4 + 3] / W[i] : -3.0);
    }
    this.tex.needsUpdate = true;
  }
}
