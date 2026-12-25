import {
  WebGLRenderTarget,
  DataTexture,
  RGBAFormat,
  RedFormat,
  UnsignedByteType,
  LinearFilter,
  LinearMipmapLinearFilter,
  ClampToEdgeWrapping,
  InstancedBufferGeometry,
  InstancedBufferAttribute,
  BufferGeometry,
  BufferAttribute,
  ShaderMaterial,
  Mesh,
  Scene,
  OrthographicCamera,
  CustomBlending,
  MaxEquation,
  OneFactor,
  NoBlending,
  Matrix3,
  Vector2,
} from 'three';
import { GLSL_NOISE } from '../../../core/glsl.js';
import { noise3, clamp, smoothstep, TAU } from '../../../core/random.js';
import { VIEW } from '../../../core/layout.js';

// Window frost. Ice does not spread like paint: a needle runs across the glass, throws off side needles at a fixed angle, and each of
// those is feathered in turn; whoever arrives first keeps the place. So the pattern is grown, not drawn: tips race over a coarse grid
// of occupied cells (JavaScript, a few milliseconds in slices), and every finished needle becomes one quad that the GPU feathers and
// stamps into a map, in the order in which the ice arrived.
//
// The map covers the half of the ball that faces the default camera, equal areas for equal areas (Lambert). The far half shows it mirrored.
//   r height of the ice   g 1 - time of birth   b which way its facets lie   a when it melts (0 first .. 1 last)

const GRID = 352,
  HALF = 1.06; // occupancy cells across, and the half width they cover
const RIM = 0.94; // where the great plumes start: just behind the edge of what the default view shows
const V0 = 0.92,
  V1 = 0.5,
  V2 = 0.17; // speed of stems, side needles and barbs, in map units per unit of growing time
export const GROWN = 1.24; // time at which the last needle has come to rest
const FEATHER = 0,
  STEM = 1,
  STAR = 2,
  PLATE = 3;
// How a fern is built. lean: angle of the side needles, gap: distance between them, bow: how they curve, one: needles on one side only.
const PLUME = { lean: 0.62, gap: 0.0205, bow: 1.3, one: 0 },
  STARRY = { lean: 1.02, gap: 0.027, bow: 0.25, one: 0 },
  VINE = { lean: 0.8, gap: 0.021, bow: 1.9, one: 1 };

