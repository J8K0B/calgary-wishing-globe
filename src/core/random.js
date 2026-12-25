// Seeded randomness and JS-side noise. Geometry must be identical on every visit, so
// nothing in the world may call Math.random() at build time: use rng('some-name').

export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A richer generator: r() in [0,1), r.range(a,b), r.int(a,b) inclusive, r.pick(arr), r.sign(), r.gauss(), r.shuffle(arr). */
export function makeRng(seed) {
  const f = mulberry32(typeof seed === 'string' ? hashString(seed) : seed);
  const r = () => f();
  r.range = (a, b) => a + (b - a) * f();
  r.int = (a, b) => a + Math.floor(f() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(f() * arr.length)];
  r.sign = () => (f() < 0.5 ? -1 : 1);
  r.chance = (p) => f() < p;
  r.gauss = () => Math.sqrt(-2 * Math.log(1 - f())) * Math.cos(6.283185307 * f());
  r.shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(f() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  return r;
}

const WORLD_SEED = 20270101;
/** Fixed forever: the same name gives the same stream on every visit. For geometry. */
export const rng = (name) => makeRng(hashString(name) ^ WORLD_SEED);

// ---- value noise ---------------------------------------------------------------------------
function h3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Smooth value noise in [0,1]. */
export function noise3(x, y = 0, z = 0) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const u = fade(x - xi),
    v = fade(y - yi),
    w = fade(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
/** Fractal noise in about [0,1]. */
export function fbm3(x, y = 0, z = 0, octaves = 4, lacunarity = 2.03, gain = 0.5) {
  let a = 0.5,
    s = 0,
    n = 0;
  for (let i = 0; i < octaves; i++) {
    s += a * noise3(x, y, z);
    n += a;
    x = x * lacunarity + 17.13;
    y = y * lacunarity + 31.7;
    z = z * lacunarity + 5.31;
    a *= gain;
  }
  return s / n;
}

// ---- small maths ---------------------------------------------------------------------------
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent damping: moves a toward b, lambda is speed per second. */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
/** Shortest signed angle from a to b. */
export const angleDelta = (a, b) => ((((b - a) % TAU) + TAU * 1.5) % TAU) - Math.PI;
