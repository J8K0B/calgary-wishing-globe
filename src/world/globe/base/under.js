import { Group, Mesh } from 'three';
import { RoomKit } from './roomkit.js';
import { OF, BRASS, STEEL, madeOf } from './stuff.js';
import { onSheet } from './print.js';
import { TAU, smoothstep } from '../../../core/random.js';

// Where nobody looks: a round of bare turned wood with a paper label, the number of this globe struck into it with steel punches and a brand burnt in, a grille for the
// music, green felt held by five screws, and a token for the wheel that somebody taped there for later.
export const BOARD = -7.66;
export const LABEL = [0, 0.3], //  middle, x and z. Seen from below, +z is up
  COIN = [1.02, -1.92];
const W = 3.5,
  H = (W * 640) / 1024;
const WOOD = 0x8a5a34,
  FELT = 0x2a6a49;

function board(k) {
  const o = { seg: 96, crease: 0.5, phase: 0, rough: 0.6 },
    wood = { ...o, kind: OF.board, color: WOOD };
  k.lathe([[0, BOARD], [2, BOARD - 0.002], [3.9, BOARD]], wood); // prettier-ignore
  // the felt, laid into a groove so that only half of its thickness stands out
  k.lathe([[3.9, BOARD], [3.905, BOARD - 0.035], [3.96, BOARD - 0.062], [6, BOARD - 0.064], [8.3, BOARD - 0.062], [8.36, BOARD - 0.035], [8.42, BOARD - 0.03]], { ...o, crease: 1.4, kind: OF.felt, color: FELT }); // prettier-ignore
  k.lathe([[8.42, BOARD], [8.42, -8.0]], { ...wood, ao: () => 0.55 }); // prettier-ignore
  // the ring it stands on
  k.lathe([[9.26, -7.96], [9.25, -8.04], [9.16, -8.085], [8.95, -8.096], [8.7, -8.096], [8.5, -8.085], [8.42, -8.04], [8.41, -7.96]].reverse(), { ...o, crease: 1.4, kind: OF.felt, color: FELT }); // prettier-ignore
  k.lathe([[10.8, -7.43], [9.27, -7.43], [9.27, -7.98]].reverse(), { ...wood, ao: () => 0.3 }); // prettier-ignore
}

/** Where to stand to read the label, on a window of w x h: { up: how far above its middle to aim, dist, el }. On a phone it has to fit between the leather tag that
 *  comes in from the left when something is found (ui/book/tag.css) and the strip of words over the tools: as large as that and the width allow. */
export function reading(w, h, { top = 0, bottom = 0 } = {}) {
  if (w >= h) return { up: 0, dist: 7, el: -1.15 };
  const el = -1.22,
    s = -Math.sin(el),
    c = Math.cos(el),
    f = w / 2 / Math.max(0.322, (0.331 * w) / h), //  pixels per unit at a distance of one: the lens the rig takes from below (camera/pose.js)
    mid = (h + top - bottom) / 2,
    g = (y) => (y - mid) / f / (s - ((y - mid) / f) * c);
  let a = 0.36 * h + 94,
    b = h - 81 - (w < 380 ? 90 : 66),
    dist = 0;
  do {
    dist = H / Math.max(0.05, g(b) - g(a));
    a++;
    b--;
  } while ((W * f) / (dist * (1 + c * g(a - 1))) > 0.95 * w && b > a); // too wide for the screen: a little lower at the top, a little higher at the bottom
  return { up: H / 2 + g(a - 1) * dist, dist, el };
}

/** Dished washers and slotted heads, each turned as far as it would go. */
function screws(k) {
  const o = { kind: OF.metal, color: STEEL, rough: 0.28, phase: 0, seg: 22, crease: 0.7 };
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3;
    k.at([Math.sin(a) * 6.15, BOARD - 0.06, Math.cos(a) * 6.15], [0, a * 7.3 + i * 1.9, 0], () => {
      k.lathe([[0.2, 0.01], [0.235, -0.035], [0.3, -0.04], [0.345, -0.02], [0.35, 0.01]], { ...o, rough: 0.35, ao: (x, y) => (y > -0.01 ? 0.4 : 1) }); // prettier-ignore
      k.lathe([[0, -0.052], [0.12, -0.046], [0.19, -0.028], [0.205, -0.008], [0.2, 0.01]], { ...o, ao: (x) => (Math.abs(x) > 0.19 ? 0.4 : 1) }); // prettier-ignore
      k.box(0.36, 0.05, 0.038, { kind: OF.paint, color: 0x0a0a0a, rough: 1, phase: 0, at: [0, -0.03, 0], ao: () => 0.15 });
    });
  }
}

/** Nineteen holes in a round of brass: this is where the tune comes out. */
function grille(k) {
  const R = 0.66,
    ring = (n, r, at = [0, 0]) =>
      Array.from({ length: n }, (_, i) => [at[0] + Math.cos((i / n) * TAU) * r, at[1] + Math.sin((i / n) * TAU) * r]),
    holes = [[0, 0]];
  for (let i = 0; i < 6; i++) holes.push([Math.cos((i / 6) * TAU) * 0.2, Math.sin((i / 6) * TAU) * 0.2]);
  for (let i = 0; i < 12; i++) holes.push([Math.cos((i / 12) * TAU + 0.26) * 0.4, Math.sin((i / 12) * TAU + 0.26) * 0.4]);
  k.at([0, BOARD - 0.012, 2.42], [Math.PI / 2, 0, 0], () => {
    k.lathe([[0, 0], [R, 0]].reverse(), { kind: OF.paint, color: 0x050505, rough: 1, phase: 0, seg: 24, rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.006], ao: () => 0.1 }); // prettier-ignore
    k.extrude(ring(44, R), 0.03, { kind: OF.metal, color: BRASS, rough: 0.34, phase: 0, holes: holes.map((h) => ring(10, 0.062, h).reverse()), bevel: 0.008, at: [0, 0, 0.022], ao: (x, y, z) => (z < 0 ? 0.35 : 1) }); // prettier-ignore
  });
}

