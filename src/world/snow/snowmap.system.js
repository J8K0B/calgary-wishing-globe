import {
  WebGLRenderTarget,
  RGFormat,
  UnsignedByteType,
  LinearFilter,
  LinearMipmapLinearFilter,
  ShaderMaterial,
  NoBlending,
  CustomBlending,
  AddEquation,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Mesh,
  Scene,
  OrthographicCamera,
  BufferGeometry,
  InstancedBufferGeometry,
  BufferAttribute,
  InstancedBufferAttribute,
  DynamicDrawUsage,
  CanvasTexture,
  Vector2,
  Vector3,
  Vector4,
  DoubleSide,
} from 'three';
import { extend } from '../../core/services.js';
import { PLAN_HALF } from '../../core/topdown.js';
import { GLSL_NOISE } from '../../core/glsl.js';

// The snow on the ground, as one picture seen from above (uSnowMap, planUv(xz)):
//   r  how deep the loose snow lies, about .6 where nobody has been, lower in a print, higher on its lip
//   g  how far it has been pressed down, 0..1: footprints, writing
// Prints are small quads drawn into the picture, batched once per frame. New snow buries them: tile by tile, only where
// there is something to bury, one tile in a frame at most. The ground's material makes it all visible.
//
//   ctx.snow.stamp({ x, z, r, depth, h, shape, side })   r: half the length of the print; h: where it points (0 is +z)
//        shape 'round' | 'hoof' (cloven up to r .045, a horse's above it; or say cloven: true / false) | 'paw' | 'foot' | 'boot'
//        side 1 right, -1 left (feet only; they alternate if you do not say)
//   ctx.snow.stampCanvas(canvas, { x, z, w, h, heading, depth })   the picture's alpha is pressed in; heading 0 reads from the +z side
//   ctx.snow.smooth({ x, z, r }) or smooth()              snow slides in and closes the prints, here or everywhere
const SHAPES = { round: 0, hoof: 1, horse: 2, paw: 3, foot: 4, boot: 5, smooth: 6 };
const TILES = 4,
  BATCH = 128,
  LOG = 256,
  BURIED_IN = 12 * 60; // seconds until a full print is gone in calm weather

const GLSL_BASE = /* glsl */ `
float loose(vec2 uv){ vec2 p = uv*19.2; return .60 + .16*(vnoise(p*.9 + 3.1) - .5) + .07*(vnoise(p*3.7 + 9.) - .5); }`;

