import { clamp, lerp, makeRng, smoothstep as ss, TAU } from '../../../core/random.js';
import { through } from '../lib/sculpt.js';
import { add, cross, eyeAxes, eyeball, lay, norm, orient } from '../lib/parts.js';

// The brown trout of the Bow, .26 from the lip to the end of the tail, nose toward +z. One geometry for all of them: spots and colour are drawn in the shader and
// differ from fish to fish, and so are the bend of the spine, the breath of the gills and the jaw.
// kind earth: skin; kind hay: fins, g.x along the rays, g.y across them, phase says which: .1 back, .2 the small fat one, .3 under the tail, .5 tail, .7 belly, .9 breast
const NOSE = 0.122,
  Z = (u) => NOSE - u * 0.222;
const H = [[0.006], [0.0148], [0.0212], [0.0254], [0.0275], [0.0278], [0.0264], [0.0232], [0.0188], [0.0142], [0.0122]],
  W = [[0.0052], [0.0104], [0.0138], [0.0156], [0.0164], [0.0163], [0.015], [0.0126], [0.0094], [0.0062], [0.0038]],
  Y = [[-0.0042], [-0.0026], [-0.0012], [0], [0.0004], [0.0006], [0.0006], [0.0006], [0.0007], [0.0009], [0.001]];
const at = (list, u) => through(list, clamp(u))[0],
  snout = (u) => lerp(0.42, 1, Math.sqrt(1 - (1 - clamp(u / 0.075)) ** 2));
const skinAt = (u, a) => {
  const h = at(H, u) * snout(u),
    w = at(W, u) * snout(u),
    s = Math.sin(a),
    c = Math.cos(a);
  return [s * w * (1 - 0.06 * Math.max(0, -c)), at(Y, u) + c * h * (c > 0 ? 1 : 0.94), Z(u)];
};

