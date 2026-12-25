// The window: a place under the bench where the ice froze clear. Frost dusts it; a finger wipes it off, and over some minutes it comes back.
import { ClampToEdgeWrapping, DataTexture, LinearFilter, RedFormat, UnsignedByteType } from 'three';
import { clamp, noise3, smoothstep } from '../../../core/random.js';
import { WINDOW } from './ice.js';

const W = 128,
  H = 80,
  REACH = 1.12; // the picture covers the ellipse and a little more
export const WIPE = { w: W, h: H, reach: REACH };

export class Wipe {
  constructor() {
    this.data = new Uint8Array(W * H);
    this.rest = new Uint8Array(W * H);
    this.wait = 0;
    this.touched = false;
    // the wind has thinned it here and there
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const n = noise3(i * 0.055, 2, j * 0.075) * 0.75 + noise3(i * 0.19, 7, j * 0.21) * 0.25;
        this.rest[j * W + i] = 255 * (0.5 + 0.5 * smoothstep(0.3, 0.52, n));
      }
    this.data.set(this.rest);
    const t = (this.texture = new DataTexture(this.data, W, H, RedFormat, UnsignedByteType));
    t.magFilter = t.minFilter = LinearFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    t.name = 'ice-window';
  }
  /** A finger over the ice at (x, z), r wide. Returns how much frost it took, 0..1 of a fingertip. */
  rub(x, z, r = 0.07) {
    const { data } = this,
      sx = W / (2 * WINDOW.rx * REACH),
      sz = H / (2 * WINDOW.rz * REACH),
      cx = (x - WINDOW.x) * sx + W / 2,
      cz = (z - WINDOW.z) * sz + H / 2,
      rx = r * sx,
      rz = r * sz;
    let took = 0,
      all = 0;
    for (let j = Math.max(0, Math.floor(cz - rz * 1.4)); j <= Math.min(H - 1, cz + rz * 1.4); j++)
      for (let i = Math.max(0, Math.floor(cx - rx * 1.4)); i <= Math.min(W - 1, cx + rx * 1.4); i++) {
        const d = Math.hypot((i + 0.5 - cx) / rx, (j + 0.5 - cz) / rz),
          o = j * W + i,
          k = smoothstep(1.0, 0.72, d);
        if (k > 0) {
          took += data[o] * k;
          all += 255 * k;
          data[o] *= 1 - k;
        } else if (d < 1.4 && data[o] > 90) data[o] = Math.min(255, data[o] + 14); // it piles up beside the stroke
      }
    if (took > 0) {
      this.texture.needsUpdate = true;
      this.touched = true;
      this.wait = 25;
    }
    return all ? clamp(took / all) : 0;
  }
  /** 0..1: how much of the middle has been wiped clear. */
  get clear() {
    let n = 0,
      m = 0;
    for (let j = 18; j < H - 18; j += 4)
      for (let i = 26; i < W - 26; i += 4) {
        n++;
        if (this.data[j * W + i] < 70) m++;
      }
    return m / n;
  }
  /** It snows, and the wind carries some more: a little comes back every second. */
  update(dt) {
    if (!this.touched || (this.wait -= dt) > 0) return;
    this.wait = 1.2;
    let left = false;
    const { data, rest } = this;
    for (let o = 0; o < data.length; o++)
      if (data[o] !== rest[o]) {
        data[o] = Math.abs(data[o] - rest[o]) < 2 ? rest[o] : data[o] < rest[o] ? data[o] + 2 : data[o] - 2;
        left = true;
      }
    this.texture.needsUpdate = left;
    this.touched = left;
  }
  dispose() {
    this.texture.dispose();
  }
}
