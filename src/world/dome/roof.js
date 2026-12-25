// The saddle: a net of steel cables with light concrete panels on it, and snow in the dip. It never comes off. To let somebody look in, it clears like a
// window that has been breathed on, and what stays are the cables, a sheen of glass and some frost along the ring.
//
// One surface, drawn by two materials that share the work point by point: where it is frosted through, the solid one draws it, with depth; where it is on its
// way or clear, the other one, which lets through what lies behind and leaves the depth to that (so the lens focuses on the ice, not on the pane). The plan from
// above, the shadows and the camera know a third one (shut), which never clears: the snow goes on falling on the roof.
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, Vector4 } from 'three';
import { DOME, GROUND } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { smoothstep } from '../../core/random.js';
import { ROOF_R, TAU, saddle } from './outline.js';

const f = (x) => x.toFixed(4);
/** Panels: 24 across, laid along the cables. */
const CELL = (2 * DOME.r) / 24;

function surfaceOf(rows, n) {
  const p = [0, saddle(0, 0), 0],
    q = [0, 1, 0],
    idx = [];
  for (let j = 1; j <= rows; j++)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        r = (ROOF_R * j) / rows,
        x = Math.sin(a) * r,
        z = Math.cos(a) * r,
        gx = (2 * (DOME.high - DOME.mid) * x) / DOME.r ** 2,
        gz = (-2 * (DOME.mid - DOME.low) * z) / DOME.r ** 2,
        l = Math.hypot(gx, 1, gz);
      p.push(x, saddle(x, z), z);
      q.push(-gx / l, 1 / l, -gz / l);
    }
  const at = (j, i) => (j ? 1 + (j - 1) * n + (i % n) : 0);
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < n; i++) {
      idx.push(at(j, i), at(j + 1, i), at(j + 1, i + 1));
      if (j) idx.push(at(j, i), at(j + 1, i + 1), at(j, i + 1));
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(q), 3));
  g.setIndex(new BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

const PARS = /* glsl */ `
uniform vec4 uFrost;  // where it began to clear (x, z), how far it has come, and whether it makes way for the lens
uniform float uGone;  // 1: clear all over, and the net steps back too
float gA = 1., gNet = 0., gFar = 0.;
/** 1 frosted through .. 0 clear: from one spot outward, with an edge like breath on a pane. */
float frostAt(vec3 q, vec3 p){
  float d = length(q.xz - uFrost.xy), F = 1.;
  if (uFrost.z > -.99) {
    float n = ((fbm(vec3(q.xz*1.15, 3.1)) - .5)*2.0 + (vnoise(vec3(q.xz*5.3, 7.7)) - .5)*.36)*min(d, 1.);
    F = smoothstep(0., .95, d + n - uFrost.z);
  }
  if (uFrost.w > 0.) F *= mix(1., smoothstep(.14, .46, distance(p, cameraPosition)), uFrost.w);
  return max(F, smoothstep(${f(ROOF_R - 0.075)}, ${f(ROOF_R - 0.06)}, length(q.xz)));
}
/** How much of a pixel px wide is covered by a line that reaches w to each side of d = 0. Exact, so a line thinner than a pixel grows paler and is never dots. */
float line(float d, float w, float px){ px = px*1.25 + 1e-5; return clamp((min(w, d + .5*px) - max(-w, d - .5*px))/px, 0., 1.); }
vec2 gWide; // the size of a pixel on the roof, along each set of cables
float net(vec2 e, float w){ return max(line(e.x, w, gWide.x), line(e.y, w, gWide.y)); }
/** A jackrabbit crossed the roof last night. */
float hops(vec2 q, float s){
  float x = q.x + 2.9, k = floor(x/.31); if (k < 0. || k > 17.) return 0.;
  float mid = (k + .5)*.31 - 2.9, way = -.55 + .42*sin(mid*.8 + s), turn = .336*cos(mid*.8 + s);
  vec2 d = vec2(q.x - mid, q.y - way); d = vec2(d.x + d.y*turn, d.y - d.x*turn);
  vec2 a = vec2(d.x - .045, abs(d.y) - .021), b = d + vec2(.045, -.004), c = d + vec2(.015, .005);
  return smoothstep(1.15, .75, min(length(a/vec2(.026, .0105)), min(length(b/vec2(.0105, .008)), length(c/vec2(.0105, .008)))));
}
`;

const SURFACE = /* glsl */ `
float R = length(q.xz), F = frostAt(q, p);
#ifdef CLEARING
  if (F >= .996) discard;
#else
  if (F < .996) discard;
#endif
vec2 cell = q.xz/${f(CELL)}, id = floor(cell), e = (.5 - abs(fract(cell) - .5))*${f(CELL)}; // e: how far to the next seam
gWide = fwidth(q.xz);
float seam = net(e, .0045), near = lodf(.03), h1 = hash12(id + 3.7), knot = length(e);
vec3 panel = vec3(.665,.685,.70)*(.95 + .09*h1*lodf(.2))*(.95 + .10*fbm2(q*2.3));
s.rough = .82;
if (gl_FrontFacing) {
  vec4 gr = vnoised(ODD*q*150.);
  s.dq += (gr.yzw*(.00035*150.*lodf(.007)))*ODD;
  panel *= mix(1., .95 + .10*gr.x, lodf(.007));
  panel *= 1. - .10*smoothstep(.05, .0, min(e.x, e.y))*lodf(.05); // rain has run along the seams
  s.height -= .0035*smoothstep(.011, .003, min(e.x, e.y))*lodf(.0085);
  panel = mix(panel, vec3(.34,.36,.385), seam*.62);
  // a clamp wherever two cables cross
  float cl = smoothstep(.0165, .0145, knot)*lodf(.014), bolt = smoothstep(.006, .0045, knot)*lodf(.007);
  panel = mix(panel, vec3(.45,.47,.50) - .22*bolt, cl); s.metal = .45*cl; s.rough = mix(s.rough, .58, cl); s.height += .003*cl;
  // the way down for whoever clears the drains: a hatch, light round its lid
  vec2 hq = q.xz - vec2(-2.594, -1.21); float hm = max(abs(hq.x), abs(hq.y)), lid = smoothstep(.098, .094, hm)*lodf(.05);
  if (lid > 0.) {
    float gap = smoothstep(.006, .003, abs(hm - .086))*lodf(.01), bar = smoothstep(.007, .005, abs(hq.y - .052))*step(abs(hq.x), .036);
    panel = mix(panel, vec3(.50,.52,.54)*(.94 + .1*vnoise(q*60.)), lid); panel = mix(panel, vec3(.72,.10,.07), bar*lid);
    s.metal = mix(s.metal, .55, lid); s.rough = mix(s.rough, .5, lid); s.height += lid*.012 + bar*.004 - gap*.006; s.emissive += vec3(1.,.62,.28)*gap*lid*uLamp*1.6;
  }
  // snow gathers in the trough and along the low sides, the wind keeps the high ends clean
  float u = q.x/${f(DOME.r)}, w = q.z/${f(DOME.r)}, th = mix(1.32, .12, uSnowCover);
  vec4 dn = vnoised(vec3(q.x*2.1 + q.z*.7, 1.7, q.z*1.15)); float wind = fbm2(vec3(q.x*.8 + q.z*.3, 5.1, q.z*.45));
  float deep = exp(-u*u*4.6)*.98 + (wind - .5)*.75 + (dn.x - .5)*.28 + .16*smoothstep(.72, .95, abs(w)) + (vnoise(q*13.) - .5)*.07*lodf(.08) - .02*min(e.x, e.y)/.17;
  float sn = smoothstep(th, th + .20, deep)*smoothstep(${f(ROOF_R - 0.02)}, ${f(ROOF_R - 0.12)}, R)*smoothstep(.55, .97, F)*(1. - lid*.9);
  float hop = near > 0. ? hops(q.xz, .4)*sn*near : 0.;
  s.height += .020*sn - .0075*hop;
  s.dq += vec3(dn.y*2.1, 0., dn.y*.7 + dn.w*1.15)*.016*sn;
  s.snow = sn; s.snowable = 0.;
  gHop = hop;
} else {
  // from inside: panels in the shade, and the cables on this side of them
  panel = vec3(.23,.22,.215)*(.9 + .2*h1);
  float two = net(abs(e - .02), .004);
  panel = mix(panel, vec3(.46,.45,.44), max(two, smoothstep(.022, .02, knot)*lodf(.02)));
}
#ifdef CLEARING
  // crystals: the edge is made of feathers, not of mist
  float fe = vnoise(ODD*q*23. + 4.*vnoise(q*7.)), fi = vnoise(ODD*q*71.);
  float a = clamp(F + (fe*.65 + fi*.35 - .5)*2.2*F*(1. - F), 0., 1.); a = a*a*(3. - 2.*a);
  float corner = smoothstep(.115, .0, min(e.x, e.y))*smoothstep(.17, .0, max(e.x, e.y))*lodf(.12), edge = mix(.75, .34, uGone);
  float rime = smoothstep(${f(ROOF_R)} - edge, ${f(ROOF_R - 0.02)}, R + (fe - .5)*edge*.6);
  float stay = clamp(corner*.34*(.4 + fe)*(1. - .85*uGone) + rime*rime*mix(.62, .5, uGone)*(.6 + .5*fi), 0., .8);
  // The net. Once the whole roof is clear it steps back, so that the floor can be seen: every second cable goes, the others grow thin, dark and faint
  // toward the middle. Out along the ring they still draw the saddle. From further off nobody looks at the floor: there the net stays strong enough to
  // say that this is a roof of glass, and not a bowl under the open sky.
  gFar = smoothstep(5.5, 14., distance(p, cameraPosition))*uGone;
  vec2 e2 = (.5 - abs(fract(cell*.5) - .5))*${f(CELL * 2)};
  float wide = mix(.0062, mix(.0036, .0088, gFar), uGone), out1 = smoothstep(1.2, 3.9, R), all = net(e, wide), main = net(e2, wide);
  float clamps = mix(smoothstep(.0165, .0145, knot), smoothstep(.0135, .0115, length(e2)), uGone)*lodf(.02);
  float cl2 = max(mix(all, main*mix(mix(.13, .5, gFar), mix(.62, .9, gFar), out1*out1), uGone), clamps*mix(1., .35 + .5*out1, uGone));
  float ice = 1. - (1. - a)*(1. - stay);
  vec3 white = vec3(.80,.88,.95)*(.9 + .16*fi);
  gA = 1. - (1. - ice)*(1. - cl2*.94); gNet = cl2*(1. - ice)*uGone;
  s.albedo = mix(mix(white, panel, smoothstep(.45, 1., F)), vec3(.30,.32,.345), cl2*(1. - ice*.75));
  s.metal = mix(s.metal*F, .55, cl2*(1. - ice)); s.rough = mix(.14, .78, clamp(ice*1.4 + cl2*.4, 0., 1.)); s.sss = .5*ice;
#else
  s.albedo = panel;
#endif
`;

const FINAL = /* glsl */ `
if (gHop > 0.) outgoingLight *= mix(vec3(1.), vec3(.66,.77,.92), gHop*.8);
if (!gl_FrontFacing) outgoingLight = mix(s.albedo*uHouse.rgb*uHouse.a*.55, outgoingLight, .25);
#ifdef CLEARING
  outgoingLight -= reflectedLight.directDiffuse*.7*uGone; // else the last sun turns the rest of the frost into a curtain
  outgoingLight *= 1. - .62*gNet*(1. - gFar) + 1.1*gNet*gFar;
  outgoingLight += (uHouse.rgb*uHouse.a*.5 + vec3(1.,.72,.4)*uLamp*.12)*gNet*mix(.35, 1., gFar); // at night it is the hall below that lights the cables
  // a pane shows the sky at a slant, and the sun as no more than a gleam
  float graze = pow(1. - abs(dot(n, v)), 3.), sun = dot(reflectedLight.directSpecular, vec3(.333));
  vec3 shine = reflectedLight.indirectSpecular*(.5 + graze) + uSkyColor*.05*graze + reflectedLight.directSpecular*min(1., .22/max(sun, 1e-4));
  shine *= 1. - mix(.68, .3, gFar)*uGone;
  float A = clamp(gA + mix(.30, mix(.16, .30, gFar), uGone)*graze, 0., 1.);
  outgoingLight = ((outgoingLight - totalSpecular*(1. - gA))*gA + shine*(1. - gA))/max(A, .004);
  diffuseColor.a = A;
#endif
`;

export function makeRoof(ctx) {
  const uFrost = { value: new Vector4(0, 0, -1, 0) },
    uGone = { value: 0 },
    group = new Group();
  group.name = 'roof';
  group.position.set(DOME.x, GROUND, DOME.z);
  group.rotation.y = DOME.h;
  ctx.scene.add(group);

  const make = (clearing) =>
    ctx.mat.make({
      name: clearing ? 'roof-clearing' : 'roof',
      params: clearing ? { side: DoubleSide, transparent: true, depthWrite: false } : { side: DoubleSide },
      defines: clearing ? { CLEARING: 1 } : {},
      // the shimmer of a thing one points at is made for small things; over the whole saddle it would lie like searchlights
      fragPars: `${PARS}\nfloat gHop = 0.;\n#define uHoverAmt 0.`,
      surface: SURFACE,
      final: FINAL,
      uniforms: { uFrost, uGone },
      depth: false,
    });
  const g = surfaceOf(24, 144),
    solid = new Mesh(g, make(false)),
    clear = new Mesh(g, make(true));
  solid.name = 'roof:frosted';
  clear.name = 'roof:clear';
  clear.visible = false;
  for (const m of [solid, clear]) {
    m.receiveShadow = true;
    group.add(m);
  }
  // for the snow, the shadows and the camera
  const shut = new Mesh(surfaceOf(12, 72), new MeshBasicMaterial({ side: DoubleSide }));
  shut.name = 'roof:shut';
  shut.castShadow = true;
  shut.layers.set(LAYER.SHADOW);
  shut.layers.enable(LAYER.SOLID);
  group.add(shut);

  let far = 4.2;
  return {
    group,
    solid,
    clear,
    shut,
    uFrost,
    /** Where it begins to clear: a point of the building. */
    from(x, z) {
      uFrost.value.x = x;
      uFrost.value.y = z;
      far = ROOF_R + Math.hypot(x, z);
    },
    /** 0 frosted .. 1 clear */
    set(amount) {
      const c = Math.max(0, Math.min(1, amount));
      uFrost.value.z = -1 + (far + 2.05) * c;
      uGone.value = smoothstep(0.62, 1, c);
    },
    /** lens: 0..1, how much it makes way for the camera; above: is the camera outside? */
    update(amount, lens, above) {
      uFrost.value.w = lens;
      solid.visible = amount < 0.999;
      clear.visible = amount > 0.001 || lens > 0;
      clear.renderOrder = above ? 8 : -1;
    },
    dispose() {
      g.dispose();
      shut.geometry.dispose();
      shut.material.dispose();
      solid.material.dispose();
      clear.material.dispose();
      group.removeFromParent();
    },
  };
}