export function buildTrout(k) {
  const d = k.d,
    nu = [9, 18, 36][d],
    na = [8, 12, 24][d],
    o = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nu; j++)
    for (let i = 0; i < na; i++) {
      const u = (j / nu) ** 1.2,
        a = (i / na) * TAU,
        e = 0.012,
        p = skinAt(u, a),
        A = add(skinAt(u, a + 0.05), skinAt(u, a - 0.05), -1),
        B = add(skinAt(Math.min(1, u + e), a), skinAt(Math.max(0, u - e), a), -1),
        n = norm(cross(B, A)),
        q = n[0] * p[0] + n[1] * (p[1] - at(Y, u));
      o.p.push(...p);
      o.n.push(...(q < 0 ? n.map((x) => -x) : n));
      o.g.push(u, a / TAU);
    }
  for (let j = 0; j < nu; j++)
    for (let i = 0; i < na; i++) {
      const a = j * na + i,
        b = j * na + ((i + 1) % na);
      o.i.push(a, b, b + na, a, b + na, a + na);
    }
  for (const [j, s] of [
    [0, 1],
    [nu, -1],
  ]) {
    const c = o.p.length / 3,
      u = j ? 1 : 0;
    o.p.push(0, at(Y, u), Z(u) + (s > 0 ? 0.0012 : -0.002));
    o.n.push(0, 0, s);
    o.g.push(u, 0);
    for (let i = 0; i < na; i++) o.i.push(c, j * na + i, j * na + ((i + 1) % na));
  }
  lay(k, orient(o), { kind: 'earth', rough: 0.35, snow: 0, color: 'canvas', aux: 0, shade: (x, y) => 0.72 + 0.28 * ss(-0.02, 0.01, y) });
  // a fin between its root and its edge; swing says how loosely it follows
  const fin = (root, tip, nx, ny, swing, id) => {
    const f = { p: [], n: [], g: [], i: [] },
      P = (u, v) => {
        const a = root(v),
          b = tip(v);
        return [0, 1, 2].map((c) => lerp(a[c], b[c], u));
      };
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = j / ny,
          v = i / nx;
        f.p.push(...P(u, v));
        f.n.push(...norm(cross(add(P(Math.min(1, u + 0.02), v), P(Math.max(0, u - 0.02), v), -1), add(P(u, Math.min(1, v + 0.02)), P(u, Math.max(0, v - 0.02)), -1)))); // prettier-ignore
        f.g.push(u, v);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        f.i.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
    lay(k, orient(f), { kind: 'hay', rough: 0.4, snow: 0, color: 'canvas', phase: id, swing: (x, y, z, i) => swing * f.g[i * 2], aux: (x, y, z, i) => f.g[i * 2] }); // prettier-ignore
  };
  const m = [4, 7, 14][d],
    q = [1, 2, 4][d],
    few = Math.max(3, m >> 1),
    back = (u, dy = 0) => [0, at(Y, u) + at(H, u) * 0.95 + dy, Z(u)],
    belly = (u, dy = 0) => [0, at(Y, u) - at(H, u) * 0.86 + dy, Z(u)];
  fin((v) => back(lerp(0.4, 0.55, v), -0.002), (v) => back(lerp(0.455, 0.625, v), lerp(0.0265, 0.0125, v ** 1.2) * ss(-0.1, 0.06, v)), m, q, 0.25, 0.1); // prettier-ignore
  fin((v) => back(lerp(0.8, 0.835, v), -0.001), (v) => back(lerp(0.835, 0.885, v), 0.0085 - 0.0035 * v * v), few, q, 0.3, 0.2); // prettier-ignore
  // a tail that is nearly square
  for (const s of [1, -1])
    fin(
      (v) => [0, at(Y, 1) + s * lerp(0.0001, 0.0112, v), Z(1) + 0.006],
      (v) => [0, at(Y, 1) + s * lerp(0.0002, 0.0315, v ** 0.9), Z(1) - lerp(0.0335, 0.0415, v ** 0.8) + 0.005 * Math.max(0, v - 0.86) * 7],
      few,
      q + 1,
      0.5,
      0.5,
    );
  fin((v) => belly(lerp(0.735, 0.82, v), 0.002), (v) => belly(lerp(0.79, 0.885, v), lerp(-0.0225, -0.0085, v)), few + 1, q, 0.35, 0.3); // prettier-ignore
  for (const s of [1, -1]) {
    fin(
      (v) => [s * lerp(0.0098, 0.0125, v), lerp(-0.0172, -0.0138, v), Z(0.225) - v * 0.01],
      (v) => {
        const a = lerp(0.3, 1.3, v),
          l = 0.034 * (0.82 + 0.18 * Math.sin(Math.PI * v));
        return [s * (0.011 + Math.cos(a) * l), -0.0165 - 0.008 * Math.sin(a), Z(0.225) - 0.006 - Math.sin(a) * l * 0.95];
      },
      m,
      q,
      1,
      0.9,
    );
    fin(
      (v) => [s * lerp(0.005, 0.0078, v), -0.0238, Z(0.53) - v * 0.009],
      (v) => {
        const a = lerp(0.45, 1.35, v),
          l = 0.024;
        return [s * (0.0068 + Math.cos(a) * l * 0.7), -0.0285, Z(0.53) - 0.004 - Math.sin(a) * l];
      },
      few,
      q,
      0.6,
      0.7,
    );
    if (d)
      lay(k, eyeball([s * 0.0094, 0.0054, Z(0.115)], 0.0044, eyeAxes([s, 0.22, 0.2], [0, 0, 1]), d === 2 ? 6 : 3, d === 2 ? 16 : 8), {
        kind: 'ice',
        rough: 0.05,
        snow: 0,
        phase: 0.1,
        color: 0xc79a3c,
      });
  }
}
/** What the Bow has rolled about under the clear ice: round stones, and a few stalks that lean with the current. win: the oval, y: the surface. */
export function buildBed(k, win, y) {
  const A = 40,
    o = { p: [], n: [], g: [], i: [] },
    rows = [
      [1.16, 0.012],
      [1.2, 0.1],
      [1.16, 0.24],
      [0.95, 0.33],
      [0.5, 0.345],
      [0, 0.35],
    ],
    r = makeRng('trout-bed'),
    tones = [0x4c4a3c, 0x5d5646, 0x3d4136, 0x6d6654, 0x55503a, 0x74695a, 0x474c49, 0x5a4a3a];
  for (const [f, h] of rows)
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * TAU;
      o.p.push(win.x + Math.sin(a) * (win.rx * f + (f && 0.02)), y - h, win.z + Math.cos(a) * (win.rz * f + (f && 0.02)));
      o.n.push(-Math.sin(a) * 0.3, 1, -Math.cos(a) * 0.3);
      o.g.push(f, i);
    }
  for (let j = 0; j + 1 < rows.length; j++)
    for (let i = 0; i < A; i++) {
      const a = j * (A + 1) + i;
      o.i.push(a, a + 1, a + A + 2, a, a + A + 2, a + A + 1);
    }
  lay(k, orient(o), { kind: 'paint', rough: 0.9, snow: 0, color: 0x2c3026, aux: 0.6 });
  for (let i = 0; i < 86; i++) {
    const a = r() * TAU,
      q = Math.sqrt(r()) * 1.08,
      s = i < 9 ? r.range(0.045, 0.075) : r.range(0.014, 0.036),
      low = lerp(0.345, 0.3, ss(0.7, 1.1, q));
    k.ball(s, {
      at: [win.x + Math.sin(a) * win.rx * q, y - low + s * 0.15, win.z + Math.cos(a) * win.rz * q],
      rot: [r.range(-0.3, 0.3), r() * TAU, r.range(-0.3, 0.3)],
      scale: [r.range(0.9, 1.35), r.range(0.45, 0.72), r.range(0.8, 1.05)],
      seg: i < 9 ? 14 : 9,
      kind: 'paint',
      color: tones[Math.floor(r() * tones.length)],
      rough: 0.7,
      snow: 0,
      shade: (px, py) => lerp(0.6, 1.1, ss(-0.36, -0.29, py - y)),
    });
  }
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU,
      q = 0.6 + 0.45 * r(),
      x = win.x + Math.sin(a) * win.rx * q,
      z = win.z + Math.cos(a) * win.rz * q,
      h = r.range(0.08, 0.2);
    k.tube([[x, y - 0.34, z], [x - 0.02 - h * 0.15, y - 0.34 + h * 0.6, z + r.range(-0.02, 0.02)], [x - 0.04 - h * 0.5, y - 0.34 + h, z + r.range(-0.03, 0.03)]], 0.0036, { kind: 'reed', color: 0x59603a, snow: 0, rough: 0.8 }); // prettier-ignore
  }
}