function label(k) {
  const r = 0.62,
    start = 1.32; // one corner has come loose and curls down, away from the wood, but not so far that it takes the line at the head with it
  const at = (u, v) => {
    const x = (u - 0.5) * W,
      z = (v - 0.5) * H,
      s = (x / W + z / H) * 1.9 - start + (0.12 * (x - z)) / W; // how far past the line where the glue gave up
    let dx = 0,
      dy = 0.01 + 0.005 * Math.sin(x * 2.3) * Math.sin(z * 3.1 + 1);
    if (s > 0) {
      const a = Math.min(1.5, s / r);
      dx = r * (Math.sin(a) - a);
      dy += r * (1 - Math.cos(a)) * 0.92;
    }
    return [LABEL[0] + x + dx * 0.72, BOARD - dy, LABEL[1] + z + dx * 0.68];
  };
  const o = { exact: true, kind: OF.paper, color: 0xecdcb9, rough: 0.95, phase: 0 },
    NU = 24,
    NV = 16;
  k.sheet(at, NU, NV, { ...o, t: (x, y, z, i) => onSheet('label', (i % (NU + 1)) / NU, Math.floor(i / (NU + 1)) / NV) });
  k.sheet((u, v) => { const p = at(1 - u, v); p[1] += 0.006; return p; }, NU, NV, { ...o, ao: () => 0.8 }); // prettier-ignore
}

function number(k) {
  const w = 2.45,
    h = (w * 96) / 624;
  k.sheet((u, v) => [LABEL[0] - 0.62 + (u - 0.5) * w, BOARD - 0.004, LABEL[1] - H / 2 - 0.42 + (v - 0.5) * h], 6, 1, {
    exact: true, kind: OF.board, color: WOOD, rough: 0.6, phase: 0, t: (x, y, z, i) => onSheet('number', (i % 7) / 6, Math.floor(i / 7)),
  }); // prettier-ignore
}

/** The brand of the maker, burnt in beside it. */
function brand(k) {
  const w = 0.74,
    h = (w * 150) / 180;
  k.at(
    [LABEL[0] - 1.42, BOARD - 0.004, LABEL[1] - H / 2 - 1.06],
    [0, 0.12, 0],
    () =>
    k.sheet((u, v) => [(u - 0.5) * w, 0, (v - 0.5) * h], 2, 2, { exact: true, kind: OF.board, color: WOOD, rough: 0.6, phase: 0, t: (x, y, z) => onSheet('anvil', 0.5 + x / w, 0.5 + z / h) }), // prettier-ignore
  );
}

function token(k) {
  const R = 0.46,
    [x0, z0] = COIN,
    o = { exact: true, phase: 0 };
  k.at([x0, BOARD - 0.004, z0], [0, 0.22, 0], () => {
    k.lathe([[R - 0.05, -0.052], [R - 0.012, -0.058], [R, -0.046], [R, 0]], { kind: OF.metal, color: BRASS, rough: 0.3, phase: 0, seg: 36, crease: 0.8, ao: (x, y) => (y < -0.03 ? 1 : 0.4) }); // prettier-ignore
    k.sheet((u, v) => { const r = (R - 0.045) * (1 - v * 0.998); return [Math.cos(u * TAU) * r, -0.05, Math.sin(u * TAU) * r]; }, 36, 2, { ...o, kind: OF.paper, color: BRASS, rough: 0.3, t: (x, y, z) => onSheet('token', 0.5 + (x / R) * 0.5, 0.5 + (z / R) * 0.5) }); // prettier-ignore
  });
  // the tape
  const w = 1.32,
    h = (w * 80) / 200;
  k.at(
    [x0 + 0.05, BOARD - 0.004, z0 - 0.33],
    [0, -0.09, 0],
    () =>
    k.sheet((u, v) => {
        const x = (u - 0.5) * w * (1 + 0.012 * Math.sin(v * 37)),
          z = (v - 0.5) * h,
          over = smoothstep(R + 0.17, R + 0.03, Math.hypot(x + 0.05, z - 0.33));
        return [x, -0.006 - 0.062 * over, z];
      }, 26, 8, { ...o, kind: OF.paper, color: 0xdac793, rough: 0.8, t: (x, y, z) => onSheet('tape', 0.5 + x / w, 0.5 + z / h), ao: () => 1 }), // prettier-ignore
  );
}

export function buildUnder(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'under' });
  for (const part of [board, screws, grille, label, number, brand, token]) part(k);
  const mesh = new Mesh(k.build(), material);
  mesh.name = 'under';
  mesh.renderOrder = -1; // before the plain board behind it (shape.js), which then costs nothing
  madeOf(material, mesh);
  const turn = new Group();
  turn.name = 'under';
  turn.add(mesh);
  ctx.room.add(turn);
  turn.visible = false;
  return {
    turn,
    mesh,
    /** Where a place of it is now, in the world: it turns to be read while nobody looks. */
    where([x, z], out) {
      const c = Math.cos(turn.rotation.y),
        s = Math.sin(turn.rotation.y);
      out[0] = x * c + z * s;
      out[1] = BOARD;
      out[2] = z * c - x * s;
      return out;
    },
    dispose() {
      mesh.geometry.dispose();
      turn.removeFromParent();
    },
  };
}