/** Grow a whole pane. Yields now and then so that the caller can spread the work over frames. Returns needles as rows of 12 numbers, oldest first. */
export function* grow(r) {
  const occ = new Uint16Array(GRID * GRID),
    rows = [];
  let tips = [],
    ids = 0;
  const cell = (x, y) => Math.floor(((y + HALF) / (2 * HALF)) * GRID) * GRID + Math.floor(((x + HALF) / (2 * HALF)) * GRID);
  const inside = (x, y) => x * x + y * y < 1.045;
  const free = (x, y, rad) => {
    if (!inside(x, y) || occ[cell(x, y)]) return false;
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8,
        u = x + Math.cos(a) * rad,
        v = y + Math.sin(a) * rad;
      if (inside(u, v) && occ[cell(u, v)]) return false;
    }
    return true;
  };
  // x, y, angle, length, half width, birth, facet, scale, kind, speed, bend, height
  const emit = (x, y, a, len, hw, t, facet, s, kind, v, bend, h) => rows.push([x, y, a, len, hw, t, facet, s, kind, v, bend, h]);
  // Thick, white drifts here, a thin blue film there; heavier toward the rim, lighter in the middle, where the light comes through.
  const ox = r() * 60,
    oy = r() * 60;
  const thick = (x, y) =>
    clamp(0.52 + 0.3 * smoothstep(0.2, 0.95, Math.hypot(x, y)) + 1.2 * (noise3(x * 1.9 + ox, y * 1.9 + oy, 3.3) - 0.5), 0.2, 1);
  const stem = (x, y, a, t, s, way, { curl = 0, reach = 9, body = 1 } = {}) => {
    const g = way.gap * s;
    tips.push({
      x,
      y,
      a,
      t0: t,
      s,
      k: curl,
      reach,
      body,
      way,
      g: 0,
      id: ++ids,
      len: 0,
      next: [g * r.range(0.6, 1.1), g * r.range(1.1, 1.7)],
      only: way.one ? (curl > 0 ? 1 : 0) : -1,
      seed: r() * 99,
      px: x,
      py: y,
      facet: r(),
      from: 0,
    });
  };

  // a crown of great plumes leaning in from the rim, all swept the same way, as a draught would leave them; smaller ones follow between
  const turn = r.sign(),
    n = 7;
  for (let i = 0; i < n; i++) {
    const at = ((i + r.range(-0.28, 0.28)) / n) * TAU,
      s = r.range(1.1, 1.75);
    stem(Math.cos(at) * RIM, Math.sin(at) * RIM, at + Math.PI + turn * r.range(0.3, 0.85), r.range(0, 0.05), s, PLUME, {
      curl: -turn * r.range(1.0, 2.6),
      reach: r.range(0.75, 1.4),
      body: r.range(0.9, 1.1),
    });
    for (const f of [r.range(0.22, 0.42), r.range(0.55, 0.8)]) {
      const b = at + (TAU / n) * f;
      stem(
        Math.cos(b) * RIM,
        Math.sin(b) * RIM,
        b + Math.PI + turn * r.range(-0.2, 0.6),
        r.range(0.2, 0.45),
        r.range(0.65, 1),
        r() < 0.5 ? VINE : PLUME,
        { curl: r.sign() * r.range(1, 3.5), reach: r.range(0.25, 0.6), body: r.range(0.65, 0.95) },
      );
    }
  }
  // a few seeds on the pane itself: whorls, and one or two loose stars
  for (let i = 0; i < 4; i++) {
    const at = (i / 4) * TAU + r.range(-0.6, 0.6),
      d = r.range(0.2, 0.5),
      a0 = r() * TAU,
      whorl = i < 2 || r() < 0.4,
      s = whorl ? r.range(0.8, 1.15) : r.range(0.6, 0.85),
      t = r.range(0.12, 0.42),
      curl = whorl ? r.sign() * r.range(1.8, 3.8) : 0,
      arms = whorl ? r.int(3, 5) : 6;
    for (let j = 0; j < arms; j++)
      stem(Math.cos(at) * d, Math.sin(at) * d, a0 + ((j + r.range(-0.08, 0.08)) * TAU) / arms, t, s, whorl ? PLUME : STARRY, {
        curl: curl + r.range(-0.6, 0.6),
        reach: r.range(0.14, 0.4),
        body: r.range(0.65, 0.9),
      });
  }

  const dt = 0.0085;
  let work = 0;
  for (let t = 0; t < 1.12; t += dt) {
    const alive = [];
    for (const p of tips) {
      if (p.t0 > t) {
        alive.push(p);
        continue;
      }
      const ds = (p.g ? V1 : V0) * dt * (p.g ? 1 : 0.7 + 0.6 * noise3(p.seed, t * 3));
      work++;
      p.a += p.g ? p.k * ds : (p.k * (0.5 + p.len) + 2.2 * (noise3(p.seed + 7, p.len * 5) - 0.5)) * ds;
      const c = Math.cos(p.a),
        s = Math.sin(p.a),
        room = p.g ? 0.0095 * p.s : 0.009,
        lx = p.x + c * (ds + room),
        ly = p.y + s * (ds + room);
      const hit = inside(lx, ly) ? occ[cell(lx, ly)] : 0,
        young = p.len < 0.017;
      const stop =
        !inside(lx, ly) && p.len > 0.03
          ? true
          : hit && hit !== p.id && !(young && (hit === p.parent || p.g === 0))
            ? true
            : p.len > p.reach;
      if (!stop) {
        occ[cell(p.x, p.y)] ||= p.id;
        p.x += c * ds;
        p.y += s * ds;
        p.len += ds;
        alive.push(p);
        if (p.g) continue;
        if (p.len - p.from > 0.014) {
          // the stem itself, in short pieces that follow the curve, thinning to a hair
          const w = 0.0027 * p.s * Math.pow(Math.max(0, 1 - p.len / Math.min(p.reach + 0.05, 1.1)), 0.8) + 0.0008;
          emit(
            p.px,
            p.py,
            Math.atan2(p.y - p.py, p.x - p.px),
            Math.hypot(p.x - p.px, p.y - p.py),
            w,
            t - dt * 2,
            p.facet,
            p.s,
            STEM,
            V0,
            0,
            p.body * thick(p.x, p.y),
          );
          p.px = p.x;
          p.py = p.y;
          p.from = p.len;
        }
        for (const q of [0, 1])
          if (p.len > p.next[q]) {
            // side needles, left and right, not quite in step
            p.next[q] += p.way.gap * p.s * r.range(0.84, 1.18);
            if (p.only === 1 - q && r() < 0.86) continue;
            const w = q ? -1 : 1;
            alive.push({
              x: p.x,
              y: p.y,
              x0: p.x,
              y0: p.y,
              a: p.a + w * p.way.lean * r.range(0.9, 1.1),
              a0: 0,
              k: -w * p.way.bow * r.range(0.4, 1.3),
              t0: t,
              s: p.s,
              gap: p.way.gap,
              reach: Math.min(0.03 + 1.1 * p.len, 0.05 + 0.36 * p.s) * r.range(0.6, 1),
              body: p.body,
              g: 1,
              id: ++ids,
              parent: p.id,
              len: 0,
              facet: (p.facet + (q ? 0.42 : 0) + r.range(-0.05, 0.05) + 1) % 1,
            });
            alive[alive.length - 1].a0 = alive[alive.length - 1].a;
          }
      } else needle(p, room * 0.6);
      if (ids > 65000) ids = 1;
    }
    tips = alive;
    // where nothing has arrived yet, new seeds take hold: the later, the smaller
    if (t > 0.4)
      for (let i = 0; i < 20; i++) {
        const a = r() * TAU,
          d = Math.sqrt(r()),
          x = Math.cos(a) * d,
          y = Math.sin(a) * d,
          rad = 0.115 - 0.09 * smoothstep(0.4, 0.98, t);
        if (!free(x, y, rad) || !free(x, y, rad * 0.5)) continue;
        const kind = r(),
          s = r.range(0.5, 0.85) * (1.25 - 0.45 * t),
          a0 = r() * TAU,
          arms = kind < 0.13 ? 6 : r.int(1, 3),
          way = kind < 0.13 ? STARRY : kind < 0.6 ? PLUME : VINE,
          body = r.range(0.5, 0.95);
        for (let j = 0; j < arms; j++)
          stem(x, y, a0 + ((j * TAU) / 6) * (arms === 2 ? 3 : 1), t, s, way, {
            curl: arms === 6 ? r.range(-0.8, 0.8) : r.sign() * r.range(1.5, 5),
            reach: r.range(0.05, 0.06 + rad * 2.6),
            body,
          });
      }
    if (work > 400) {
      work = 0;
      yield;
    }
  }
  for (const p of tips) needle(p, 0);
  function needle(p, more) {
    if (p.g && p.len > 0.005) {
      const h = thick(p.x0, p.y0);
      emit(p.x0, p.y0, p.a0, p.len + more, p.gap * p.s * 0.47, p.t0, p.facet, p.s, FEATHER, V1, p.k / 2, p.body * h);
    }
  }
  // single crystals in what is left: stars and thin six-sided plates
  for (let i = 0; i < 3000; i++) {
    const a = r() * TAU,
      d = Math.sqrt(r()),
      x = Math.cos(a) * d,
      y = Math.sin(a) * d,
      star = r() < 0.34,
      rad = star ? r.range(0.012, 0.032) : r.range(0.004, 0.0125);
    if (free(x, y, rad * (star ? 0.8 : 1.05))) {
      emit(x, y, r() * TAU, rad, rad, r.range(0.3, 1.08), r(), 1, star ? STAR : PLATE, V2, 0, r.range(0.5, 0.95));
      occ[cell(x, y)] = 1;
    }
    if (i % 120 === 0) yield;
  }
  rows.sort((p, q) => p[5] - q[5]);
  return rows;
}

