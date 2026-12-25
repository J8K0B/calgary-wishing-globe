// Large screens. What they show is a small program of its own: GLSL that makes a colour out of `uv` (0..1, y up), uTime and whatever numbers the set hands over.
// Close by one sees the single lamps.
//
//   const mat = screen(ctx, { name: 'music', dots: [220, 100], uniforms: { uShow }, pars: 'float f(...) {...}', show: 'vec3 c = ...; return c;' });
//   h.mesh('screen', (k) => curved(k, {...}), { material: mat })          one draw call for all screens of a set; `part` (o.aux 0..1) says which one a point belongs to
import { FLOOR } from '../../shape.js';

const { sin, cos } = Math;
export function screen(ctx, { name, dots = [200, 100], bright = 2.6, uniforms = {}, pars = '', show }) {
  return ctx.mat.make({
    name: `screen:${name}`,
    depth: false,
    uniforms,
    vertexPars: 'in vec2 aUv; in vec4 aMove; out vec2 vShow; out float vPart;',
    vertexWorld: 'vShow = aUv; vPart = aMove.w;',
    fragPars: /* glsl */ `in vec2 vShow; in float vPart;
      float box(vec2 p, vec2 a, vec2 b){ return step(a.x, p.x)*step(p.x, b.x)*step(a.y, p.y)*step(p.y, b.y); }
      ${pars}
      vec3 show(vec2 uv, float part){ ${show} }`,
    surface: /* glsl */ `
      vec2 lamps = vec2(${dots[0].toFixed(1)}, ${dots[1].toFixed(1)}), l = vShow*lamps; float fine = max(length(dFdx(l)), length(dFdy(l))), near = 1. - smoothstep(.15, .34, fine); // lamps finer than three pixels would only make moire
      vec3 c = show(mix(vShow, (floor(l) + .5)/lamps, near), vPart);
      vec2 e = abs(fract(l) - .5); float dot1 = mix(.80, 1.18*smoothstep(.50, .36, max(e.x, e.y)), near);
      s.albedo = vec3(.02); s.rough = .32; s.snowable = 0.; s.emissive = max(c, 0.)*dot1*${bright.toFixed(2)};`,
  });
}
/** A screen that stands on a circle round the middle of the floor: from angle a0 to a1 (0 at the doors, growing to +x), y0 to y1 over the floor. Looks inward. */
export function curved(k, { r, a0, a1, y0, y1, n = 28, part = 0, u0 = 0, u1 = 1 }) {
  const raw = { p: [], n: [], g: [], i: [] },
    m = Math.max(4, Math.round(n * [0.3, 0.6, 1][k.d]));
  for (let i = 0; i <= m; i++) {
    const u = i / m,
      a = a0 + (a1 - a0) * u;
    for (const v of [0, 1]) {
      raw.p.push(sin(a) * r, FLOOR.y + (v ? y1 : y0), cos(a) * r);
      raw.n.push(-sin(a), 0, -cos(a));
      raw.g.push(u0 + (u1 - u0) * u, v);
    }
  }
  for (let i = 0; i < m; i++) {
    const a = i * 2;
    if (a1 > a0) raw.i.push(a, a + 1, a + 3, a, a + 3, a + 2);
    else raw.i.push(a, a + 3, a + 1, a, a + 2, a + 3);
  }
  k.emit(raw, { snow: 0, aux: part });
}
/** A flat one, w x h, in a frame of its own: it looks along +z. */
export function pane(k, w, h, { at = [0, 0, 0], rot = [0, 0, 0], part = 0 } = {}) {
  const x = w / 2,
    y = h / 2;
  k.emit(
    {
      p: [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0],
      n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1],
      g: [0, 0, 1, 0, 1, 1, 0, 1],
      i: [0, 1, 2, 0, 2, 3],
    },
    { at, rot, snow: 0, aux: part },
  );
}
