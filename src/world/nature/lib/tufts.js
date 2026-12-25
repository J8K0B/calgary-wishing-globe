import { Vector3 } from 'three';
import { mix, needle, put, raw } from './shape.js';
import { lerp } from '../../../core/random.js';

// The smallest foliage, one geometry per species, instanced by Sprigs. Local +y points out of the twig; world units at tree scale 1.
const GA = 2.399963;

/** Black pine: stiff needles in pairs, standing round a pale silky bud (the mark of kuromatsu in winter). */
export function pineTuft(k) {
  const r = k.rng,
    o = raw();
  needle(o, 0, 0, 0, 0, 1, 0, 0.0205, 0.0036, {
    c: mix('canvasDark', 'weathered', 0.35),
    tip: 0.25,
    w0: 0,
    w1: 0,
    s0: 0.75,
    s1: 1,
    g0: 0.5,
    g1: 0.8,
  });
  const pairs = 9,
    d = new Vector3();
  for (let i = 0; i < pairs; i++) {
    const f = (i + 0.5) / pairs,
      az = i * GA + r.range(-0.2, 0.2),
      el = lerp(1.4, 0.44, Math.pow(f, 0.8)) + r.range(-0.08, 0.08),
      len = lerp(0.05, 0.062, f) * r.range(0.92, 1.08),
      c = mix('pine', 'pineLight', 0.25 + 0.7 * r());
    for (const s of [-1, 1]) {
      const a = az + (s * 0.085) / Math.max(0.3, Math.cos(el)),
        e = el + s * 0.05;
      d.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
      needle(o, Math.sin(az) * 0.003, lerp(0.006, -0.002, f), Math.cos(az) * 0.003, d.x, d.y, d.z, len, 0.00135, {
        c,
        tip: 0.42,
        w0: 0,
        w1: 0.05,
        s0: lerp(0.9, 0.55, f),
        s1: lerp(1.15, 0.95, f),
      });
    }
  }
  put(k, o, { kind: 'needle', color: 'pine', phase: 0 });
}

/** Cedar: a foxtail rope, short awl needles hooked toward the tip all the way round, with one side shoot. */
export function cedarSpray(k) {
  const r = k.rng,
    o = raw(),
    d = new Vector3();
  const rope = (x0, y0, z0, ax, az, len, n) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n,
        a = i * GA,
        el = lerp(0.62, 1.15, f),
        bx = ax * f * f * len,
        bz = az * f * f * len,
        sx = ax * 2 * f,
        sz = az * 2 * f;
      d.set(Math.sin(a) * Math.cos(el) + sx * 0.6, Math.sin(el), Math.cos(a) * Math.cos(el) + sz * 0.6).normalize();
      needle(o, x0 + bx, y0 + len * f * 0.94, z0 + bz, d.x, d.y, d.z, lerp(0.027, 0.016, f), 0.0025, {
        c: mix(mix('cedar', 'pineLight', 0.3 + 0.6 * f), 'moss', r() < 0.3 ? 0.45 : 0),
        tip: 0.22,
        w0: 0.02 + 0.1 * f,
        w1: 0.04 + 0.12 * f,
        s0: 0.62,
        s1: 1.15,
      });
    }
  };
  rope(0, 0, 0, 0.14, 0.05, 0.1, 20);
  rope(0.003, 0.03, 0, -0.55, 0.2, 0.055, 8);
  needle(o, 0, -0.012, 0, 0.12, 0.99, 0.04, 0.1, 0.003, {
    c: mix('cedar', 'bark', 0.5),
    tip: 0.3,
    w0: 0.02,
    w1: 0.12,
    s0: 0.6,
    s1: 0.8,
    g0: 0.4,
    g1: 0.7,
  });
  put(k, o, { kind: 'needle', color: 'cedar', phase: 0 });
}
