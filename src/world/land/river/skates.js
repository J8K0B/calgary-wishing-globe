// What skates have written on the river: thin white lines in a texture over the ice (river/ice.js, BOX). Snow fills them again in the course of half an hour.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, UnsignedByteType } from 'three';
import { rng } from '../../../core/random.js';
import { nearest, BOX } from './ice.js';
import { ELBOW_LINE } from '../../../core/heightfield.js';

const W = 1536,
  H = Math.round((W * BOX.d) / BOX.w),
  PX = BOX.w / W;

export class Skates {
  constructor() {
    this.data = new Uint8Array(W * H);
    this.dirty = [H, -1, W, -1]; // what changed since the last upload: rows from, to, columns from, to
    this.wait = 0;
    this.old = 0;
    const t = (this.texture = new DataTexture(this.data, W, H, RedFormat, UnsignedByteType));
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.name = 'ice-skates';
    this.yesterday();
    this.upload(true);
  }
  /** Somebody was here before: long easy strokes up and down the Elbow, and one who practised turning. */
  yesterday() {
    const r = rng('skates'),
      o = {};
    for (let n = 0; n < 9; n++) {
      const line = ELBOW_LINE,
        from = r.int(9, 20),
        to = r.int(24, 33),
        lane = r.range(-0.6, 0.6);
      let side = r.sign();
      for (let i = from; i < to; i++) {
        const a = line[i],
          b = line[i + 1];
        side = -side;
        const at = (p, u) => {
          const w = (lane * 0.6 + side * (0.12 + 0.16 * u)) * p.half;
          return [p.x - p.tz * w, p.z + p.tx * w];
        };
        const [x, z] = at(a, 0),
          [x2, z2] = at(b, 1);
        this.line(x, z, x2, z2, r.range(0.35, 0.75));
      }
    }
    const c = nearest(ELBOW_LINE, -4.75, 5.62, o),
      p = { x: -4.75 + c.tz * c.w, z: 5.62 - c.tx * c.w };
    for (let k = 0; k < 3; k++) {
      const q = 0.1 + 0.045 * k;
      for (let i = 0; i < 40; i++) {
        const f = (t) => [p.x + Math.sin(t) * q * 1.5 + 0.02 * k, p.z + Math.sin(t * 2) * q * 0.62];
        this.line(...f((i / 40) * 6.2832), ...f(((i + 1) / 40) * 6.2832), 0.6);
      }
    }
  }
  /** A line from (x, z) to (x2, z2). */
  line(x, z, x2, z2, depth = 1) {
    const ax = (x - BOX.x) / PX - 0.5,
      az = (z - BOX.z) / PX - 0.5,
      vx = (x2 - x) / PX,
      vz = (z2 - z) / PX,
      l2 = vx * vx + vz * vz || 1e-6,
      j0 = Math.max(0, Math.floor(Math.min(az, az + vz) - 2)),
      j1 = Math.min(H - 1, Math.ceil(Math.max(az, az + vz) + 2)),
      i0 = Math.max(0, Math.floor(Math.min(ax, ax + vx) - 2)),
      i1 = Math.min(W - 1, Math.ceil(Math.max(ax, ax + vx) + 2));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const t = Math.min(1, Math.max(0, ((i - ax) * vx + (j - az) * vz) / l2)),
          d = Math.hypot(i - ax - vx * t, j - az - vz * t),
          v = 255 * depth * Math.max(0, Math.min(1, 1.35 - d));
        if (v > this.data[j * W + i]) this.data[j * W + i] = v;
      }
    const d = this.dirty;
    d[0] = Math.min(d[0], j0);
    d[1] = Math.max(d[1], j1);
    d[2] = Math.min(d[2], i0);
    d[3] = Math.max(d[3], i1);
  }
  upload(all = false) {
    const [j0, j1, i0, i1] = this.dirty,
      t = this.texture;
    if (!all && (j1 < j0 || i1 < i0)) return;
    if (all || j1 - j0 > 90) t.clearUpdateRanges();
    else for (let j = j0; j <= j1; j++) t.addUpdateRange((j * W + i0) * 4, (i1 - i0 + 1) * 4); // a range is one row, and three.js counts four numbers to a pixel whatever the format
    t.needsUpdate = true;
    this.dirty = [H, -1, W, -1];
  }
  update(dt) {
    if ((this.old += dt) > 32) {
      this.old = 0;
      const { data } = this;
      for (let o = 0; o < data.length; o++) if (data[o]) data[o] = Math.max(0, data[o] - 4);
      this.upload(true);
    }
    if ((this.wait -= dt) > 0) return;
    this.wait = 0.12;
    this.upload();
  }
  dispose() {
    this.texture.dispose();
  }
}
