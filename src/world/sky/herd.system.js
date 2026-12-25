import {
  BufferAttribute,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  ShaderMaterial,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';
import { DOME_R, HORIZON_Y } from '../../core/astro.js';
import { GLSL_NOISE } from '../../core/glsl.js';
import { LAYER } from '../../core/layers.js';
import { TAU, lerp, rng, smoothstep } from '../../core/random.js';

// The night herd. Between two and three in the morning longhorns run across the sky, made of cloud and starlight, and behind them the riders who never catch
// them. Four ride together. The fifth is late, as always, and holds on to his hat.
//
//   ctx.systems.herd.ride()    now. Resolves when the late one has gone by as well
//
// Every animal is one square on the dome, drawn from the side out of a few capsules whose legs gallop. One draw call, and one in the river, only while they run.
const CATTLE = 15,
  RIDERS = 5,
  N = CATTLE + RIDERS,
  R = DOME_R - 0.14,
  FROM = 1.62,
  TO = -1.72, //   the arc of the sky they cross, right to left, 0 straight behind the Dome
  LATE = 2.5; //   how far behind the last one rides

const VS = /* glsl */ `
attribute vec4 iAt, iHow; // along, height on the sky (angles), size, how much of it there is | gait, kind (0 a steer, 1 a rider, 2 the late one), seed, slope of the way
varying vec2 vP; varying vec4 vHow; varying float vThere; varying vec3 vW;
void main(){
  float ce = cos(iAt.y), se = sin(iAt.y), ca = cos(iAt.x), sa = sin(iAt.x);
  vec3 n = vec3(sa*ce, se, -ca*ce), left = vec3(-ca, 0., -sa), up = cross(n, left)*-1.; // left: the way they run
  if (up.y < 0.) up = -up;
  float cs = cos(iHow.w), ss = sin(iHow.w); vec2 q = position.xy*vec2(1.25, 1.); vec2 w = vec2(q.x*cs - q.y*ss, q.x*ss + q.y*cs)*iAt.z;
  vP = q; vHow = iHow; vThere = iAt.w; vec3 p = normalize(n*${R.toFixed(3)} + left*w.x + up*w.y)*${R.toFixed(3)}; vW = p;
  gl_Position = iAt.w < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix*viewMatrix*vec4(p, 1.);
}`;
// x runs forward, y up; the ground is at -.62, a steer is about 1.7 long
const FS = /* glsl */ `
varying vec2 vP; varying vec4 vHow; varying float vThere; varying vec3 vW; uniform float uTime, uGlow;
${GLSL_NOISE}
float cap(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 d = b - a, w = p - a; float t = clamp(dot(w, d)/dot(d, d), 0., 1.); return length(w - d*t) - mix(ra, rb, t); }
float blend(float a, float b, float k){ float h = max(k - abs(a - b), 0.)/k; return min(a, b) - h*h*k*.25; }
/** A leg in a gallop: a hip, a knee that folds on the way forward, a hoof that reaches out and is swept back. */
float leg(vec2 p, vec2 hip, float f, float fore, float len, float thick){
  float a = .95*sin(f) + (fore > 0. ? .22 : -.10), lift = max(cos(f), 0.), b = a - (fore > 0. ? -1.25 : 1.15)*lift*lift - .12;
  vec2 k = hip + vec2(sin(a), -cos(a))*len*.52, h = k + vec2(sin(b), -cos(b))*len*.56;
  return min(cap(p, hip, k, thick*1.55, thick), cap(p, k, h, thick, thick*.62));
}
void main(){
  if (vThere < .004) discard;
  float g = vHow.x, kind = vHow.y, seed = vHow.z, d = 9., bound = sin(g + .6); vec2 p = vP; p.y -= .060*bound; // the body rises and falls once in every bound
  float pitch = .075*cos(g + .6); p = mat2(cos(pitch), -sin(pitch), sin(pitch), cos(pitch))*p;
  float horn = 9.;
  if (kind < .5) {
    d = cap(p, vec2(-.48,.03), vec2(.28,.06), .195, .235); d = blend(d, cap(p, vec2(-.10,-.05), vec2(.18,-.03), .20, .21), .12);
    d = blend(d, cap(p, vec2(.30,.13), vec2(.60,.19), .185, .115), .12);                                 // the neck, held low
    d = blend(d, cap(p, vec2(.62,.20), vec2(.86,.03), .100, .060), .05);                                 // the head, nose down
    d = min(d, leg(p, vec2(.30,-.08), g, 1., .56, .050)); d = min(d, leg(p, vec2(.24,-.08), g + .75, 1., .56, .046));
    d = min(d, leg(p, vec2(-.46,-.06), g + 2.7, -1., .58, .056)); d = min(d, leg(p, vec2(-.52,-.06), g + 3.3, -1., .58, .052));
    float s = .10*sin(g*.5 + seed*9.); d = min(d, min(cap(p, vec2(-.66,.14), vec2(-.92,.12 + s), .030, .018), cap(p, vec2(-.92,.12 + s), vec2(-1.10,-.02 + s*1.8), .018, .040)));
    // the horns of a longhorn, wide as a gate, seen with the head turned a little to us: out, forward, and up at the tips
    vec2 o = vec2(.66,.29); horn = min(cap(p, o, o + vec2(.27,.050), .046, .038), cap(p, o + vec2(.27,.050), o + vec2(.47,.31), .038, .010));
    horn = min(horn, min(cap(p, o - vec2(.03,0.), o + vec2(-.31,.075), .046, .038), cap(p, o + vec2(-.31,.075), o + vec2(-.50,.35), .038, .010))); d = min(d, horn);
  } else {
    float late = step(1.5, kind);
    d = cap(p, vec2(-.42,.03), vec2(.26,.06), .160, .165); d = blend(d, cap(p, vec2(.28,.12), vec2(.62,.40), .145, .078), .13); d = blend(d, cap(p, vec2(.62,.42), vec2(.84,.28), .074, .042), .05); // a horse, its neck stretched
    d = min(d, cap(p, vec2(.585,.47), vec2(.60,.54), .024, .008));
    d = min(d, leg(p, vec2(.28,-.05), g, 1., .62, .041)); d = min(d, leg(p, vec2(.22,-.05), g + .8, 1., .62, .038));
    d = min(d, leg(p, vec2(-.40,-.03), g + 2.7, -1., .64, .046)); d = min(d, leg(p, vec2(-.46,-.03), g + 3.35, -1., .64, .042));
    float s = .07*sin(g + 1.); d = min(d, cap(p, vec2(-.56,.13), vec2(-.98,.05 + s), .050, .022)); d = min(d, cap(p, vec2(.30,.27), vec2(.10 - .06*bound,.36), .040, .010)); // tail and mane in the wind
    // the rider: up out of the saddle, a hat, one arm with the reins, the other one high
    vec2 q = p - vec2(0., .035*sin(g + 2.4)); d = min(d, cap(q, vec2(-.06,.20), vec2(.05,.54), .080, .092)); d = min(d, cap(q, vec2(-.05,.20), vec2(.10,-.05), .062, .040));
    d = min(d, cap(q, vec2(.06,.56), vec2(.31,.40), .036, .024)); d = min(d, length(q - vec2(.085,.71)) - .068);
    d = min(d, min(cap(q, vec2(-.055,.765), vec2(.235,.770), .017, .012), cap(q, vec2(.045,.80), vec2(.125,.80), .056, .050)));
    if (late > .5) { d = min(d, min(cap(q, vec2(.03,.56), vec2(-.08,.76), .035, .028), cap(q, vec2(-.08,.76), vec2(.05,.86), .027, .024))); }  // he holds his hat
    else {
      vec2 e = vec2(-.10,.86); d = min(d, min(cap(q, vec2(.03,.56), vec2(-.10,.66), .034, .027), cap(q, vec2(-.10,.66), e, .026, .020)));
      float sp = uTime*3.4 + seed*20.; vec2 c = e + vec2(-.05 + .05*cos(sp), .20), l = q - c; l = mat2(.97,.24,-.24,.97)*l; // a loop turns over his head
      float ring = abs(length(l*vec2(1., 2.6)) - .30)*.55; d = min(d, max(ring - .008, 0.) + .004); d = min(d, cap(q, e, c + vec2(.02,-.10), .008, .008));
    }
  }
  // cloud: full in the middle, torn at the edge, and blown out behind
  vec2 f = vP*vec2(3.4, 4.6) + vec2(uTime*1.5 + seed*31., seed*17.); float puff = vnoise(f)*.60 + vnoise(f*2.3 + 5.)*.40;
  float body = smoothstep(.030, -.085, d + (puff - .5)*.085), rim = exp(-pow((d + .010)*30., 2.));
  float wake = exp(-max(d, 0.)*6.5)*smoothstep(-.05, -.75, vP.x)*smoothstep(.55, .85, puff + .25*exp(-pow(vP.y + .35, 2.)*8.)), dust = smoothstep(.62, .95, vnoise(vP*vec2(2.6, 5.) + vec2(uTime*2.1 + seed*9., 0.)))*exp(-pow((vP.y + .60)*4.6, 2.))*smoothstep(.9, .1, abs(vP.x));
  // stars sit in it, and stay where they are on the animal
  vec2 sg = (vP + 3.)*13., ci = floor(sg), cf = fract(sg) - .5; vec2 h = hash22(ci + floor(seed*50.)); float st = exp(-dot(cf - (h - .5)*.6, cf - (h - .5)*.6)*70.)*step(.62, h.x)*(.6 + .4*sin(uTime*(1.1 + 1.6*h.y) + h.x*40.));
  float bone = smoothstep(.022, -.020, horn), a = clamp(body*(.52 + .34*puff) + rim*.16 + bone*.4 + (wake*.17 + dust*.12), 0., 1.);
  vec3 c = mix(mix(vec3(.17,.26,.56), vec3(.58,.72,1.), clamp(rim*.35 + puff*.55 + .45*smoothstep(-.35, .45, vP.y), 0., 1.)), vec3(.98,.97,.92), bone)*a*.62 + vec3(.95,.97,1.)*st*(body*.95 + rim*.6);
  float low = smoothstep(${(HORIZON_Y + 0.2).toFixed(2)}, ${(HORIZON_Y + 2.4).toFixed(2)}, vW.y), edge = smoothstep(1.24, 1.02, abs(vP.x))*smoothstep(1.2, 1.02, abs(vP.y));
  float k = vThere*uGlow*low*edge; gl_FragColor = vec4(c*k, a*k*.72);
}`;

export default {
  id: 'herd',
  order: 44,
  init(ctx) {
    const { scene, sky, u } = ctx,
      g = new InstancedBufferGeometry(),
      r = rng('night-herd');
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1.2, 0, 1, -1.2, 0, 1, 1.2, 0, -1, 1.2, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = new InstancedBufferAttribute(new Float32Array(N * 4), 4),
      how = new InstancedBufferAttribute(new Float32Array(N * 4), 4);
    at.setUsage(DynamicDrawUsage);
    how.setUsage(DynamicDrawUsage);
    g.setAttribute('iAt', at);
    g.setAttribute('iHow', how);
    g.instanceCount = N;
    const glow = { value: 1 },
      mat = new ShaderMaterial({
        name: 'night-herd',
        transparent: true,
        depthWrite: false,
        side: 2,
        blending: CustomBlending,
        blendSrc: OneFactor,
        blendDst: OneMinusSrcAlphaFactor,
        uniforms: { uTime: u.uTime, uGlow: glow },
        vertexShader: VS,
        fragmentShader: FS,
      });
    const mesh = new Mesh(g, mat);
    mesh.name = 'night-herd';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    mesh.renderOrder = -24;
    mesh.layers.enable(LAYER.REFLECT);
    scene.add(mesh);

    // the herd strings out over three lines; the riders come behind, and one of them much later
    const all = Array.from({ length: N }, (_, i) => {
      const steer = i < CATTLE,
        q = i - CATTLE,
        row = i % 3;
      return {
        kind: steer ? 0 : q === RIDERS - 1 ? 2 : 1,
        back: steer
          ? 0.2 * Math.floor(i / 3) + 0.062 * row + r.range(-0.03, 0.03)
          : q === RIDERS - 1
            ? LATE
            : 1.24 + 0.17 * q + r.range(-0.02, 0.02),
        up: steer ? (row - 1) * 0.122 + r.range(-0.02, 0.02) : (q % 2 ? 0.075 : -0.055) + r.range(-0.02, 0.02),
        size: steer ? r.range(0.8, 0.98) : 1,
        rate: r.range(0.93, 1.07),
        gait: r() * TAU,
        seed: r(),
      };
    });
    /** The road over the mountains: it climbs out of the west, bends over the Tower, and comes down over the Stampede grounds. */
    const road = (a) => 0.5 + 0.15 * Math.cos((a - 0.1) * 1.25) + 0.03 * Math.sin(a * 3.1);
    let run = null,
      next = 14,
      loop = null;

    function ride({ seconds = ctx.calm ? 50 : 29 } = {}) {
      if (run) return run.there;
      run = { t: 0, seconds, seen: false };
      run.there = new Promise((done) => (run.done = done));
      mesh.visible = true;
      loop = ctx.audio.loop('gallop', { at: [6, 5, -6], gain: 0 });
      return run.there;
    }
    function stop() {
      mesh.visible = false;
      loop?.stop();
      loop = null;
      const { done } = run;
      run = null;
      done();
    }
    ctx.eggs.define('night-herd', async () => {
      const { leg } = ctx.walk;
      if ((ctx.weather.mix?.gloom ?? 0) > 0.25 || (ctx.weather.mix?.arch ?? 0) > 0.2) ctx.weather.set('clear', 4);
      const h = sky.hour ?? 12,
        night = h > 1.9 && h < 3.2 ? null : sky.borrow(2.2, 5);
      if (ctx.view.tier !== 'desk') ctx.rig.home();
      await night?.there;
      if (leg !== ctx.walk.leg) return;
      await ride();
      night?.back(7);
    });

    return {
      ride,
      update(dt) {
        if (!run) {
          // they come by themselves in the hour between two and three, and again every few minutes
          const h = sky.hour ?? 12;
          if (h < 2 || h >= 3 || (sky.dark ?? 0) < 0.8 || !ctx.entered) return;
          if ((next -= dt) > 0 || ctx.ceremony.busy || (ctx.weather.mix?.gloom ?? 0) > 0.35) return;
          next = 200 + 160 * r();
          ride();
          return;
        }
        run.t += dt;
        const k = run.t / run.seconds,
          far = FROM - TO, //     the way of one of them
          whole = far + LATE, //  until the last one is over
          lead = FROM + 0.12 - k * whole,
          A = at.array,
          H = how.array,
          calm = ctx.calm ? 0.55 : 1;
        glow.value = smoothstep(0.35, 0.85, sky.dark ?? 0) * 1.15;
        for (let i = 0; i < N; i++) {
          const b = all[i],
            // the late one rides harder, and it does not help
            a = lead + b.back + 0.012 * Math.sin(run.t * 0.7 * b.rate + b.seed * 9),
            j = i * 4,
            e = road(a) + b.up,
            slope = (road(a - 0.05) - road(a + 0.05)) / 0.1;
          b.gait += dt * (b.kind === 2 ? 10.5 : b.kind ? 9 : 8.2) * b.rate * calm;
          A[j] = a;
          A[j + 1] = e;
          A[j + 2] = b.size;
          A[j + 3] = smoothstep(FROM, FROM - 0.32, a) * smoothstep(TO, TO + 0.34, a);
          H[j] = b.gait;
          H[j + 1] = b.kind;
          H[j + 2] = b.seed;
          H[j + 3] = Math.atan(slope * 1.1);
        }
        at.needsUpdate = how.needsUpdate = true;
        const mid = lead + 0.5,
          e = road(mid);
        if (!run.seen && lead + 1.35 < 0.75) {
          // the riders are in the picture: now they can be counted
          const q = ctx.rig.project([Math.sin(0.3) * Math.cos(e) * R, Math.sin(e) * R, -Math.cos(0.3) * Math.cos(e) * R]);
          if (q.visible) {
            run.seen = true;
            ctx.discover('night-herd');
          }
        }
        loop?.set({
          at: [Math.sin(mid) * 6, 5, -Math.cos(mid) * 6],
          gain: 0.5 * smoothstep(0, 0.12, k) * lerp(1, 0.25, smoothstep(0.55, 0.75, k)) * smoothstep(1, 0.93, k),
        });
        if (k >= 1) stop();
      },
      dispose() {
        loop?.stop();
        mesh.removeFromParent();
        g.dispose();
        mat.dispose();
      },
    };
  },
};
