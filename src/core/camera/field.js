import { Matrix4, Vector3 } from 'three';
import { WATER, R_IN } from '../layout.js';
import { LAYER } from '../layers.js';
import { fill, H, N, X0, LOW, CAP, STEP } from './fieldwork.js';

// What is solid, for the camera: a distance field in three dimensions. Every cell of a grid knows how far it is to the nearest
// thing that stands still, so the camera can go through the arches of the plaza, along the Peace Bridge and under a canopy, slide along a
// wall instead of stopping at it, and look along a ray without asking the GPU.
//
// The grid is filled from what is really drawn: the merged static geometry, instanced trees, and the simple colliders. The land
// itself is not in it; that is a height, kept beside it on its own grid. Built by a worker (fieldwork.js) once the world is there.
// Until then the top-down plan stands in, and everything on it counts as solid down to the ground.
// a slow machine draws a frame a second: nobody waits for that
const rest = () =>
  new Promise((r) => {
    const seen = typeof requestAnimationFrame === 'function' && !document.hidden,
      t = setTimeout(r, seen ? 40 : 4);
    if (seen)
      requestAnimationFrame(() => {
        clearTimeout(t);
        r();
      });
  });

/** Have it done by a worker. */
const elsewhere = (work) =>
  new Promise((yes, no) => {
    const w = new Worker(new URL('./field.worker.js', import.meta.url), { type: 'module' }),
      end = (f) => (e) => {
        w.terminate();
        f(e);
      };
    w.onmessage = end((e) => yes(e.data));
    w.onerror = end(no);
    w.postMessage(work);
  });

const _m = new Matrix4(),
  _p = new Vector3();

export class Field {
  constructor(ctx, { slice = 5 } = {}) {
    this.ctx = ctx;
    this.slice = slice;
    this.ready = false;
    this.ms = 0;
    this.land = null;
    this.cells = null;
    this.ny = 0;
    this.top = 5;
    this.job = 0;
    this.wait = []; // above `top` there is nothing
  }
  /** Resolves once the grid can be trusted (or cannot be had). */
  whenReady(patience = 8000) {
    return this.ready
      ? Promise.resolve()
      : new Promise((r) => {
          this.wait.push(r);
          setTimeout(r, patience);
        });
  }

  /** Fill the grid. Call again when the world has changed for good; the old picture stays in use until the new one is complete. */
  async build() {
    const job = ++this.job;
    let mark = performance.now(),
      busy = 0;
    const pause = async () => {
      busy += performance.now() - mark;
      await rest();
      mark = performance.now();
      return job !== this.job;
    };
    const late = () => performance.now() - mark > this.slice;

    // the land
    const { terrain } = this.ctx,
      M = N + 1,
      land = new Float32Array(M * M);
    for (let j = 0; j < M; j++) {
      const z = X0 + j * H;
      for (let i = 0; i < M; i++) {
        const x = X0 + i * H;
        land[j * M + i] = x * x + z * z > 100 ? WATER : Math.max(WATER, terrain.heightAt(x, z));
      }
      if (late() && (await pause())) return;
    }

    // what stands on it
    const work = {
      soups: this.#gather(),
      solids: this.ctx.colliders.list
        .filter((c) => !c.moves)
        .map(({ type, at, r, h0, h1, size, h }) => ({ type, at: [...at], r, h0, h1, size, h })),
      gaps: this.ctx.colliders.gaps.map(({ at, size, h }) => ({ at: [...at], size: [...size], h })),
      land,
    };
    busy += performance.now() - mark;
    let done = null;
    if (typeof Worker === 'function') done = await elsewhere(work).catch(() => null); // no worker, or it failed: then here, a little at a time
    if (!done) {
      mark = performance.now();
      done = await fill(work, late, pause);
      busy += performance.now() - mark;
    }
    if (!done || job !== this.job) return;
    Object.assign(this, {
      land,
      cells: done.cells,
      ny: done.ny,
      top: LOW + done.ny * H + CAP,
      ready: true,
      ms: busy,
      away: done.ms ?? 0,
      shut: done.shut,
      soups: work.soups.length,
    });
    for (const f of this.wait.splice(0)) f();
  }

