import { BufferAttribute, BufferGeometry, Mesh, Sphere, Vector3 } from 'three';
import { TAU, lerp, rng } from '../../../core/random.js';

// Clear glass for small things: balls with snow falling in them, and flat panes with frost in their corners. One draw call for all of a piece, drawn after
// everything solid. Hide it while nobody is near.
//
//   const g = new Glass(ctx, { name: 'midway:glass', balls: [{ at, r }], panes: [{ at, right, up, w, h }], flakes: 40 })      everything in the world; right and up are unit vectors
//   g.show(true)     g.stir(1)  whirls what lies in the balls     g.update(dt)     g.dispose()
const VERT = /* glsl */ `
  if (aKind.w > 1.5) { // a flake: sinks slowly, drifts round, is gone before it starts again, and every one takes its own time
    float life = 7. + 6.*aKind.x, t = fract(uTime/life + aKind.y), h = mix(.82, -.36, t);
    h = clamp(h + uStir*(sin(uTime*(1.7 + aKind.x) + aKind.z*40.)*.5 + .35), -.36, .86);
    float a = aKind.z*6.2831 + uTime*(.10 + .12*aKind.x) + uSwirl*(.6 + .8*aKind.x), q = sqrt(max(0., .90 - h*h))*sqrt(aKind.y*.93 + .05);
    vec3 c = aHub.xyz + vec3(sin(a)*q, h, cos(a)*q)*aHub.w; float size = smoothstep(0., .16, t)*(1. - smoothstep(.93, 1., t))*(.8 + .5*aKind.x);
    vec3 rt = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    wp = c + (rt*position.x + up*position.y)*.028*aHub.w*size; wn = normalize(cameraPosition - c);
  }
  vPart = vec4(aKind.w > 1.5 ? position.xy : aKind.xy, aKind.zw); vMid = aHub;`;
const FINAL = /* glsl */ `
  if (vPart.w > 1.5) {
    float d = dot(vPart.xy, vPart.xy); if (d > 1.) discard;
    outgoingLight = vec3(.90, .94, 1.)*(uSkyColor*1.1 + uSunColor*.16 + vec3(1., .72, .40)*uLamp*.8); diffuseColor.a = .95*(1. - smoothstep(.55, 1., d));
  } else {
    bool flatOne = vPart.w > .5;
    vec3 m = flatOne ? normalize(vWN) : normalize(p - vMid.xyz); float c0 = clamp(abs(dot(m, v)), 0., 1.), f = .035 + .965*pow(1. - c0, flatOne ? 5. : 4.2);
    vec3 r = reflect(-v, m); float up = clamp(r.y*.5 + .5, 0., 1.);
    vec3 sky = mix(uGroundColor*.7, uSkyColor*1.25, smoothstep(.35, .75, up)) + vec3(1., .66, .34)*uLamp*.35*smoothstep(0., .8, r.z);
    vec3 light = uSkyColor*1.5 + uSunColor*.35 + vec3(1., .72, .42)*uLamp*1.4;
    if (flatOne) { // a pane: two slanting gleams that wander as one passes, and flowers of ice that grow from the edges
      vec2 e = vPart.xy; float w = vPart.z, h = vMid.w, s = e.x*w + e.y*h*.55 + dot(v, normalize(cross(vec3(0., 1., 0.), m)))*.22;
      float gleam = smoothstep(.030, .018, abs(s - .02)) + .6*smoothstep(.012, .004, abs(s - .075));
      float edge = min(min((.5 - abs(e.x))*w, (.5 - abs(e.y))*h), .1), grow = vnoise(p*46.)*.6 + vnoise(p*120.)*.4;
      float ice = smoothstep(.052, .0, edge + (grow - .45)*.045) * (.35 + .65*uSnowCover)*(.55 + .45*vnoise(p*300.));
      vec3 add = sky*f + light*gleam*.055; float a = clamp(f*.75 + gleam*.03, 0., 1.);
      vec3 cold = (uSkyColor*.95 + uSunColor*.22 + vec3(1., .74, .46)*uLamp*.55)*.8;
      outgoingLight = mix(add, cold, ice*.62)/max(mix(a, 1., ice*.62), .02); diffuseColor.a = mix(a, 1., ice*.62);
    } else { // a ball of clear glass over water: its rim gathers the sky, a small window stands in it, the far side glints back
      vec3 k = normalize(vec3(-.42, .62, .66)), kx = normalize(cross(vec3(0., 1., 0.), k)), ky = cross(k, kx); vec2 w = vec2(dot(r, kx), dot(r, ky))/max(dot(r, k), .05);
      float win = step(0., dot(r, k))*(1. - smoothstep(.17, .20, abs(w.x)))*(1. - smoothstep(.22, .25, abs(w.y)))*smoothstep(.012, .03, abs(w.x))*smoothstep(.012, .03, abs(w.y));
      float back = pow(clamp(dot(refract(-v, m, .75), normalize(vec3(.42, -.62, -.4))), 0., 1.), 26.);
      vec3 add = sky*f + light*(win*.42 + back*.20) + mix(uSkyColor, vec3(1., .7, .4), uLamp)*pow(1. - c0, 2.)*.10;
      float a = clamp(f*.75 + win*.30 + .06*pow(1. - c0, 2.), 0., 1.);
      outgoingLight = add/max(a, .02); diffuseColor.a = a;
    }
  }`;

