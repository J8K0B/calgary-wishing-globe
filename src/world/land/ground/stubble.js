// Last summer's grass, standing where the wind has scoured the snow thin: low tufts combed to the lee, straw below and frost
// on the tips. One mesh for the whole field, shown from diorama distance on.
import { ANCHORS, SPRUCES, POPLARS } from '../../../core/layout.js';
import { Kit, mixColor } from '../../../core/kit.js';
import { rng, clamp, smoothstep } from '../../../core/random.js';
import { landHeight } from '../heightfield.js';
import { trodden } from './path.js';
import { scoured } from './field.js';

const straw = mixColor('straw', 'weathered', 0.45),
  pale = mixColor('canvasDark', 'straw', 0.45),
  brown = mixColor('weathered', 'walnut', 0.35),
  frost = mixColor('snow', 'canvas', 0.15);
const LEE = Math.atan2(0.8211, 0.5708); // the way the wind blows, the same as in the ripples of the snow
const TUFTS = 88,
  { sin, cos, hypot, sqrt } = Math;

/** One blade: a three-sided spike, straight (3 triangles) or bowed over (9). */
function spike(raw, x, y, z, h, dir, lean, r, bowed) {
  const at = raw.p.length / 3,
    dx = sin(dir),
    dz = cos(dir),
    ring = (f, w, tilt) => {
      const cx = x + dx * h * f * tilt,
        cz = z + dz * h * f * tilt,
        cy = y + h * f * sqrt(Math.max(0.05, 1 - tilt * tilt * f));
      for (let j = 0; j < 3; j++) {
        const a = dir + 1.05 + j * 2.0944,
          u = sin(a),
          v = cos(a);
        raw.p.push(cx + u * r * w, cy, cz + v * r * w);
        raw.n.push(u * 0.9, 0.44, v * 0.9);
        raw.g.push(h * f, j * r * 2);
      }
    };
  ring(0, 1, 0);
  if (bowed) ring(0.55, 0.8, lean * 0.7);
  const f = bowed ? 1.45 * lean : lean;
  raw.p.push(x + dx * h * f, y + h * sqrt(Math.max(0.04, 1 - f * f * 0.8)), z + dz * h * f);
  raw.n.push(dx * 0.5, 0.86, dz * 0.5);
  raw.g.push(h, 0);
  const side = (a, b) => {
      for (let j = 0; j < 3; j++) raw.i.push(a + j, a + ((j + 1) % 3), b + ((j + 1) % 3), a + j, b + ((j + 1) % 3), b + j);
    },
    top = bowed ? at + 3 : at,
    tip = top + 3;
  if (bowed) side(at, at + 3);
  for (let j = 0; j < 3; j++) raw.i.push(top + j, top + ((j + 1) % 3), tip);
}

/** Geometry of all tufts. ground(x, z): height of the snow as the field mesh draws it. */
export function stubbleGeometry(terrain, ground) {
  const k = new Kit({ detail: 1, name: 'stubble' }),
    r = rng('stubble'),
    things = [
      ...Object.values(ANCHORS).map((a) => [a.x, a.z, 0.62]),
      ...POPLARS.map((a) => [a.x, a.z, 0.3]),
      ...SPRUCES.map((a) => [a.x, a.z, 0.3]),
    ],
    taken = [];
  for (let tries = 0; taken.length < TUFTS && tries < 9000; tries++) {
    const a = r() * 6.2832,
      q = 9.1 * sqrt(r()),
      x = sin(a) * q,
      z = cos(a) * q,
      thin = scoured(x, z);
    if (
      r() > (thin > 0.3 ? 0.9 : 0.01) ||
      !terrain.clear(x, z, { shore: 0.34, path: 0.72, edge: 0.32 }) ||
      trodden(x, z) > 0.03 ||
      terrain.peaksAt(x, z) - landHeight(x, z) > 0.02
    )
      continue;
    if (things.some(([u, v, d]) => hypot(u - x, v - z) < d) || taken.some(([u, v]) => hypot(u - x, v - z) < 0.1)) continue;
    taken.push([x, z]);
    const raw = { p: [], n: [], g: [], i: [] },
      tall = r.range(0.065, 0.135) * (thin > 0.3 ? 1 : 0.8),
      n = r.int(6, 11),
      y0 = ground(x, z) - 0.012,
      tone = r(),
      ph = r();
    for (let i = 0; i < n; i++) {
      const b = r() * 6.2832,
        s = 0.03 * sqrt(r()),
        bowed = r() < 0.34;
      spike(
        raw,
        x + sin(b) * s,
        y0,
        z + cos(b) * s,
        tall * r.range(0.45, 1.15),
        LEE + r.gauss() * 0.95,
        r.range(0.1, 0.6),
        r.range(0.0026, 0.004),
        bowed,
      );
    }
    k.emit(raw, {
      kind: 'straw',
      color: straw,
      snow: 0.25,
      phase: ph,
      wind: (_, y) => 0.32 * clamp((y - y0) / 0.13) ** 1.5,
      tint: (_, y) => {
        const t = clamp((y - y0 - 0.012) / tall);
        return t < 0.08 ? brown : mixColor(tone > 0.5 ? straw : pale, frost, 0.62 * smoothstep(0.4, 1, t));
      },
    });
  }
  const g = k.build();
  g.userData.tufts = taken;
  return g;
}
