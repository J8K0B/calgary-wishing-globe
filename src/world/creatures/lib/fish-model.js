import { through, strand } from './sculpt.js';
import { clamp, lerp, smoothstep, TAU } from '../../../core/random.js';
import { lay, norm, cross, add, eyeball, eyeAxes, orient } from './parts.js';

// A winter carp (寒鯉), .27 from lip to tail, nose toward +z. One geometry for all of them: the coat is chosen per animal in the shader, and so are
// the bend of the spine, the breath of the gills and the mouth. kind earth: skin with scales; kind thatch: fins, g.x along the rays, g.y across them.
const Z = (u) => 0.118 - u * 0.205;
const H = [[0.0082], [0.0136], [0.0195], [0.0262], [0.03], [0.0308], [0.0288], [0.0246], [0.0192], [0.0142], [0.0116]],
  Wd = [[0.009], [0.0134], [0.0176], [0.0212], [0.0236], [0.024], [0.0222], [0.0182], [0.0128], [0.0078], [0.0046]],
  Y = [[-0.005], [-0.0042], [-0.0026], [-0.0008], [0.0004], [0.0006], [0.0004], [0.0002], [0.0004], [0.0008], [0.001]];
const at = (list, u) => through(list, clamp(u))[0];
const snout = (u) => lerp(0.5, 1, Math.sqrt(1 - (1 - clamp(u / 0.085)) ** 2)); // blunt and round in front
// a 0: back
const skinAt = (u, a) => {
  const h = at(H, u) * snout(u),
    w = at(Wd, u) * snout(u),
    s = Math.sin(a),
    c = Math.cos(a),
    flat = c > 0 ? 1 : 0.88;
  return [s * w * (1 - 0.1 * Math.max(0, -c)), at(Y, u) + c * h * flat, Z(u)];
};