const MELT = 160;
/** When each place melts: clear windows open around the middle, tongues follow, the crown at the rim goes last. */
export function* thaw(r) {
  const data = new Uint8Array(MELT * MELT),
    o = r() * 50,
    holes = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + r.range(-0.4, 0.4),
      d = i ? r.range(0.16, 0.58) : 0.05;
    holes.push([Math.cos(a) * d * 1.08, Math.sin(a) * d * 0.92, r.range(0.1, 0.2), i ? r.range(0.3, 0.5) : 0.5]);
  }
  for (let j = 0; j < MELT; j++) {
    for (let i = 0; i < MELT; i++) {
      const x = ((i + 0.5) / MELT) * 2 * HALF - HALF,
        y = ((j + 0.5) / MELT) * 2 * HALF - HALF,
        d = Math.hypot(x, y);
      let m =
        0.36 +
        0.64 * Math.pow(Math.min(1.05, d), 2.2) +
        0.16 * smoothstep(0.62, 0.9, d) +
        0.3 * (noise3(x * 3.1 + o, y * 3.1, 1.5) - 0.5) +
        0.16 * (noise3(x * 8.3 + o, y * 8.3, 4.5) - 0.5) +
        0.07 * (noise3(x * 21 + o, y * 21, 9.5) - 0.5) -
        0.05 * y;
      for (const h of holes) {
        const q = Math.hypot(x - h[0], y - h[1]) / h[2];
        m -= h[3] * Math.exp(-q * q);
      }
      data[j * MELT + i] = clamp(m) * 255;
    }
    if (j % 5 === 4) yield;
  }
  return data;
}