const STAMP_VS = /* glsl */ `
in vec4 iPlace, iKind; out vec2 vP; flat out vec4 vKind; flat out float vPx;
void main(){
  vP = position.xy * (iKind.y == 6. ? 1. : 1.55);
  float c = cos(iPlace.w), s = sin(iPlace.w); vec2 q = vP * iPlace.z;
  vec2 w = iPlace.xy + vec2(q.x*c + q.y*s, -q.x*s + q.y*c);
  vKind = iKind; vPx = ${(2 * PLAN_HALF).toFixed(1)} / (uSize * iPlace.z);   // one texel, in units of the print
  gl_Position = vec4(w / ${PLAN_HALF.toFixed(1)}, 0., 1.);
}`;
// Local space of a print: +y is where it points, x across; 1 is half its length. Distances are negative inside.
const STAMP_FS = /* glsl */ `
in vec2 vP; flat in vec4 vKind; flat in float vPx;
layout(location = 0) out vec4 o;
float oval(vec2 p, vec2 c, vec2 r){ p = (p-c)/r; return (length(p) - 1.) * min(r.x, r.y); }
float shape(int k, vec2 p, out float heel){
  heel = 0.;                                                       // parts that are pressed less deeply
  if (k == 1) {                                                    // two toes, round behind, pointed in front, spread a little
    vec2 q = vec2(abs(p.x) - .37 - .06*p.y, p.y); float y = clamp(q.y, -1., 1.);
    float w = .35*sqrt(max(1. - y*y, 0.))*(1. - .46*y); heel = .25*smoothstep(-.1, -.9, p.y);
    return max(max(abs(q.x) - w, abs(q.y) - .98), .045 - abs(p.x));
  }
  if (k == 2) {                                                    // the wall of the hoof bites, the frog stays high
    float d = max(length(p*vec2(1.07, .98)) - .96, -p.y - .74);
    heel = .55*smoothstep(-.10, -.26, d) + .35*smoothstep(.10, -.10, abs(p.x) - .30*(.22 - p.y))*step(p.y, .22);
    return d;
  }
  if (k == 3) {
    float a = abs(p.x); float d = oval(p, vec2(0., -.34), vec2(.50, .42)); d = max(d, -oval(p, vec2(0., -.95), vec2(.24, .26)));
    d = min(d, oval(vec2(a, p.y), vec2(.23, .60), vec2(.185, .28))); d = min(d, oval(vec2(a, p.y), vec2(.60, .20), vec2(.175, .26)));
    return min(d, oval(vec2(a, p.y), vec2(.25, .97), vec2(.04, .10)));
  }
  if (k == 4) {                                                    // a small bare foot; the big toe is on the inner side
    p.x *= vKind.z; float d = oval(p, vec2(-.02, -.66), vec2(.27, .32));
    float bend = p.x + .10*sin(clamp((p.y + .8)*1.9, 0., 3.14)); heel = .55*smoothstep(.34, .0, abs(p.y + .22))*smoothstep(-.12, .16, p.x);
    d = min(d, max(abs(bend) - mix(.21, .33, smoothstep(-.5, .35, p.y)), abs(p.y + .14) - .54)); d = min(d, oval(p, vec2(.01, .28), vec2(.37, .30)));
    d = min(d, oval(p, vec2(.24, .80), vec2(.145, .175)));
    for (int i = 0; i < 4; i++) { float f = float(i); d = min(d, oval(p, vec2(.025 - .125*f, .83 - .035*f - .022*f*f), vec2(.082 - .008*f, .105 - .010*f))); }
    return d;
  }
  if (k == 5) {                                                    // a winter boot: a sole with a waist, a block of a heel, and lugs across
    p.x *= vKind.z; float waist = mix(.25, .37, smoothstep(-.45, .30, p.y)) - .06*smoothstep(-.62, -.28, p.y)*smoothstep(.12, -.22, p.y);
    vec2 q = vec2(p.x + .05*p.y*p.y, p.y); float sole = max(abs(q.x) - waist, max(q.y - .55, -q.y - .62));
    float toe = oval(q, vec2(.0, .56), vec2(.36, .40)), back = oval(q, vec2(.0, -.62), vec2(.27, .34)), d = min(sole, min(toe, back));
    float arch = smoothstep(-.36, -.30, p.y)*smoothstep(-.02, -.10, p.y), lug = smoothstep(.30, .14, abs(fract(p.y*4.6 + .25*abs(p.x)) - .5));
    heel = max(.62*arch, .38*lug*smoothstep(.30, .10, vPx));
    return d;
  }
  return length(p) - 1.;
}
void main(){
  int k = int(vKind.y + .5); float depth = vKind.x;
  if (k == 6) { float a = smoothstep(1., .35, length(vP)) * depth; o = vec4(.62*a, 0., 0., a); return; }
  float heel, d = shape(k, vP, heel), w = max(vPx*.75, .035);
  float m = smoothstep(w, -w, d) * (k == 0 ? smoothstep(1.05, .55, length(vP))*.5 + .5 : 1.);
  float lip = exp(-pow(max(d, 0.)/max(.16, vPx*1.2), 2.)) * (1. - m) * .42 * depth * step(d, .5);
  o = vec4(.10*m + .92*lip, m*depth*(1. - heel), 0., m*min(1., depth*1.6) + lip);
}`;
const CANVAS_FS = /* glsl */ `
in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D tPic; uniform float uDepth, uSoft;
void main(){
  float a = texture(tPic, vUv).a, near = textureLod(tPic, vUv, uSoft).a;
  float m = smoothstep(.12, .75, a), lip = clamp(near*1.7 - m, 0., 1.) * .42 * uDepth;
  o = vec4(.10*m + .92*lip, m*uDepth, 0., m + lip*(1. - m));
}`;