export function buildCarp(k) {
  const d = k.d,
    nu = [9, 16, 30][d],
    na = [8, 12, 22][d],
    o = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nu; j++)
    for (let i = 0; i < na; i++) {
      const u = (j / nu) ** 1.15,
        a = (i / na) * TAU,
        e = 0.012,
        p = skinAt(u, a),
        A = add(skinAt(u, a + 0.05), skinAt(u, a - 0.05), -1),
        B = add(skinAt(Math.min(1, u + e), a), skinAt(Math.max(0, u - e), a), -1),
        n = norm(cross(B, A));
      const q = n[0] * p[0] + n[1] * (p[1] - at(Y, u));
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
    o.p.push(0, at(Y, u), Z(u) + (s > 0 ? 0.0016 : -0.002));
    o.n.push(0, 0, s);
    o.g.push(u, 0);
    for (let i = 0; i < na; i++) o.i.push(c, j * na + i, j * na + ((i + 1) % na));
  }
  lay(k, orient(o), {
    kind: 'earth',
    rough: 0.35,
    snow: 0,
    color: 'canvas',
    aux: 0,
    shade: (x, y) => 0.7 + 0.3 * smoothstep(-0.02, 0.01, y),
  });
  // a fin: root line, tip line and how it curves in between; sheets, the material is two-sided. swing says how loosely it follows
  const fin = (root, tip, nx, ny, swing, id) => {
    const f = { p: [], n: [], g: [], i: [] },
      P = (u, v) => {
        const a = root(v),
          b = tip(v),
          w = u;
        return [0, 1, 2].map((c) => lerp(a[c], b[c], w));
      };
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = j / ny,
          v = i / nx,
          p = P(u, v),
          n = norm(
            cross(
              add(P(Math.min(1, u + 0.02), v), P(Math.max(0, u - 0.02), v), -1),
              add(P(u, Math.min(1, v + 0.02)), P(u, Math.max(0, v - 0.02)), -1),
            ),
          );
        f.p.push(...p);
        f.n.push(...n);
        f.g.push(u, v);
      }
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        f.i.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
    lay(k, orient(f), {
      kind: 'hay',
      rough: 0.4,
      snow: 0,
      color: 'canvas',
      phase: id,
      swing: (x, y, z, i) => swing * f.g[i * 2],
      aux: (x, y, z, i) => f.g[i * 2],
    });
  };
  const m = [4, 7, 14][d],
    q = [1, 2, 4][d],
    back = (u, dy = 0) => [0, at(Y, u) + at(H, u) * 0.94 + dy, Z(u)],
    belly = (u, dy = 0) => [0, at(Y, u) - at(H, u) * 0.8 + dy, Z(u)];
  // the long low fin of the back
  fin(
    (v) => back(lerp(0.36, 0.74, v), -0.003),
    (v) => back(lerp(0.41, 0.8, v), lerp(0.0245, 0.0085, smoothstep(0, 0.55, v)) * smoothstep(-0.06, 0.05, v)),
    m,
    q,
    0.25,
    0.1,
  );
  // tail in two lobes
  for (const s of [1, -1])
    fin(
      (v) => [0, at(Y, 1) + s * lerp(0.0001, 0.0108, v), Z(1) + 0.006],
      (v) => [0, at(Y, 1) + s * lerp(0.0002, 0.0335, v ** 0.85), Z(1) - lerp(0.027, 0.064, v ** 0.7) + 0.006 * Math.max(0, v - 0.86) * 7],
      Math.max(3, m >> 1),
      q + 1,
      0.5,
      0.5,
    );
  for (const s of [1, -1]) {
    // breast fins, spread like hands; belly fins
    fin(
      (v) => [s * lerp(0.015, 0.0185, v), lerp(-0.0135, -0.0095, v), Z(0.245) - v * 0.013],
      (v) => {
        const a = lerp(0.15, 1.35, v),
          l = 0.042 * (0.8 + 0.2 * Math.sin(Math.PI * v));
        return [s * (0.0165 + Math.cos(a) * l), -0.0125 - 0.006 * Math.sin(a), Z(0.245) - 0.006 - Math.sin(a) * l * 0.95];
      },
      m,
      q,
      1,
      s > 0 ? 0.7 : 0.9,
    );
    fin(
      (v) => [s * lerp(0.007, 0.01, v), -0.0225, Z(0.55) - v * 0.01],
      (v) => {
        const a = lerp(0.35, 1.45, v),
          l = 0.027;
        return [s * (0.009 + Math.cos(a) * l * 0.8), -0.0265, Z(0.55) - 0.004 - Math.sin(a) * l];
      },
      Math.max(3, m >> 1),
      q,
      0.6,
      s > 0 ? 0.7 : 0.9,
    );
  }
  fin(
    (v) => belly(lerp(0.8, 0.9, v), 0.002),
    (v) => belly(lerp(0.88, 0.99, v), -0.0185 + 0.006 * v),
    Math.max(3, m >> 1),
    q,
    0.35,
    0.3,
  );
  // eyes, lips, barbels
  for (const s of [1, -1]) {
    if (d)
      lay(k, eyeball([s * 0.0106, 0.0036, Z(0.125)], 0.004, eyeAxes([s, 0.4, 0.25], [0, 0, 1]), d === 2 ? 6 : 3, d === 2 ? 14 : 8), {
        kind: 'ice',
        rough: 0.05,
        snow: 0,
        phase: 0.1,
        color: 0xa88230,
      });
    if (d)
      for (const [y, z, l] of [
        [-0.009, 0.05, 0.0125],
        [-0.008, 0.026, 0.0075],
      ])
        lay(
          k,
          strand(
            [
              [s * 0.0062, y, Z(z)],
              [s * 0.0096, y - 0.0035, Z(z) + 0.0015],
              [s * 0.0112, y - l, Z(z) - 0.002],
            ],
            (u) => 0.0012 * (1 - 0.5 * u),
            4,
          ),
          { kind: 'earth', rough: 0.4, snow: 0, color: 'canvas', aux: 1 },
        );
  }
  // thick lips, made for asking
  if (d) {
    const nl = d === 2 ? 14 : 7,
      ring = Array.from({ length: nl + 1 }, (_, i) => {
        const t = (i / nl) * TAU;
        return [Math.sin(t) * 0.0036, -0.0066 + Math.cos(t) * 0.0025, Z(0) + 0.0008 - 0.0012 * Math.cos(t)];
      });
    lay(k, strand(ring, 0.0017, d === 2 ? 6 : 4, { tip: false }), { kind: 'earth', rough: 0.4, snow: 0, color: 'canvas', aux: 1 });
  }
}