const QUAD_VS = /* glsl */ `
attribute vec4 a0, a1, a2; varying vec2 q; varying vec4 v0, v1, v2; uniform float texel;
void main(){
  v0 = a0; v1 = a1; v2 = a2; float kind = a2.x, len = a0.w, hw = a1.x, pad = texel*2.;
  vec2 lo = kind < .5 ? vec2(-pad, -hw*1.25-pad) : kind < 1.5 ? vec2(-hw-pad) : vec2(-len*1.1-pad), hi = kind < .5 ? vec2(len+pad, hw*1.25+pad) : kind < 1.5 ? vec2(len+hw+pad, hw+pad) : vec2(len*1.1+pad);
  q = mix(lo, hi, uv); vec2 c = vec2(cos(a0.z), sin(a0.z)), p = q; if (kind < .5) p.y += a2.z*q.x*q.x;
  gl_Position = vec4((a0.xy + vec2(c.x*p.x - c.y*p.y, c.y*p.x + c.x*p.y))/${HALF}, 0., 1.);
}`;
const QUAD_FS = /* glsl */ `
varying vec2 q; varying vec4 v0, v1, v2; uniform float texel;
${GLSL_NOISE}
void main(){
  float kind = v2.x, len = v0.w, hw = v1.x, born = v1.y, sc = v1.w, tall = v2.w, h = 0., t = born, aa = texel*.9;
  if (kind < .5) { // a side needle with its barbs: fine parallel lines, slanted to the tip, thinning outward, cut off where the neighbour begins
    float s = q.x/len, y = abs(q.y), left = step(0., q.y), root = q.x - y*.78, sp = .0064*mix(1., sc, .7), id = floor(root/sp), rnd = hash12(vec2(id + left*61., v1.z*917.));
    float f = abs(root/sp - id - .5 + (rnd-.5)*.22)*sp*.79, env = pow(clamp((1. - root/len)/.42, 0., 1.), .62)*smoothstep(-.004, .008, root), reach = hw*(.80 + .42*rnd)*env;
    float thin = 1. - .62*y/max(reach, 1e-4), w = sp*.30*max(thin, .25), barb = smoothstep(w+aa, w-aa, f)*smoothstep(reach+aa, reach-aa*3., y);
    float sw = .0017*sc*(1. - .8*s) + .0002, spine = smoothstep(sw+aa, sw-aa, y)*step(q.x, len)*step(0., q.x+.002);
    float film = smoothstep(reach, reach*.55, y)*.30;
    h = max(max(film, barb*(.42 + .30*thin)*(.8+.3*rnd)), spine*(.94 - .30*s)); t = born + max(root,0.)/${V1.toFixed(2)} + y*1.2/${V2.toFixed(2)}*.62;
  } else if (kind < 1.5) { // a piece of stem, round in section
    float d = length(q - vec2(clamp(q.x, 0., len), 0.))/hw; h = sqrt(max(1. - d*d, 0.))*.45 + .55*smoothstep(1. + aa/hw, 1. - aa/hw, d); t = born + max(q.x, 0.)/${V0.toFixed(2)};
  } else {
    float r = length(q)/len, a = atan(q.y, q.x)/1.04719755, k = abs(fract(a) - .5)*2.; vec2 p = vec2(cos((1.-k)*.5236), sin((1.-k)*.5236))*r; p.y = abs(p.y); float px = aa/len; // one of twelve identical wedges, arm along +x
    if (kind < 2.5) { // a stellar crystal
      float arm = smoothstep(.055*(1.15-p.x)+px, .055*(1.15-p.x)-px, p.y)*step(p.x, 1.), root = p.x - p.y*.577, n = 5. + floor(v1.z*4.), f = abs(fract(root*n) - .5)/n, tw = smoothstep(.055+px, .055-px, f*.83*2.2)*smoothstep((1.05-root)*.42+px, (1.05-root)*.42-px*2., p.y)*step(.12, root);
      h = max(arm, tw*.72); h = max(h, smoothstep(.20+px, .20-px, p.x)*.6);
    } else { // a thin plate: bright edges, faint ribs, a smaller plate inside
      float e = p.x*1.0; h = smoothstep(.92+px, .92-px, e)*(.26 + .55*smoothstep(.13, .02, abs(e-.84)) + .30*smoothstep(.09, .01, abs(e-.45-.2*v1.z)) + .35*smoothstep(.06+px, .0, p.y)*step(.3, e));
    }
    t = born + r*.12;
  }
  if (h < .01) discard;
  gl_FragColor = vec4(h*tall, 1. - clamp(t/${GROWN.toFixed(2)}, 0., 1.), v1.z, 0.);
}`;
// The ground everything grows on: a breath of fine-grained ice, patchy, thickest at the rim; and the melting order in the last channel.
const BASE_FS = /* glsl */ `
varying vec2 u; uniform sampler2D tMelt; uniform vec2 seed; uniform float texel;
${GLSL_NOISE}
void main(){
  vec2 p = (u*2. - 1.)*${HALF}; float d = length(p), patchy = fbm(p*3.3 + seed), grain = hash12(floor(p/texel/1.5) + seed);
  vec3 w = worley(vec3(p*34. + 1.5*vnoise(p*9. + seed), seed.x)), x = worley(vec3(p*88., seed.y)); // plates, and smaller plates
  float h = (.035 + .26*smoothstep(.40, .74, patchy) + .12*smoothstep(.6, 1., d))*(.35 + .9*w.z)*(.55 + .45*smoothstep(.02, .16, w.y - w.x))*(.55 + .6*x.z*smoothstep(.0, .2, x.y - x.x))*(.8 + .3*grain);
  gl_FragColor = vec4(h, 1. - clamp(.30 + .62*(1.-d) + .35*(patchy-.5), 0., 1.), w.z, texture2D(tMelt, u).r);
}`;