export const TROUT_VERT = /* glsl */ `in vec4 iSwim; in vec4 iLook; flat out vec4 vFish; `;
/** iSwim: phase of the stroke, its strength, bend of the spine, breath 0..1. iLook: sort (0 the old one, 1 young, 2 silver), seed, mouth 0..1, spread of the fins. */
export const TROUT_MOVE = /* glsl */ `
vFish = iLook;
{
  float z = position.z, u = clamp((.090 - z)/.215, 0., 1.3), fin = aMove.x; vec3 d = vec3(0.);
  d.x += iSwim.y*(.05 + .95*u*u)*sin(iSwim.x - u*3.4)*.046 + iSwim.z*(u*u - .10)*.075;                                       // the spine
  if (vKind == 18) { float sd = position.x < 0. ? -1. : 1.; if (aMove.y > .6) { d.y += fin*(.009*sin(uTime*1.5 + iLook.y*9. + sd) + .010*(iLook.w - .5));
      d.z += fin*.006*sin(uTime*1.5 + iLook.y*9. + sd + 1.2); } else d.x += fin*.005*sin(uTime*2.3 + iLook.y*7. - z*40.); }  // breast fins scull, the others drift after
  float gc = (z - .0705)/.0110; d.x += sign(position.x)*.0026*iSwim.w*exp(-gc*gc)*smoothstep(.004, .012, abs(position.x));   // gill covers
  float jaw = smoothstep(.088, .1235, z)*smoothstep(-.0030, -.0052, position.y); d.y -= jaw*.0095*iLook.z; d.z -= jaw*.0014*iLook.z;
  mat3 M = mat3(modelMatrix);
  #ifdef USE_INSTANCING
    M *= mat3(instanceMatrix);
  #endif
  wp += M*d;
}
`;
export const TROUT_PARS = /* glsl */ `flat in vec4 vFish; uniform vec4 uWater;
/** Dark spots with a pale edge over back and flank, red ones with a blue edge along the side. xy: how much spot, how much edge; z: red */
vec3 spots(vec2 e, float cell, float many, float sd){
  vec2 c = e/cell, i0 = floor(c); vec3 best = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 i = i0 + vec2(float(x), float(y)); vec3 h = hash33(vec3(i, sd*37.)); if (h.z > many) continue;
    float red = step(.52, fract(h.z*17.3)), r = mix(.14, .27, fract(h.z*7.7)), d = length((c - i - .5 - (h.xy - .5)*.62)*vec2(1., mix(.86, 1.1, h.x)));
    float w = max(gPx/cell, .03), k = smoothstep(r + w, r - w, d), ring = smoothstep(r + .19 + w, r + .10, d)*(1. - k);
    if (k + ring > best.x + best.y) best = vec3(k, ring, red);
  }
  return best;
}
/** The side of a trout, kind 17: brown on the back, gold along the flank, pale below. */
void scales(inout Surf s, vec3 q){
  float sort = vFish.x, sd = vFish.y, u = (.122 - q.z)/.222, up = smoothstep(.001, .021, q.y), low = smoothstep(-.004, -.021, q.y), mottle = vnoise(q*70. + sd*9.);
  vec3 back = mix(vec3(.095,.068,.024), vec3(.080,.095,.085), step(1.5, sort)), side = mix(vec3(.54,.285,.050), vec3(.50,.47,.40), step(1.5, sort)), belly = mix(vec3(.72,.52,.22), vec3(.78,.76,.70), step(.5, sort)*.7);
  vec3 c = mix(mix(side, belly, low), back, up*(.82 + .18*mottle)); c *= .84 + .30*mottle;
  float a = atan(q.x, q.y + .003), head = smoothstep(.285, .245, u); vec2 e = vec2(q.z, a*.0205);
  vec2 g2 = vec2(q.z/.0030, a*7.6), id = floor(g2); g2.x += .5*mod(id.y, 2.); vec2 f = fract(g2) - .5; float w = lodf(.0024)*(1. - head), r2 = length(vec2(f.x + .40, f.y*.95));
  c *= mix(1., .82 + .32*smoothstep(.92, .30, r2), w); s.height = .00016*smoothstep(1., .25, r2)*w;                          // scales, small ones
  float line = abs(q.y - .0022), near = smoothstep(.0085, .0025, line), high = smoothstep(-.0065, .003, q.y);
  vec3 S = spots(e, .0118, mix(.10, .66, high)*smoothstep(1.02, .93, u)*mix(1., .72, head), sd); float red = S.z*near*(1. - head)*step(sort, 1.5);
  c = mix(c, mix(vec3(.80,.62,.30), vec3(.46,.60,.74), red), S.y*mix(.30, .62, red)*(1. - .55*up)); c = mix(c, mix(vec3(.020,.014,.010), vec3(.62,.045,.018), red), S.x*.94);
  float gill = smoothstep(.0012 + gPx, .0003, abs(q.z - .0695 + 20.*(q.y + .002)*(q.y + .002)))*smoothstep(.0055, .0100, abs(q.x)); c *= 1. - .62*gill; // the edge of the gill cover
  c = mix(c, vec3(.42,.33,.30), .20*head*(1. - up)*vnoise(q*140.));
  float my = -.0040 - .10*(.122 - q.z), jaw = smoothstep(.0011 + gPx, .0002, abs(q.y - my))*smoothstep(.0905, .0935, q.z); c = mix(c, vec3(.045,.018,.012), jaw*.85); // a mouth that reaches back past the eye
  c = mix(c, vec3(.66,.40,.16), smoothstep(.0905, .0925, q.z)*smoothstep(my + .0005, my + .0014, q.y)*smoothstep(my + .0040, my + .0026, q.y)*.55);                  // and the bone above it
  float nose = smoothstep(.0012, .0005, length(vec2(abs(q.x) - .0050, q.z - .1105)))*step(0., q.y); c *= 1. - .85*nose;
  float glow = lodf(.012)*(.5 + .5*vnoise(vec3(q.z*50., a*3., sd*4.))); c += vec3(.030,.020,.048)*glow*(1. - up)*(1. - low);
  s.albedo = c; s.rough = .30; s.metal = 0.; s.sss = .12;
}
/** And its fins, kind 18: rays along g.x, move.y says which fin it is. */
void fins(inout Surf s, vec2 g, vec3 q){
  float sort = vFish.x, sd = vFish.y;
  float ray = abs(fract(g.y*12.) - .5)*2., w = lodf(.0020), id = vMv.y; vec3 f = mix(vec3(.38,.22,.060), vec3(.34,.33,.28), step(1.5, sort));
  if (id < .15) { vec3 S = spots(vec2(q.z, q.y), .0082, .75, sd + 3.); f = mix(f, vec3(.70,.52,.24), S.y*.5); f = mix(f, vec3(.030,.018,.012), S.x*.85); }
  else if (id < .25) f = mix(vec3(.30,.17,.05), vec3(.72,.075,.020), smoothstep(.35, .95, g.x));                              // the small fat fin has a red edge
  else if (id < .45 || (id > .6 && id < .8)) f = mix(f*1.15, vec3(.86,.84,.76), smoothstep(.13, .05, g.y)*.9);                 // white in front
  s.albedo = f*mix(1., .60 + .44*ray, w)*(.66 + .34*g.x); s.rough = .30; s.metal = 0.; s.sss = .8;
}
`;
/** Water lies above: it takes the red first, then everything. */
export const TROUT_DEEP = /* glsl */ `
{ float d = max(uWater.x - p.y, 0.)*(1. + .55/max(v.y, .30));
  outgoingLight = mix(uWater.yzw*(.35 + .65*uSkyColor), outgoingLight*1.06*exp(-d*vec3(1.25, .50, .55)), exp(-d*1.35)); }
`;