export const CARP_VERT = /* glsl */ `in vec4 iSwim; in vec4 iLook; flat out vec4 vFish; `;
/** iSwim: phase of the stroke, its strength, bend of the spine, breath 0..1. iLook: coat, seed, mouth 0..1, spread of the fins. */
export const CARP_MOVE = /* glsl */ `
vFish = iLook;
{
  float z = position.z, u = clamp((.085 - z)/.20, 0., 1.35), fin = aMove.x; vec3 d = vec3(0.);
  d.x += iSwim.y*(.06 + .94*u*u)*sin(iSwim.x - u*3.1)*.040 + iSwim.z*(u*u - .10)*.060;                                        // the spine
  if (vKind == 18) { float sd = position.x < 0. ? -1. : 1.; if (aMove.y > .6) { d.y += fin*(.010*sin(uTime*1.3 + iLook.y*9. + sd) + .010*(iLook.w - .5));
      d.z += fin*.007*sin(uTime*1.3 + iLook.y*9. + sd + 1.2); } else d.x += fin*.006*sin(uTime*1.9 + iLook.y*7. - z*40.); } // breast fins scull, the others drift after
  float gc = (z - .0665)/.0110; d.x += sign(position.x)*.0028*iSwim.w*exp(-gc*gc)*smoothstep(.004, .012, abs(position.x));     // gill covers
  float lip = smoothstep(.1100, .1175, z); d.z += lip*.0052*iLook.z; d.xy += lip*iLook.z*(position.xy - vec2(0., -.0066))*.55; d.y -= lip*.0012*iLook.z;
  mat3 M = mat3(modelMatrix);
  #ifdef USE_INSTANCING
    M *= mat3(instanceMatrix);
  #endif
  wp += M*d;
}
`;
export const CARP_PARS = /* glsl */ `flat in vec4 vFish; uniform vec4 uWater; float gScale = 0.;`;
/** Coats: 0 kohaku, red on white; 1 yamabuki, gold; 2 karasu, black; 3 tancho, one red mark on the brow; 4 asagi, a blue net over a pale body, red below. */
export const CARP_COAT = /* glsl */ `
if (kind == 17 || kind == 18) {
  int coat = int(vFish.x + .5); float sd = vFish.y, top = smoothstep(-.012, .010, q.y), u = (.118 - q.z)/.205; s.height = 0.; s.emissive = vec3(0.);
  vec3 white = vec3(.80,.77,.70)*(.92 + .12*vnoise(q*60.)), red = vec3(.62,.075,.020)*(.85 + .3*vnoise(q*80. + 4.)), black = vec3(.012,.013,.018), c = white;
  float metal = 0.;
  float patch1 = vnoise(vec3(q.z*17. + sd*31., q.x*13., sd*7.))*.75 + vnoise(vec3(q.z*46., q.x*40., sd*11.))*.25, edge = max(gPx*16., .012);
  if (coat == 0) c = mix(white, red, smoothstep(.485 - edge, .485 + edge, patch1 + .16*top - .10)*smoothstep(.985, .90, u)*smoothstep(-.02, .035, u));
  else if (coat == 1) { c = mix(vec3(.62,.27,.020), vec3(.98,.53,.085), top*.7 + .3*vnoise(q*50.)); metal = .55; }
  else if (coat == 2) c = mix(vec3(.035,.038,.050), black, top);
  else if (coat == 3) c = mix(white, red, smoothstep(.0118 + .0008, .0118 - .0008, length(vec2(q.x, q.z - .0890)*vec2(1., .92)) + (vnoise(q*300.) - .5)*.002)*step(0., q.y));
  else c = mix(mix(vec3(.55,.13,.045), white, smoothstep(-.016, -.004, q.y)), vec3(.085,.150,.230), smoothstep(-.002, .010, q.y));
  if (kind == 17 && vMv.w < .5) {
    float body = smoothstep(.255, .285, u), a = atan(q.x, q.y + .004); vec2 e = vec2(q.z/.0074, a*4.2), id = floor(e); e.x += .5*mod(id.y, 2.);
    vec2 f = fract(e) - .5;
    float r = length(vec2(f.x + .42, f.y*.96)), w = lodf(.0052)*body, rim = smoothstep(.54, .72, r)*smoothstep(.98, .80, r), tone = hash12(floor(e) + sd*17.); // scales
    if (coat == 4) c = mix(c, vec3(.62,.70,.76), rim*w*.85*top); else if (coat == 1) c = mix(c, c*1.45, rim*w*.8);
    else c *= mix(1., .80 + .34*smoothstep(.90, .30, r), w);
    c *= 1. + (tone - .5)*.16*w; s.height = .00042*smoothstep(1., .25, r)*w; float lat = smoothstep(.0011, .0004, abs(q.y - .0015 - .002*sin(u*5.)))*w;
    c *= 1. - .35*lat;
    float gill = smoothstep(.0016 + gPx, .0004, abs(q.z - .0660 + 26.*(q.y + .003)*(q.y + .003)))*smoothstep(.0055, .0100, abs(q.x)); c *= 1. - .62*gill; // the edge of the gill cover
    float nose = smoothstep(.0018, .0008, length(vec2(abs(q.x) - .0062, q.z - .1035)))*step(0., q.y); c *= 1. - .8*nose;
    if (coat == 1) c = mix(c, vec3(.85,.62,.26), (1. - body)*.35);
  } else if (kind == 18) {
    float ray = abs(fract(g.y*13.) - .5)*2., w = lodf(.0022);
    vec3 f = coat == 1 ? vec3(.90,.47,.07) : coat == 2 ? vec3(.030,.034,.048) : coat == 4 ? mix(vec3(.55,.16,.06), white, .30 + .5*g.x) : white;
    if (coat == 0 && patch1 > .56) f = mix(f, red, .7*(1. - g.x)); c = f*mix(1., .62 + .42*ray, w)*(.62 + .38*g.x); s.sss = .8;
  } else c = mix(c, vec3(.55,.34,.26), .35);
  s.albedo = c; s.rough = mix(.36, .24, metal); s.metal = metal*.6; if (kind == 17) s.sss = .15;
}
`;
/** Water lies above: it takes the red first, then everything. */
export const CARP_DEEP = /* glsl */ `
{ float d = max(uWater.x - p.y, 0.)*(1. + .55/max(v.y, .30));
  outgoingLight = mix(uWater.yzw*(.35 + .65*uSkyColor), outgoingLight*exp(-d*vec3(2.6, 1.15, .85)), exp(-d*2.9)); }
`;
