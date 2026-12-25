import { Vector3 } from 'three';
import { GROUND, R_IN } from '../../../core/layout.js';
import { riverField } from '../../land/heightfield.js';

// Where a sheep can walk, and how to get there. A coarse grid whose cells are judged the first time anybody asks,
// A* over it, then the corners are pulled straight so nobody walks like a chess piece.
const CELL = 0.17,
  HALF = 9.3,
  N = Math.ceil((2 * HALF) / CELL),
  PAD = 0.15;
const D8 = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.414],
  [1, -1, 1.414],
  [-1, 1, 1.414],
  [-1, -1, 1.414],
];

export class Paths {
  constructor(ctx) {
    this.ctx = ctx;
    this.v = new Vector3();
    this.extra = [];
    this.reset();
  }
  /** Forget what is known about the land (after something was built or moved). */
  reset() {
    this.known = new Int8Array(N * N);
  }
  /** 1 free, 2 free but close to something, 3 blocked */
  judge(x, z) {
    const { ctx, v } = this,
      y = ctx.terrain.heightAt(x, z),
      edge = Math.sqrt(Math.max(0, R_IN * R_IN - y * y)) - 0.42;
    if (Math.hypot(x, z) > edge || riverField(x, z) < 0.1 || y > GROUND + 1.35) return 3;
    const s = Math.hypot(ctx.terrain.heightAt(x + 0.12, z) - y, ctx.terrain.heightAt(x, z + 0.12) - y) / 0.12;
    if (s > 0.62) return 3;
    for (const h of [0.06, 0.22]) {
      v.set(x, y + h, z);
      if (ctx.colliders.push(v, PAD)) return 3;
    }
    for (const [ox, oz, r] of this.extra) if (Math.hypot(x - ox, z - oz) < r) return 3;
    const top = ctx.topdown.heightAt(x, z) - y;
    if (top > 0.09 && top < 0.42) return 3; // something low that has no collider
    v.set(x, y + 0.14, z);
    return ctx.colliders.push(v, PAD + 0.14) || s > 0.4 ? 2 : 1;
  }
  cell(i, j) {
    if (i < 0 || j < 0 || i >= N || j >= N) return 3;
    const k = j * N + i;
    return this.known[k] || (this.known[k] = this.judge((i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF));
  }
  at(x, z) {
    return this.cell(Math.floor((x + HALF) / CELL), Math.floor((z + HALF) / CELL));
  }
  free(x, z) {
    return this.at(x, z) !== 3;
  }
  /** The nearest place to stand, within `reach`. */
  nearest(x, z, reach = 0.9) {
    if (this.free(x, z)) return [x, z];
    for (let r = CELL; r < reach; r += CELL * 0.8)
      for (let k = 0; k < 14; k++) {
        const a = k * 2.399 + r * 5,
          q = [x + Math.cos(a) * r, z + Math.sin(a) * r];
        if (this.free(...q)) return q;
      }
    return null;
  }
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az),
      n = Math.ceil(d / (CELL * 0.5));
    for (let i = 1; i < n; i++) if (!this.free(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n)) return false;
    return true;
  }
  /** Points from a to b, or null. The start may be anywhere: a sheep that stands in a corner can always leave it. */
  find(ax, az, bx, bz) {
    const goal = this.nearest(bx, bz),
      start = this.nearest(ax, az, 1.6);
    if (!goal || !start) return null;
    if (this.free(ax, az) && this.clear(ax, az, ...goal)) return [goal];
    const I = (x) => Math.floor((x + HALF) / CELL),
      gi = I(goal[0]),
      gj = I(goal[1]),
      si = I(start[0]),
      sj = I(start[1]);
    const G = new Map(),
      from = new Map(),
      heap = [];
    const key = (i, j) => j * N + i,
      h = (i, j) => {
        const a = Math.abs(i - gi),
          b = Math.abs(j - gj);
        return Math.max(a, b) + 0.414 * Math.min(a, b);
      };
    const push = (f, k) => {
      let q = heap.length;
      heap.push([f, k]);
      while (q) {
        const p = (q - 1) >> 1;
        if (heap[p][0] <= heap[q][0]) break;
        [heap[p], heap[q]] = [heap[q], heap[p]];
        q = p;
      }
    };
    const pop = () => {
      const top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let q = 0;
        for (;;) {
          const l = 2 * q + 1,
            r = l + 1;
          let m = q;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === q) break;
          [heap[m], heap[q]] = [heap[q], heap[m]];
          q = m;
        }
      }
      return top;
    };
    const goalKey = key(gi, gj);
    G.set(key(si, sj), 0);
    push(h(si, sj), key(si, sj));
    let steps = 0;
    while (heap.length && steps++ < 9000) {
      const [, k] = pop();
      if (k === goalKey) break;
      const i = k % N,
        j = (k - i) / N,
        g = G.get(k);
      for (const [di, dj, c] of D8) {
        const s = this.cell(i + di, j + dj);
        if (s === 3 || (di && dj && (this.cell(i + di, j) === 3 || this.cell(i, j + dj) === 3))) continue;
        const q = key(i + di, j + dj),
          cost = g + c * (s === 2 ? 1.9 : 1);
        if (cost < (G.get(q) ?? Infinity)) {
          G.set(q, cost);
          from.set(q, k);
          push(cost + h(i + di, j + dj), q);
        }
      }
    }
    if (!from.has(goalKey)) return null;
    const pts = [goal];
    for (let k = from.get(goalKey); k !== undefined && from.has(k); k = from.get(k)) {
      const i = k % N;
      pts.push([(i + 0.5) * CELL - HALF, ((k - i) / N + 0.5) * CELL - HALF]);
    }
    pts.reverse();
    const out = [];
    let a = start,
      i = 0;
    if (!this.free(ax, az)) out.push(start);
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 26);
      while (j > i && !this.clear(...a, ...pts[j])) j--;
      out.push(pts[j]);
      a = pts[j];
      i = j + 1;
    }
    return out;
  }
}
