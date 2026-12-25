import { Vector3 } from 'three';

// Simple solids that keep the camera (and walking animals) out of things. World space.
//   { type: 'cyl', at, r, h0, h1 }   upright cylinder, base y = at.y + h0, top y = at.y + h1
//   { type: 'box', at, size: [w, h, d], h }   box standing on `at`, turned by heading h
//   { type: 'ball', at, r }
// `moves: true` marks one that wanders (change `at` in place): the camera then asks here every frame. All others are baked into its
// distance field (camera/field.js) once the world is built.
// A gap is the opposite, a box as well: whatever hangs into it, the fringe of an awning over a counter for instance, does not stop the camera.
const q = new Vector3(),
  three = (a) => a?.length === 3 && a.every?.(Number.isFinite) !== false,
  whole = (c) => three(c.at) && (c.type === 'box' ? three(c.size) : (c.type === 'cyl' || c.type === 'ball') && Number.isFinite(c.r));

export class Colliders {
  constructor() {
    this.list = [];
    this.gaps = [];
  }
  /** { at, size, h }, to be named before the world is complete. */
  gap(c) {
    if (three(c.at) && three(c.size)) this.gaps.push(c);
    else console.error('[solid] a gap needs at and size:', JSON.stringify(c));
  }
  add(c) {
    // the camera asks every solid in every frame: one that lacks its size would stop it for everybody
    if (!whole(c)) {
      console.error('[solid] left out, because it needs at and size (box) or r (cyl, ball):', JSON.stringify(c));
      return () => {};
    }
    this.list.push(c);
    return () => {
      this.list = this.list.filter((x) => x !== c);
    };
  }
  /** Push point p (Vector3) out of every solid, keeping `pad` clearance. Returns true if it moved. */
  push(p, pad = 0.05, skip = null) {
    let moved = false;
    const { list } = this;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (skip && skip(c)) continue;
      const dx = p.x - c.at[0],
        dy = p.y - c.at[1],
        dz = p.z - c.at[2],
        reach = (c.r ?? (c.size[0] + c.size[2]) / 2) + pad;
      if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue; // nearly all of them, nearly always
      if (c.type === 'ball') {
        const d = Math.hypot(dx, dy, dz),
          R = c.r + pad;
        if (d < R) {
          const k = R / (d || 1e-6);
          p.set(c.at[0] + dx * k, c.at[1] + dy * k, c.at[2] + dz * k);
          moved = true;
        }
      } else if (c.type === 'cyl') {
        const h0 = (c.h0 ?? 0) - pad,
          h1 = (c.h1 ?? 1) + pad;
        if (dy < h0 || dy > h1) continue;
        const d = Math.hypot(dx, dz),
          R = c.r + pad;
        if (d < R) {
          const side = R - d,
            up = h1 - dy;
          if (up < side) p.y = c.at[1] + h1;
          else {
            const k = R / (d || 1e-6);
            p.x = c.at[0] + (d ? dx : 1) * k;
            p.z = c.at[2] + dz * k;
          }
          moved = true;
        }
      } else if (c.type === 'box') {
        const cs = Math.cos(c.h || 0),
          sn = Math.sin(c.h || 0);
        const lx = dx * cs - dz * sn,
          lz = dx * sn + dz * cs;
        const hx = c.size[0] / 2 + pad,
          hz = c.size[2] / 2 + pad,
          top = c.size[1] + pad;
        if (Math.abs(lx) < hx && Math.abs(lz) < hz && dy > -pad && dy < top) {
          const ex = hx - Math.abs(lx),
            ez = hz - Math.abs(lz),
            ey = top - dy;
          let nx = lx,
            nz = lz;
          if (ey <= ex && ey <= ez) p.y = c.at[1] + top;
          else {
            if (ex < ez) nx = Math.sign(lx || 1) * hx;
            else nz = Math.sign(lz || 1) * hz;
            p.x = c.at[0] + nx * cs + nz * sn;
            p.z = c.at[2] - nx * sn + nz * cs;
          }
          moved = true;
        }
      }
    }
    return moved;
  }
  /** Is the straight line from a to b free? Samples every `step`. */
  clear(a, b, pad = 0.02, step = 0.08) {
    const n = Math.max(2, Math.ceil(a.distanceTo(b) / step));
    for (let i = 1; i < n; i++) {
      q.lerpVectors(a, b, i / n);
      if (this.push(q, pad)) return false;
    }
    return true;
  }
}
