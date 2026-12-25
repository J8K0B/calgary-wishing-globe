import { BufferAttribute, DynamicDrawUsage, Frustum } from 'three';
import { sight } from './sight.js';
import { frustumOf, met } from './slices.js';

// Land, a paved way, a wood: wide in every direction, and a picture shows a corner of them. Here the triangles lie in pieces (squares of land, stones, trees),
// and each picture gets those pieces that are in it: they are copied into a second index, and only when the choice has changed. One call, as before, and no
// shader knows of it.
//
//   squares(geometry, size)                    sorts the triangles by squares of land; returns the starts
//   mosaic(mesh, ctx, starts, { take, shadow, always })
//        starts    where in the index each piece begins, and the end of the last one
//        take(i)   may leave out a piece although it is in the picture: a stone or a tree that another mesh draws just now, more finely or more plainly
//        shadow    true: the same for the shadow map
//        always    true: what take(i) leaves out no other camera gets to see either. For a mesh that holds the same tree twice, plain and plainer
//
// The whole index is put back after each picture, so several meshes may share a geometry, and every other camera (the plan from above, the small globe)
// gets the whole.
const PAD = 0.06,
  frustum = new Frustum(); // grass sways, snow swells

/** The pieces that one kind of picture needs, in an index of their own. */
export class Choice {
  constructor(g, starts) {
    const { array } = (this.whole = g.index),
      n = starts.length - 1;
    this.starts = starts;
    this.now = new Uint8Array(n);
    this.held = new Uint8Array(n);
    this.count = 0;
    this.index = new BufferAttribute(new array.constructor(array.length), 1);
    this.index.usage = DynamicDrawUsage;
  }
  /** needs(i): is this piece wanted now? What is only out of the picture may stay until it is a third of the whole, so that not every step sends a new index to the graphics card;
   *  what take(i) leaves out goes at once, or it would be drawn twice. */
  lay(g, needs, take = null) {
    if (g.drawRange.count !== Infinity) return;
    const {
        starts,
        now,
        held,
        index,
        whole: { array: from },
      } = this,
      n = now.length;
    let sum = 0,
      idle = 0,
      stale = false;
    for (let i = 0; i < n; i++) {
      const size = starts[i + 1] - starts[i],
        on = (now[i] = size && needs(i) ? 1 : 0);
      if (on) {
        sum += size;
        if (!held[i]) stale = true;
      } else if (held[i]) {
        idle += size;
        if (take && !take(i)) stale = true;
      }
    }
    if (stale || idle * 2 > sum) {
      const to = index.array;
      let k = 0;
      for (let i = 0; i < n; i++) if ((held[i] = now[i])) for (let j = starts[i], e = starts[i + 1]; j < e; j++) to[k++] = from[j];
      this.count = k;
      index.clearUpdateRanges();
      index.addUpdateRange(0, k);
      index.needsUpdate = true;
    }
    g.index = index;
    g.drawRange.count = sum ? this.count : -1; // -1: not even a call
  }
  lift(g) {
    if (g.index === this.index) {
      g.index = this.whole;
      g.drawRange.count = Infinity;
    }
  }
}

export function squares(g, size = 1.2) {
  const p = g.attributes.position.array,
    idx = g.index.array,
    T = idx.length / 3,
    of = new Uint16Array(T),
    names = new Map(),
    starts = [0];
  for (let t = 0; t < T; t++) {
    let x = 0,
      z = 0;
    for (let k = 0; k < 3; k++) {
      const v = idx[t * 3 + k] * 3;
      x += p[v];
      z += p[v + 2];
    }
    const key = Math.floor(x / 3 / size) * 4096 + Math.floor(z / 3 / size);
    if (!names.has(key)) {
      names.set(key, names.size);
      starts.push(0);
    }
    starts[(of[t] = names.get(key)) + 1] += 3;
  }
  for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
  const at = starts.slice(),
    out = new idx.constructor(idx.length);
  for (let t = 0; t < T; t++) {
    const o = at[of[t]];
    at[of[t]] += 3;
    for (let k = 0; k < 3; k++) out[o + k] = idx[t * 3 + k];
  }
  idx.set(out);
  g.index.needsUpdate = true;
  return starts;
}

export function mosaic(mesh, ctx, starts, { take = null, shadow = false, always = false } = {}) {
  const g = mesh.geometry,
    n = starts.length - 1,
    p = g.attributes.position.array,
    idx = g.index.array,
    b = new Float32Array(n * 6);
  let shown = null,
    all = null;
  for (let i = 0; i < n; i++) {
    const o = i * 6;
    b.fill(Infinity, o, o + 3);
    b.fill(-Infinity, o + 3, o + 6);
    for (let k = starts[i]; k < starts[i + 1]; k++)
      for (let q = 0; q < 3; q++) {
        const w = p[idx[k] * 3 + q];
        if (w < b[o + q]) b[o + q] = w;
        if (w > b[o + 3 + q]) b[o + 3 + q] = w;
      }
    for (let q = 0; q < 3; q++) {
      b[o + q] -= PAD;
      b[o + 3 + q] += PAD;
    }
  }
  const eye = new Choice(g, starts),
    sun = shadow && new Choice(g, starts),
    needs = (i) => (!take || take(i)) && met(b, i, frustum, shown);
  mesh.onBeforeRender = (_, __, c) => {
    // a rehearsal (works/rehearsal.js) looks through another layer and wants all of it
    if (c !== ctx.camera) {
      if (always) (all ??= new Choice(g, starts)).lay(g, take, take);
    } else if (c.layers.mask & 1) {
      shown = null;
      frustumOf(c, frustum);
      eye.lay(g, needs, take);
    }
  };
  mesh.onAfterRender = () => {
    eye.lift(g);
    all?.lift(g);
  };
  if (shadow) {
    mesh.onBeforeShadow = (_, __, c, light) => {
      shown = c === ctx.camera ? sight(ctx) : null;
      frustumOf(light, frustum);
      sun.lay(g, needs, take);
    };
    mesh.onAfterShadow = () => sun.lift(g);
  }
  return mesh;
}