function build({ balls = [], panes = [], flakes = 40, name }) {
  const p = [],
    n = [],
    hub = [],
    kind = [],
    idx = [],
    r = rng(name),
    square = (base) => idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; // prettier-ignore
  for (const { at, r: R } of balls)
    for (let i = 0; i < flakes; i++) {
      const s = [r(), r(), r(), 2],
        b = p.length / 3;
      for (const [x, y] of corners) {
        p.push(x, y, 0);
        n.push(0, 0, 1);
        hub.push(...at, R);
        kind.push(...s);
      }
      square(b);
    }
  const N = 30,
    M = 10;
  for (const { at, r: R } of balls) {
    const b = p.length / 3;
    for (let j = 0; j <= M; j++)
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * TAU,
          e = lerp(-0.62, Math.PI / 2, j / M), //  only what stands above the collar
          c = Math.cos(e),
          v = [Math.sin(a) * c, Math.sin(e), Math.cos(a) * c];
        p.push(...v.map((q, w) => at[w] + q * R));
        n.push(...v);
        hub.push(...at, R);
        kind.push(0, 0, 0, 0);
      }
    for (let j = 0; j < M; j++)
      for (let i = 0; i < N; i++) {
        const a = b + j * (N + 1) + i,
          d = a + N + 1;
        idx.push(a, a + 1, d + 1);
        if (j < M - 1) idx.push(a, d + 1, d);
      }
  }
  for (const { at, right, up, w, h } of panes) {
    const b = p.length / 3,
      m = new Vector3(...right).cross(new Vector3(...up)).toArray();
    for (const [x, y] of corners) {
      p.push(...at.map((q, i) => q + (right[i] * x * w) / 2 + (up[i] * y * h) / 2));
      n.push(...m);
      hub.push(...at, h);
      kind.push(x / 2, y / 2, w, 1);
    }
    square(b);
  }
  const g = new BufferGeometry();
  for (const [q, list, size] of [['position', p, 3], ['normal', n, 3], ['aHub', hub, 4], ['aKind', kind, 4]]) g.setAttribute(q, new BufferAttribute(new Float32Array(list), size)); // prettier-ignore
  g.setIndex(idx);
  const mid = [...balls, ...panes].reduce((s, q) => s.add(new Vector3(...q.at)), new Vector3()).divideScalar(balls.length + panes.length);
  g.boundingSphere = new Sphere(
    mid,
    Math.max(...[...balls, ...panes].map((q) => mid.distanceTo(new Vector3(...q.at)) + (q.r ?? Math.hypot(q.w, q.h)))),
  );
  return g;
}

export class Glass {
  constructor(ctx, o) {
    this.ctx = ctx;
    this.U = { uSwirl: { value: 0 }, uStir: { value: 0 } };
    this.material = ctx.mat.make({
      name: 'stampede-glass',
      params: { transparent: true, premultipliedAlpha: true, depthWrite: false, side: o.two ? 2 : 0 },
      uniforms: this.U,
      depth: false,
      vertexPars: 'in vec4 aHub; in vec4 aKind; uniform float uSwirl, uStir; out vec4 vPart; out vec4 vMid;',
      vertexWorld: VERT,
      fragPars: 'in vec4 vPart; in vec4 vMid;',
      surface: 's.snowable = 0.; s.rough = .4; s.albedo = vec3(.02);',
      final: FINAL,
    });
    const m = (this.mesh = new Mesh(build(o), this.material));
    m.name = o.name;
    m.matrixAutoUpdate = false;
    m.renderOrder = 6;
    m.visible = false;
    ctx.scene.add(m);
    this.whirl = 0;
  }
  show(on) {
    this.mesh.visible = on;
  }
  stir(k = 1) {
    this.whirl = Math.max(this.whirl, k);
  }
  update(dt) {
    const e = Math.max(this.whirl, this.ctx.shaker.energy);
    this.whirl *= Math.exp(-dt / 2.2);
    this.U.uStir.value += (e - this.U.uStir.value) * (1 - Math.exp(-3 * dt));
    this.U.uSwirl.value += e * dt * 2.4;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
