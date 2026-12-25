import { InstancedBufferGeometry, InstancedBufferAttribute, BufferAttribute, DynamicDrawUsage, Mesh } from 'three';

// Small bare feet in fresh snow. The picture of the snow is too coarse for a child's toes (one of its texels is as wide as a toe), so each print gets
// a little quad of its own, laid on the snow and shaded as the hollow it is. One draw call, two triangles a print, none while nobody is near.
//
//   const feet = tracks(ctx);  feet.add({ x, z, r, h, side });  feet.update();     r: half the length of the foot; h: where it points; side 1 right, -1 left
const STAY = [300, 420]; // seconds until the wind has filled one: from, to

const VERT_PARS = /* glsl */ `in vec4 iAt, iFoot; in vec2 iSlope; out vec4 vFoot; flat out vec4 vWay2;`;
const VERT = /* glsl */ `
vec2 co = vec2(cos(iAt.w), sin(iAt.w)), at2 = vec2(position.x*co.x + position.z*co.y, -position.x*co.y + position.z*co.x)*iFoot.x;
wp = vec3(iAt.x + at2.x, iAt.y + dot(at2, iSlope) + .0014, iAt.z + at2.y); wn = normalize(vec3(-iSlope.x, 1., -iSlope.y));
float since = uTime - iFoot.z; vFoot = vec4(position.xz, iFoot.y, smoothstep(0., .16, since)*(1. - smoothstep(${STAY[0]}., ${STAY[1]}., since))); vWay2 = vec4(co, iFoot.xw);
`;
const FRAG_PARS = /* glsl */ `
in vec4 vFoot; flat in vec4 vWay2;
float oval2(vec2 p, vec2 c, vec2 r){ p = (p - c)/r; return (length(p) - 1.)*min(r.x, r.y); }
float join(float a, float b, float k){ float h = clamp(.5 + .5*(b - a)/k, 0., 1.); return mix(b, a, h) - k*h*(1. - h); }
/** Distance to the outline of a foot, half its length being 1; +y toes, +x the inner side. */
float foot(vec2 p){
  float d = oval2(p, vec2(.00, -.66), vec2(.235, .285)); vec2 a = p - vec2(-.055, -.62), b = vec2(-.015, .80); float t = clamp(dot(a, b)/dot(b, b), 0., 1.);
  d = join(d, length(a - b*t) - mix(.165, .20, t), .16); d = join(d, oval2(p, vec2(.015, .27), vec2(.345, .245)), .14);
  float toes = oval2(p, vec2(.235, .765), vec2(.125, .165));
  toes = min(toes, oval2(p, vec2(.030, .835), vec2(.078, .105))); toes = min(toes, oval2(p, vec2(-.095, .795), vec2(.072, .095))); toes = min(toes, oval2(p, vec2(-.205, .715), vec2(.066, .086))); toes = min(toes, oval2(p, vec2(-.300, .610), vec2(.060, .076)));
  return min(d, toes);
}
float hollow2(float d){ return -smoothstep(.015, -.135, d) + .30*exp(-pow(max(d - .05, 0.)/.085, 2.))*smoothstep(-.02, .06, d); }
vec3 gFoot = vec3(1.);
`;
const SURFACE = /* glsl */ `
vec2 fp = vec2(vFoot.x*vFoot.z, vFoot.y); fp += vnoised(vec3(vFoot.xy*3.1, vWay2.w*37.)).yz*.012;
float fd = foot(fp), fe = .035, fh = hollow2(fd); if (fd > .30 || vFoot.w < .01) discard;
vec2 fg = vec2(hollow2(foot(fp + vec2(fe, 0.))) - fh, hollow2(foot(fp + vec2(0., fe))) - fh)*(.32*vFoot.w/fe); fg.x *= vFoot.z;
vec2 fs = vec2(fg.x*vWay2.x + fg.y*vWay2.y, -fg.x*vWay2.y + fg.y*vWay2.x); n = normalize(vec3(n.x/n.y - fs.x, 1., n.z/n.y - fs.y));
diffuseColor.a = smoothstep(.30, .12, fd)*smoothstep(0., .4, vFoot.w); s.snow = 1.; s.snowable = 0.; float deep = clamp(-fh, 0., 1.)*vFoot.w; s.ao = 1. - .25*deep;
gFoot = mix(vec3(1.), vec3(.47, .61, .88), deep*.85)*mix(vec3(1.), vec3(1.06, 1.04, 1.), clamp(fh*3., 0., 1.));
`;

export function tracks(ctx, max = 40) {
  const geo = new InstancedBufferGeometry(),
    buf = (n) => new InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(DynamicDrawUsage),
    iAt = buf(4),
    iFoot = buf(4),
    iSlope = buf(2);
  geo.setAttribute('position', new BufferAttribute(new Float32Array([-0.8, 0, -1.3, 0.8, 0, -1.3, 0.8, 0, 1.3, -0.8, 0, 1.3]), 3));
  geo.setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
  geo.setIndex([0, 2, 1, 0, 3, 2]);
  geo.setAttribute('iAt', iAt);
  geo.setAttribute('iFoot', iFoot);
  geo.setAttribute('iSlope', iSlope);
  geo.instanceCount = 0;
  const mat = ctx.mat.make({
    name: 'yokai-tracks',
    params: { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 },
    vertexPars: VERT_PARS,
    vertexWorld: VERT,
    fragPars: FRAG_PARS,
    surface: SURFACE,
    final: 'outgoingLight *= gFoot;',
    depth: false,
  });
  const mesh = new Mesh(geo, mat);
  mesh.name = 'yokai-tracks';
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  ctx.scene.add(mesh);
  let next = 0,
    count = 0,
    last = -1e9,
    cx = 0,
    cz = 0;
  return {
    mesh,
    add({ x, z, r = 0.022, h = 0, side = 1 }) {
      const T = ctx.terrain,
        e = r * 0.8,
        i = next;
      next = (next + 1) % max;
      count = Math.min(max, count + 1);
      last = ctx.engine.time;
      cx = x;
      cz = z;
      iAt.setXYZW(i, x, T.heightAt(x, z), z, h);
      iFoot.setXYZW(i, r, side, last, Math.random());
      iSlope.setXY(i, (T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), (T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e));
      geo.instanceCount = count;
      iAt.needsUpdate = iFoot.needsUpdate = iSlope.needsUpdate = true;
    },
    /** Seen from nearby only; from further off the dents in the picture of the snow are enough. */
    update() {
      if (!count) return;
      const c = ctx.camera.position;
      if (ctx.engine.time - last > STAY[1]) {
        count = next = 0;
        mesh.visible = false;
        return;
      }
      mesh.visible = Math.hypot(c.x - cx, c.z - cz) < 6.5;
    },
  };
}