  /** Triangle lists of everything that catches the view from above, except the land itself. */
  #gather() {
    const out = [],
      { scene, stage } = this.ctx;
    scene.updateMatrixWorld?.();
    scene.traverse?.((m) => {
      if (!m.isMesh || m.isSkinnedMesh || !m.layers.isEnabled(LAYER.SOLID) || m.userData.soft) return;
      const g = m.geometry,
        p = g?.attributes?.position;
      if (!p || p.isInterleavedBufferAttribute) return;
      const idx = g.index?.array ?? Uint32Array.from({ length: p.count }, (_, i) => i),
        many = m.isInstancedMesh;
      if (!many && m !== stage?.proxy && this.#isLand(p, m.matrixWorld)) return;
      const one =
        many || m.matrixWorld.determinant() !== 1 || m.matrixWorld.elements[12] || m.matrixWorld.elements[13] || m.matrixWorld.elements[14]
          ? m.matrixWorld.clone()
          : null;
      let top = LOW;
      g.boundingBox || g.computeBoundingBox();
      if (many)
        for (let i = 0; i < m.count; i++) {
          _m.fromArray(m.instanceMatrix.array, i * 16).premultiply(one);
          top = Math.max(top, _p.set(0, g.boundingBox.max.y, 0).applyMatrix4(_m).y);
        }
      else top = one ? _p.set(0, g.boundingBox.max.y, 0).applyMatrix4(one).y : g.boundingBox.max.y;
      out.push({
        pos: p.array,
        idx,
        count: many ? m.count : 1,
        matrices: many ? m.instanceMatrix.array : null,
        one: one?.elements ?? null,
        top,
      });
    });
    return out;
  }
  /** The mountain and the ground lie exactly on the terrain; nothing else does. */
  #isLand(p, matrix) {
    let on = 0,
      seen = 0;
    for (let n = 0; n < 60; n++) {
      _p.fromBufferAttribute(p, Math.floor((n / 60) * p.count)).applyMatrix4(matrix);
      if (_p.x * _p.x + _p.z * _p.z > 60) continue;
      seen++;
      if (Math.abs(_p.y - this.ctx.terrain.heightAt(_p.x, _p.z)) < 0.12) on++;
    }
    return seen > 10 && on > seen * 0.8;
  }
  /** Height of the land or the water. */
  ground(x, z) {
    if (!this.land) return Math.max(WATER, this.ctx.terrain.heightAt(x, z));
    const u = (x - X0) / H,
      v = (z - X0) / H,
      i = u < 0 ? 0 : u > N - 1 ? N - 1 : u | 0,
      j = v < 0 ? 0 : v > N - 1 ? N - 1 : v | 0;
    const a = u - i,
      b = v - j,
      M = N + 1,
      o = j * M + i,
      L = this.land;
    return (L[o] * (1 - a) + L[o + 1] * a) * (1 - b) + (L[o + M] * (1 - a) + L[o + M + 1] * a) * b;
  }
  /** Distance to the nearest thing that stands on the land, at most 2. */
  things(x, y, z) {
    if (!this.cells) {
      const t = this.ctx.topdown?.heightAt(x, z) ?? -5;
      return t < this.ground(x, z) + 0.12 ? CAP : Math.max(0, Math.min(CAP, y - t));
    }
    const u = (x - X0) / H - 0.5,
      w = (y - LOW) / H - 0.5,
      v = (z - X0) / H - 0.5;
    if (u < 0 || v < 0 || u >= N - 1 || v >= N - 1) return CAP;
    const over = w - (this.ny - 1.001),
      k = w < 0 ? 0 : over > 0 ? this.ny - 2 : w | 0,
      c = w < 0 ? 0 : over > 0 ? 1 : w - k;
    const i = u | 0,
      j = v | 0,
      a = u - i,
      b = v - j,
      L = N * N,
      o = k * L + j * N + i,
      d = this.cells;
    const lo = (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + N] * (1 - a) + d[o + N + 1] * a) * b;
    const hi = (d[o + L] * (1 - a) + d[o + L + 1] * a) * (1 - b) + (d[o + L + N] * (1 - a) + d[o + L + N + 1] * a) * b;
    const s = (lo * (1 - c) + hi * c) * STEP;
    return over > 0 ? Math.min(CAP, Math.hypot(s, over * H)) : s;
  }
  /** Distance to the nearest solid thing, the land included. */
  clear(x, y, z) {
    const g = (y - this.ground(x, z)) * 0.78,
      t = y > this.top ? CAP : this.things(x, y, z);
    return g < t ? g : t;
  }
  /** Which way leads out. */
  way(p, out) {
    const e = 0.1,
      { x, y, z } = p;
    out.set(
      this.clear(x + e, y, z) - this.clear(x - e, y, z),
      this.clear(x, y + e, z) - this.clear(x, y - e, z),
      this.clear(x, y, z + e) - this.clear(x, y, z - e),
    );
    return out.lengthSq() > 1e-8 ? out.normalize() : out.set(0, 1, 0);
  }
  /** Distance along the unit ray (o, d) to the first solid thing, or Infinity. */
  march(o, d, from = 0, to = 30) {
    let t = from;
    for (let i = 0; i < 120 && t < to; i++) {
      const x = o.x + d.x * t,
        y = o.y + d.y * t,
        z = o.z + d.z * t;
      // not yet in; out through the glass
      if (x * x + y * y + z * z > R_IN * R_IN) {
        if (d.x * x + d.y * y + d.z * z <= 0) {
          t += 0.2;
          continue;
        }
        if (t > 0.5) return Infinity;
      }
      const g = y - this.ground(x, z);
      if (g < 0.012) return t;
      const s = y > this.top ? CAP : this.things(x, y, z);
      if (s < 0.068) return t;
      t += Math.max(0.03, Math.min(g * 0.78, s * 0.96));
    }
    return Infinity;
  }
}