export default {
  id: 'snowmap',
  order: 29,
  draws: true,
  init(ctx) {
    const { renderer, u, bus, quality } = ctx;
    const scene = new Scene(),
      cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1),
      size = { value: 0 };
    const target = (n) =>
      new WebGLRenderTarget(n, n, {
        format: RGFormat,
        type: UnsignedByteType,
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
      });
    const wanted = () => (quality.s.shadow <= 1024 && quality.tier === 'low' ? 1024 : 2048);
    let map = target(wanted()),
      scratch = target(map.width / TILES);
    size.value = map.width;
    u.uSnowMap.value = map.texture;

    const pass = (fragmentShader, uniforms, vertexShader = 'void main(){ gl_Position = vec4(position.xy, 0., 1.); }', over = false) =>
      new ShaderMaterial({
        glslVersion: '300 es',
        uniforms,
        vertexShader: vertexShader.replace(/^/, 'uniform float uSize;\n'),
        fragmentShader,
        depthTest: false,
        depthWrite: false,
        side: DoubleSide,
        ...(over
          ? {
              transparent: true,
              blending: CustomBlending,
              blendEquation: AddEquation,
              blendSrc: OneFactor,
              blendDst: OneMinusSrcAlphaFactor,
            }
          : { blending: NoBlending }),
      });
    const base = pass(
      `${GLSL_NOISE}${GLSL_BASE} uniform float uSize; layout(location = 0) out vec4 o; void main(){ o = vec4(loose(gl_FragCoord.xy/uSize), 0., 0., 1.); }`,
      { uSize: size },
    );
    // New snow sinks into a print and rounds its edges. One step of the picture is 1/255, so fractions are carried by dice.
    const bury = pass(
      /* glsl */ `${GLSL_NOISE}${GLSL_BASE}
      uniform float uSize; uniform sampler2D tMap; uniform vec2 uAt; uniform vec3 uFall; layout(location = 0) out vec4 o;
      vec2 at(ivec2 c){ return texelFetch(tMap, clamp(c, ivec2(0), ivec2(uSize) - 1), 0).rg; }
      void main(){
        ivec2 c = ivec2(uAt) + ivec2(gl_FragCoord.xy); vec2 m = at(c);
        vec2 s = mix(m, (at(c+ivec2(1,0)) + at(c-ivec2(1,0)) + at(c+ivec2(0,1)) + at(c-ivec2(0,1)))*.25, uFall.y);
        float level = uFall.x/255.;
        s.g = max(0., s.g - level); s.r += clamp(loose(vec2(c)/uSize) - s.r, -level*1.5, level*1.5);
        o = vec4(floor(s*255. + hash12(vec2(c) + uFall.z)*.999)/255., 0., 1.);
      }`,
      { uSize: size, tMap: { value: null }, uAt: { value: new Vector2() }, uFall: { value: new Vector3() } },
    );
    const copy = pass(
      'uniform sampler2D tMap; uniform vec2 uAt; layout(location = 0) out vec4 o; void main(){ o = texelFetch(tMap, ivec2(gl_FragCoord.xy - uAt), 0); }',
      { uSize: size, tMap: { value: null }, uAt: { value: new Vector2() } },
    );
    const resample = pass(
      'uniform sampler2D tMap; uniform vec2 uAt; layout(location = 0) out vec4 o; void main(){ o = texture(tMap, gl_FragCoord.xy*uAt); }',
      { uSize: size, tMap: { value: null }, uAt: { value: new Vector2() } },
    );
    const prints = pass(STAMP_FS, { uSize: size }, STAMP_VS, true);
    const picture = pass(
      CANVAS_FS,
      {
        uSize: size,
        tPic: { value: null },
        uDepth: { value: 1 },
        uSoft: { value: 2 },
        uPlace: { value: new Vector4() },
        uTurn: { value: 0 },
      },
      /* glsl */ `
      uniform vec4 uPlace; uniform float uTurn; out vec2 vUv;
      void main(){ vUv = position.xy*.5 + .5; vec2 q = position.xy*.5*uPlace.zw; q.y = -q.y; float c = cos(uTurn), s = sin(uTurn);
        gl_Position = vec4((uPlace.xy + vec2(q.x*c + q.y*s, -q.x*s + q.y*c)) / ${PLAN_HALF.toFixed(1)}, 0., 1.); }`,
      true,
    );

    const tri = new BufferGeometry();
    tri.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const corners = new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3),
      order = [0, 1, 2, 2, 1, 3];
    const quad = new BufferGeometry();
    quad.setAttribute('position', corners);
    quad.setIndex(order);
    const many = new InstancedBufferGeometry();
    many.setAttribute('position', corners);
    many.setIndex(order);
    const iPlace = new InstancedBufferAttribute(new Float32Array(BATCH * 4), 4).setUsage(DynamicDrawUsage),
      iKind = new InstancedBufferAttribute(new Float32Array(BATCH * 4), 4).setUsage(DynamicDrawUsage);
    many.setAttribute('iPlace', iPlace);
    many.setAttribute('iKind', iKind);
    many.instanceCount = 0;
    const mesh = new Mesh(tri, base);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const draw = (geometry, material, rt) => {
      const old = renderer.getRenderTarget(),
        clear = renderer.autoClear;
      mesh.geometry = geometry;
      mesh.material = material;
      renderer.autoClear = false;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.setRenderTarget(old);
      renderer.autoClear = clear;
    };

    // ---- prints waiting to be drawn, and a short memory of them in case the graphics context is lost
    const log = new Float32Array(LOG * 8);
    let logged = 0,
      queued = 0,
      foot = 1,
      seconds = 0,
      burying = 1;
    const left = new Float32Array(TILES * TILES),
      due = new Float32Array(TILES * TILES); // per tile: levels still to be buried; levels fallen since its last visit
    const pictures = [],
      closing = [];
    let flood = 0,
      tile = 0,
      extra = 0,
      owed = 0;
    const touchTiles = (x, z, r, depth) => {
      const f = (v) => Math.max(0, Math.min(TILES - 1, Math.floor((v / (2 * PLAN_HALF) + 0.5) * TILES)));
      for (let j = f(z - r); j <= f(z + r); j++)
        for (let i = f(x - r); i <= f(x + r); i++) left[j * TILES + i] = Math.max(left[j * TILES + i], 275 * depth);
    };
    const put = (x, z, r, h, depth, kind, side) => {
      if (queued === BATCH) flush();
      iPlace.setXYZW(queued, x, z, r, h);
      iKind.setXYZW(queued, depth, kind, side, 0);
      queued++;
    };
    const flush = () => {
      if (!queued) return;
      iPlace.needsUpdate = iKind.needsUpdate = true;
      many.instanceCount = queued;
      queued = 0;
      draw(many, prints, map);
    };
    const press = (p) => {
      picture.uniforms.tPic.value = p.texture;
      picture.uniforms.uDepth.value = p.depth;
      picture.uniforms.uTurn.value = p.heading;
      picture.uniforms.uPlace.value.set(p.x, p.z, p.w, p.h);
      picture.uniforms.uSoft.value = Math.log2(Math.max(1, (p.texture.image.width / p.w) * 0.02)); // the lip is about .02 wide
      draw(quad, picture, map);
      touchTiles(p.x, p.z, Math.hypot(p.w, p.h) / 2, p.depth);
    };

    extend(ctx.snow, {
      stamp({ x, z, r = 0.04, depth = 1, h = 0, shape = 'round', side = 0, cloven = r <= 0.045 } = {}) {
        if (!(Math.hypot(x, z) < PLAN_HALF)) return;
        const kind = shape === 'hoof' && !cloven ? SHAPES.horse : (SHAPES[shape] ?? 0);
        if (!side) side = foot = -foot;
        put(x, z, r, h, depth, kind, side);
        touchTiles(x, z, r * 1.6, depth);
        log.set([x, z, r, h, depth, kind, side, seconds], (logged++ % LOG) * 8);
      },
      stampCanvas(canvas, { x, z, w, h, heading = 0, depth = 1 } = {}) {
        const texture = new CanvasTexture(canvas);
        texture.minFilter = LinearMipmapLinearFilter;
        texture.generateMipmaps = true;
        pictures.push({ texture, canvas, x, z, w, h, heading, depth, at: seconds, waiting: true });
        if (pictures.length > 6) {
          const i = pictures.findIndex((p) => !p.waiting);
          if (i >= 0) pictures.splice(i, 1);
        }
      },
      smooth(where) {
        if (where) closing.push({ x: where.x, z: where.z, r: where.r ?? 0.3, t: 0 });
        else flood = 1;
      },
    });

    const paint = () => draw(tri, base, map);
    paint();
    const off = [
      // what comes down again lies on top
      bus.on('shake', ({ strength = 1 }) => {
        extra += 26 * strength;
      }),
      bus.on('context:restored', () => {
        // draw the prints of the last minutes again, as far as they would be buried by now
        paint();
        const n = Math.min(logged, LOG);
        const faded = (depth, at) => depth - ((seconds - at) / BURIED_IN) * burying;
        for (const p of pictures)
          if (!p.waiting && faded(p.depth, p.at) > 0.05) {
            const t = new CanvasTexture(p.canvas);
            t.minFilter = LinearMipmapLinearFilter;
            t.generateMipmaps = true;
            press({ ...p, texture: t, depth: faded(p.depth, p.at) });
            t.dispose();
          }
        for (let i = logged - n; i < logged; i++) {
          const o = (i % LOG) * 8,
            d = faded(log[o + 4], log[o + 7]);
          if (d > 0.05) put(log[o], log[o + 1], log[o + 2], log[o + 3], d, log[o + 5], log[o + 6]);
        }
        flush();
      }),
      bus.on('quality', () => {
        const n = wanted();
        if (n === map.width) return;
        const old = map;
        map = target(n);
        scratch.dispose();
        scratch = target(n / TILES);
        size.value = n;
        resample.uniforms.tMap.value = old.texture;
        resample.uniforms.uAt.value.set(1 / n, 1 / n);
        draw(tri, resample, map);
        u.uSnowMap.value = map.texture;
        old.dispose();
      }),
    ];

    const live = {
      map: () => map,
      passes: 0,
      // on a slow machine the world moves in several steps for one picture
      update(dt) {
        owed += dt;
      },
      prepass() {
        const dt = owed;
        owed = 0;
        seconds += dt;
        for (let i = closing.length - 1; i >= 0; i--) {
          const c = closing[i];
          c.t += dt;
          put(c.x, c.z, c.r, 0, Math.min(1, dt * 3.5), SHAPES.smooth, 1);
          if (c.t > 1.4) closing.splice(i, 1);
        }
        for (const p of pictures)
          if (p.waiting) {
            press(p);
            p.waiting = false;
            p.texture.dispose();
            live.passes++;
          }
        if (queued) {
          flush();
          live.passes++;
        }
        // twelve minutes in calm weather, seven in heavy fall, half an hour on a clear night
        burying = 0.35 + 1.3 * ctx.snow.falling + (extra > 0 ? 10 : 0);
        extra = Math.max(0, extra - dt * 3.5);
        if (flood > 0) flood = Math.max(0, flood - dt / 2.5);
        const fall = dt * (flood > 0 ? 120 : (255 / BURIED_IN) * burying);
        for (let i = 0; i < due.length; i++) if (left[i] > 0) due[i] += fall;
        for (let i = 0; i < due.length; i++) {
          tile = (tile + 1) % due.length;
          if (due[tile] < 1 || left[tile] <= 0) continue;
          const n = scratch.width,
            x = (tile % TILES) * n,
            y = Math.floor(tile / TILES) * n,
            step = Math.min(40, due[tile]);
          bury.uniforms.tMap.value = map.texture;
          bury.uniforms.uAt.value.set(x, y);
          bury.uniforms.uFall.value.set(step, 0.02, (seconds * 7.3) % 512);
          draw(tri, bury, scratch);
          copy.uniforms.tMap.value = scratch.texture;
          copy.uniforms.uAt.value.set(x, y);
          map.viewport.set(x, y, n, n);
          draw(tri, copy, map);
          map.viewport.set(0, 0, map.width, map.height);
          left[tile] -= step;
          due[tile] = left[tile] > 0 ? due[tile] - step : 0;
          live.passes += 2;
          break;
        }
      },
      dispose() {
        for (const f of off) f();
        for (const d of [map, scratch, tri, quad, many, base, bury, copy, resample, prints, picture]) d.dispose();
        for (const p of pictures) p.texture.dispose();
      },
    };
    return live;
  },
};
