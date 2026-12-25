// The camera's way in. For the camera a closed roof is solid: it goes round the building and over it (core/camera/field.js). While the roof is clear the
// visitor may dive into the bowl, look up from the ice and climb about between the rows. For that the distances around the building are kept twice, with the
// roof and without, and whichever is true goes into the grid.
import { Vector3 } from 'three';
import { CAP, H, LOW, N, STEP, X0 } from '../../core/camera/fieldwork.js';
import { DOME, GROUND, saddleAt } from '../../core/layout.js';
import { FLOOR, BACK, ROWS, rowAt, toDome, toWorld } from './shape.js';
import { SILL, TAU, ringAt, rimY, saddle } from './outline.js';

const { hypot, max, min, atan2, abs, floor } = Math;
const REACH = 4.34,
  HEADS = 0.12; // rows are as high as whoever sits in them

/** Distance to the nearest thing in and above the bowl when there is no roof. x, y, z in the frame of the building. */
function open(x, y, z) {
  const r = hypot(x, z),
    a = atan2(x, z),
    rim = rimY(a);
  let d = CAP;
  // the slope of the seats: across it, three quarters of the height above it
  const i = floor((r - rowAt(0, a).r) / 0.18),
    seat = i < 0 ? FLOOR.y + 0.34 : rowAt(min(ROWS - 1, i), a).y + HEADS;
  d = min(d, (y - seat) * 0.78);
  if (r < BACK + 0.04) {
    // the wall, as high as the ring, and beyond its edge the edge itself
    const w = BACK + 0.04 - r;
    d = min(d, y < rim ? w : hypot(w + 0.25, y - rim));
  } else if (y < rim + 0.12) d = min(d, r > DOME.r + 0.06 ? max(0, y < SILL ? CAP : r - DOME.r - 0.06) : 0);
  else d = min(d, y - rim - 0.12);
  // the board, wherever it hangs
  const bx = max(0, abs(x) - 0.34),
    bz = max(0, abs(z) - 0.34),
    by = max(0, 1.0 - y, y - 1.98);
  d = min(d, hypot(bx, by, bz));
  return max(0, d);
}

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.cells = null; // the grid both versions belong to
    this.isOpen = false;
    this.off = null;
    this.bar(true);
  }
  /** The building as a plain solid, for whoever does not ask the field: animals, the last check of the camera. */
  bar(on) {
    if (on && !this.off) this.off = this.ctx.colliders.add({ type: 'cyl', at: [DOME.x, GROUND, DOME.z], r: DOME.r, h0: 0, h1: DOME.low });
    else if (!on && this.off) {
      this.off();
      this.off = null;
    }
  }
  get field() {
    const f = this.ctx.systems?.camera?.pilot?.field;
    return f?.ready ? f : null;
  }
  /** Work out the other version. Takes a few milliseconds, once. */
  prepare() {
    const { field } = this;
    if (!field || this.cells === field.cells) return !!field;
    const { cells, ny } = field,
      i0 = max(0, floor((DOME.x - REACH - X0) / H)),
      j0 = max(0, floor((DOME.z - REACH - X0) / H)),
      n = Math.ceil((2 * REACH) / H) + 1,
      at = [],
      shut = [],
      free = [];
    for (let k = 0; k < ny; k++)
      for (let j = j0; j < j0 + n; j++)
        for (let i = i0; i < i0 + n; i++) {
          const [x, y, z] = toDome([X0 + (i + 0.5) * H, LOW + (k + 0.5) * H, X0 + (j + 0.5) * H]);
          if (hypot(x, z) > REACH) continue;
          const o = k * N * N + j * N + i,
            was = cells[o],
            now = min(255, Math.round(open(x, y, z) / STEP)),
            // outside the wall what stands there stays: columns, drums, the sign over the doors
            is = hypot(x, z) < DOME.foot - 0.02 || y > saddle(x, z) - 0.05 ? now : was;
          if (is === was) continue;
          at.push(o);
          shut.push(was);
          free.push(is);
        }
    this.at = Int32Array.from(at);
    this.shut = Uint8Array.from(shut);
    this.free = Uint8Array.from(free);
    this.cells = cells;
    this.isOpen = false;
    return true;
  }
  /** open: may the camera come in? */
  set(open) {
    if (open === this.isOpen && this.cells === this.field?.cells) return;
    this.bar(!open);
    if (!this.prepare()) return;
    const { at, cells } = this,
      from = open ? this.free : this.shut;
    for (let i = 0; i < at.length; i++) cells[at[i]] = from[i];
    this.isOpen = open;
  }
}

/** Is this point of the world under the roof? */
export function under(p) {
  const dx = p.x - DOME.x,
    dz = p.z - DOME.z;
  return dx * dx + dz * dz < (DOME.foot - 0.05) ** 2 && p.y - GROUND < saddleAt(p.x, p.z);
}

const EDGE = Array.from({ length: 96 }, (_, i) => new Vector3(...toWorld(ringAt((i / 96) * TAU)))),
  v = new Vector3();
/** Does this camera, outside, look over the edge into the building once the roof is clear? In the street nobody does: there the edge is above the picture,
 *  or the back is turned to it, and what lies behind it need not be drawn with care. */
export function looksIn(camera) {
  const p = camera.position,
    x = p.x - DOME.x,
    z = p.z - DOME.z,
    R2 = DOME.r ** 2;
  if (x * x + z * z < R2) return p.y - GROUND > saddleAt(p.x, p.z); // over the roof, or under the eaves
  for (const q of EDGE) {
    if ((q.x - DOME.x) * x + (q.z - DOME.z) * z < R2) continue; // the far side of the edge
    if (p.y > q.y) return true;
    v.copy(q).applyMatrix4(camera.matrixWorldInverse);
    if (v.z > 0) continue;
    v.applyMatrix4(camera.projectionMatrix);
    if (v.y < 1.05 && abs(v.x) < 1.2) return true;
  }
  return false;
}