/** The map itself: grows it, paints it, keeps it only as long as there is ice. */
export class FrostMap {
  constructor(renderer) {
    this.renderer = renderer;
    this.frame = { value: new Matrix3() };
    this.texture = { value: null };
    this.rows = null;
    this.melt = null;
    this.drawn = 0;
    this.rt = null;
    this.job = null;
    this.ready = false;
    this.look(VIEW.azimuth, 0.1);
    const N = 384;
    this.batch = N;
    const g = (this.geo = new InstancedBufferGeometry());
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attr = ['a0', 'a1', 'a2'].map((n) => {
      const a = new InstancedBufferAttribute(new Float32Array(N * 4), 4);
      g.setAttribute(n, a);
      return a;
    });
    const texel = (this.texel = { value: 0.002 });
    this.mat = new ShaderMaterial({
      name: 'frost-needles',
      uniforms: { texel },
      vertexShader: QUAD_VS,
      fragmentShader: QUAD_FS,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendEquation: MaxEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    });
    this.meltTex = new DataTexture(new Uint8Array(MELT * MELT), MELT, MELT, RedFormat);
    this.meltTex.magFilter = this.meltTex.minFilter = LinearFilter;
    this.base = new ShaderMaterial({
      name: 'frost-ground',
      uniforms: { tMelt: { value: this.meltTex }, seed: { value: new Vector2() }, texel },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: BASE_FS,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    const tri = (this.tri = new BufferGeometry());
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    tri.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
    this.scene = new Scene();
    this.cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.mesh = new Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  /** Turn the middle of the map to an azimuth and elevation (radians, as the camera has them). */
  look(az, el) {
    const ca = Math.cos(az),
      sa = Math.sin(az),
      ce = Math.cos(el),
      se = Math.sin(el);
    this.frame.value.set(ca, 0, -sa, -sa * se, ce, -ca * se, sa * ce, se, ca * ce); // rows: right, up, toward the viewer
  }
  /** Start a new pane. */
  start(r, size) {
    this.size = size;
    this.rows = null;
    this.drawn = 0;
    this.ready = false;
    this.job = this.#run(r);
  }
  *#run(r) {
    const rows = yield* grow(r);
    this.melt = yield* thaw(r);
    this.meltTex.image.data.set(this.melt);
    this.meltTex.needsUpdate = true;
    this.base.uniforms.seed.value.set(r() * 40, r() * 40);
    this.rows = rows;
  }
  #target() {
    if (this.rt?.width === this.size) return;
    this.rt?.dispose();
    this.rt = new WebGLRenderTarget(this.size, this.size, {
      format: RGBAFormat,
      type: UnsignedByteType,
      minFilter: LinearMipmapLinearFilter,
      magFilter: LinearFilter,
      wrapS: ClampToEdgeWrapping,
      wrapT: ClampToEdgeWrapping,
      depthBuffer: false,
      generateMipmaps: true,
    });
    this.rt.texture.name = 'frost';
    this.rt.texture.anisotropy = 4;
    this.texture.value = this.rt.texture;
    this.texel.value = (2 * HALF) / this.size;
    this.drawn = 0;
  }
  #pass(object, clear) {
    const { renderer } = this,
      was = renderer.getRenderTarget(),
      auto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.rt);
    if (clear) renderer.clear(true, false, false);
    this.mesh.geometry = object === 'base' ? this.tri : this.geo;
    this.mesh.material = object === 'base' ? this.base : this.mat;
    renderer.render(this.scene, this.cam);
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;
  }
  /** Work for at most `ms`; paint every needle born before `until` (0..GROWN). Returns true once there is something to see. */
  step(ms, until) {
    if (this.job) {
      const t0 = performance.now();
      let s;
      do s = this.job.next();
      while (!s.done && performance.now() - t0 < ms);
      if (!s.done) return false;
      this.job = null;
    }
    if (!this.rows) return false;
    this.#target();
    if (!this.drawn) {
      this.#pass('base', true);
      this.drawn = 1;
      this.next = 0;
    }
    const rows = this.rows;
    let passes = 0;
    while (this.next < rows.length && (rows[this.next][5] <= until || ms === Infinity) && (passes++ < 3 || ms === Infinity)) {
      let n = 0;
      while (n < this.batch && this.next < rows.length && (rows[this.next][5] <= until || ms === Infinity)) {
        const p = rows[this.next++];
        for (let i = 0; i < 12; i++) this.attr[(i / 4) | 0].array[n * 4 + (i % 4)] = p[i];
        n++;
      }
      this.geo.instanceCount = n;
      for (const a of this.attr) a.needsUpdate = true;
      this.#pass('needles');
    }
    this.ready = this.next >= rows.length;
    return true;
  }
  /** The melting order at a point of the map (-1..1), 0..1. */
  meltAt(x, y) {
    if (!this.melt) return 1;
    const i = clamp(Math.floor(((x + HALF) / (2 * HALF)) * MELT), 0, MELT - 1),
      j = clamp(Math.floor(((y + HALF) / (2 * HALF)) * MELT), 0, MELT - 1);
    return this.melt[j * MELT + i] / 255;
  }
  /** Give the memory back. The next start() grows a new pane. */
  release() {
    this.rt?.dispose();
    this.rt = null;
    this.texture.value = null;
    this.rows = null;
    this.job = null;
    this.drawn = 0;
    this.ready = false;
  }
  /** The graphics context came back: paint the same needles again. */
  // on a new target: the old one died with its context
  restore() {
    this.rt = this.texture.value = null;
    this.drawn = 0;
    this.next = 0;
  }
  dispose() {
    this.release();
    this.geo.dispose();
    this.tri.dispose();
    this.mat.dispose();
    this.base.dispose();
    this.meltTex.dispose();
  }
}
export { HALF as FROST_HALF };
