import { Matrix4, Vector3, Vector4, Color, DataTexture, RGBAFormat, HalfFloatType } from 'three';
import { GLSL_NOISE } from '../../../core/glsl.js';
import { GLSL_ROOM, roomUniforms } from '../roomlight.js';
import { clamp, lerp, smoothstep, noise3, DEG } from '../../../core/random.js';
import { R } from '../../../core/layout.js';

// Light in the room, shared by the lacquer, the brass, the desk and the wall, so that each shows the others:
// the desk mirrors the base, the lacquer mirrors the desk, the gilt collar mirrors the snow above it.
//
// Two frames: WORLD (the globe stands still in it) and ROOM (x right, y up, z toward the viewer; it turns with the camera).
// The desk top is y = DESK in both while the globe stands on it.
export const DESK = -8.1;
export const RIM = -3.75; // where the glass disappears into the collar

const blank = () => {
  const t = new DataTexture(new Uint16Array(4), 1, 1, RGBAFormat, HalfFloatType);
  t.needsUpdate = true;
  return t;
};

export const look = {
  ...roomUniforms,
  uToRoom: { value: new Matrix4() }, //            world -> room frame, for positions
  uGlobeAt: { value: new Vector3() }, //           the centre of the glass in the room frame (moves only when the globe is lifted and tipped)
  uGlowSky: { value: new Color() }, //             what leaves the glass: snow and sky
  uGlowLamp: { value: new Color() }, //            and lanterns
  uBeam: { value: new Vector3(-0.78, 0.42, 0.3).normalize() }, // room frame: toward the sun or the moon in the window
  uBeamCol: { value: new Color(0, 0, 0) },
  uBeamTurn: { value: new Vector4(1, 0, 0, 0) }, // cos, sin of the beam's heading, tangent of its height, window softness
  uLampPos: { value: new Vector3(30, 7, 32) }, //  room frame: the lamp that also shows in the glass
  uLampK: { value: 1 }, //                         how much of its light reaches the desk
  uWall: { value: new Color() }, //                the wall far behind
  uWinDisc: { value: new Vector4(-40, 5, 1, 1) }, // the window far behind: x, y on the wall, level of the panes, of the light around them
  uLampDisc: { value: new Vector4(41, -1, 1, 0) }, // the paper lamp far behind: x, y, level, spread of the small lights
  uBreath: { value: 1 },
  uFine: { value: 1 }, //                          0 on weak devices: leave out the smallest detail
  tCaustic: { value: blank() },
};

export const GLSL_SHADE = /* glsl */ `
#ifndef GLOBE_SHADE
#define GLOBE_SHADE
${GLSL_NOISE}
${GLSL_ROOM}
#define DESK ${DESK.toFixed(2)}
#define WALL_Z -64.
uniform float uTime, uNight, uLamp, uHoverAmt; uniform vec4 uHover;
uniform mat4 uToRoom; uniform vec3 uGlobeAt, uGlowSky, uGlowLamp, uBeam, uBeamCol, uLampPos, uWall;
uniform vec4 uWinDisc, uLampDisc, uBeamTurn; uniform float uBreath, uFine, uLampK; uniform sampler2D tCaustic;
float sat(float x){ return clamp(x, 0., 1.); }
float pow5(float x){ float y = x*x; return y*y*x; }
vec3 toRoom(vec3 p){ return (uToRoom*vec4(p, 1.)).xyz; }

// ---- far behind the globe -----------------------------------------------------------------
/** A light out of focus: an even disc with a slightly brighter edge. */
float bokeh(vec2 w, vec2 c, float r, float soft){ float d = distance(w, c); return smoothstep(r+soft, r-soft, d) * (.82 + .30*smoothstep(.55, 1., d/r)); }
/** The wall behind the globe as a lens focused on the globe would show it. w: point on the wall, b: extra blur, both in room units. */
vec3 farWall(vec2 w, float b){
  vec2 W = uWinDisc.xy, L = uLampDisc.xy; float s = .7 + b, k = 1./(1. + b*.16);
  float dW = dot(w-W, w-W), dL = dot(w-L, w-L);
  vec3 c = uWall * (.55 + .45*smoothstep(-26., 18., w.y));
  c += uWindowCol * (.055*exp(-dW/760.) + .020*exp(-dW/2600.)) * uWinDisc.w;
  c += uLampCol * (.115*exp(-dL/420.) + .040*exp(-dL/2100.)) * uLampDisc.z * uBreath;
  // a tall paper window, six panes
  if (dW < 620. + 60.*b) {
    float pane = 0.;
    if (b > 3.) pane = .85*smoothstep(8.6+b, 8.6-b, abs(w.x-W.x))*smoothstep(13.+b, 13.-b, abs(w.y-W.y)); // in something dull it is one soft patch
    else { vec2 q = w - W; float o = 1.9 + b; pane = smoothstep(7.4+o, 7.4-o, abs(q.x))*smoothstep(12.2+o, 12.2-o, abs(q.y)) * (1. - .42*exp(-q.x*q.x/1.5) - .30*exp(-(q.y-4.1)*(q.y-4.1)/1.1) - .30*exp(-(q.y+4.1)*(q.y+4.1)/1.1)) * (.80 + .012*q.y); } // out of focus, but its bars still divide it
    if (uGiantEye.w > .002 && b < 3.) { // he stands before it: no light gets past him, and one amber eye, as wide as the window, looks in and blinks
      vec2 q = (w - W)/9.2; float g = uGiantEye.w, lid = uGiantEye.z, r = length(q - uGiantEye.xy*vec2(.25,.2)), arc = 1. - 1.05*q.x*q.x; pane *= 1. - .92*g;
      float slit = smoothstep(-.07, .07, min(lid*.62*arc - q.y, q.y + lid*.44*arc))*smoothstep(.02, .15, lid), iris = smoothstep(.50, .40, r), pupil = smoothstep(.20, .13, r);
      c += (vec3(.62,.57,.50)*.045*(1. - iris) + vec3(.80,.47,.13)*.12*iris*(1. - .93*pupil))*slit*g;
    }
    c += uWindowCol * pane * .115 * k * uWinDisc.z;
    if (uFine > .5 && b < 2.) { // it is snowing out there too
      float snow = 0.;
      for (int i = 0; i < 7; i++) {
        float f = float(i), k2 = uTime*(.011 + .0043*fract(f*.37)) + f*.618, t = fract(k2);
        vec2 at = vec2((fract(f*.731 + floor(k2)*.413) - .5)*15. + sin(uTime*.13 + f)*.8, 13. - t*26.);
        snow += bokeh(w, W + at, 1.25, .55) * smoothstep(0.,.15,t) * smoothstep(1.,.85,t);
      }
      c += uWindowCol * snow * .042 * uWinDisc.z;
    }
  }
  // a paper lamp, and what it catches: a drawer pull, the spine of a book, a cup
  c += uLampCol * bokeh(w, L, 6.6 + b*.4, s*1.3) * (.62 + .25*smoothstep(7., -5., w.y - L.y)) * k * uLampDisc.z * uBreath;
  float q = uLampDisc.w;
  if (b < 3.) c += uLampCol * k * uLampDisc.z * ( .085*bokeh(w, L + vec2(-13., 6.5)*q, 2.6 + b*.5, s*.8) + .055*bokeh(w, L + vec2(-9.4, 9.2)*q, 2.6 + b*.5, s*.8)
     + .10*bokeh(w, L + vec2(9.5, 12.5)*q, 3.0 + b*.5, s*.8) + .045*bokeh(w, L + vec2(-3.5, 15.5)*q, 2.4 + b*.5, s*.8) );
  return c;
}
/** Follow a ray to the far wall; elsewhere the room fades into its own dark. */
vec3 farRoom(vec3 p, vec3 r, float b){
  float t = (WALL_Z - p.z)/min(r.z, -.02); vec2 w = p.xy + r.xy*t;
  return mix(uWall*.35, farWall(clamp(w, vec2(-160.), vec2(160.)), b), smoothstep(-.02, -.22, r.z));
}

// ---- the globe as a light -----------------------------------------------------------------
/** How warm the glass is toward a world heading: the shrine and the farmhouses have the lanterns. */
float lanternSide(vec2 d){ return .30 + .75*smoothstep(-.35, 1., dot(d, vec2(.66,.75))) + .35*smoothstep(.45, 1., dot(d, vec2(-.92,.39))); }
/** What a point of the glass sends out (world, on the sphere). */
vec3 globeLook(vec3 q){
  float h = q.y + 3.2;
  vec3 c = uGlowSky * mix(1.25, .55, smoothstep(-.6, 7., h));
  return c + uGlowLamp * lanternSide(normalize(q.xz + 1e-4)) * exp(-abs(h - .5)*.95) * uBreath;
}

// ---- light on the desk (room frame) ---------------------------------------------------------
float deskBlur = 0.; // set by whoever sees the desk in something dull: how far its mirror smears the light lying there
float ballShadow(vec3 o, vec3 l, float R, float k){ float b = dot(o,l), h = b*b - dot(o,o) + R*R; return b > 0. ? 1. : smoothstep(0., 1., h*k/b); }
/** Direct sun or moon through the window: panes, minus the globe's shadow, plus what the ball of water makes of it. */
vec3 beamOnDesk(vec3 p){
  if (uBeamCol.r + uBeamCol.b < .002) return vec3(0.);
  vec2 g = p.xz - uGlobeAt.xz; vec2 q = vec2(-(g.x*uBeamTurn.x + g.y*uBeamTurn.y), g.x*uBeamTurn.y - g.y*uBeamTurn.x); // along the beam, across it
  float e = uBeamTurn.w + deskBlur, dull = 1./(1. + deskBlur*.55);
  vec2 f = vec2(q.x + 5., q.y);
  float pane = smoothstep(31.+e, 31.-e, abs(f.x)) * smoothstep(15.+e, 15.-e, abs(f.y));
  pane *= mix(.86, smoothstep(.45-e*.5, .45+e*.8, abs(f.y)) * smoothstep(.5-e*.6, .5+e, abs(mod(f.x+10., 20.7)-10.35)), dull);
  vec3 o = p - uGlobeAt;
  float lift = smoothstep(6., 0., abs(uGlobeAt.y));
  float shade = ballShadow(o, uBeam, 9.9, 3.*dull);
  vec3 k = vec3(1., 4.1, 1.); shade *= ballShadow((o + vec3(0.,5.9,0.))*k, normalize(uBeam*k), 11.05, 5.*dull);
  vec3 ca = textureLod(tCaustic, vec2((q.x - 8.)/36., q.y/28. + .5), 0.).rgb;
  ca *= step(0., q.x - 8.);
  if (ca.r > .004 && deskBlur < .01) { // the water is never quite still: bright threads wander through its light
    vec2 s = q*.85 + vec2(vnoise(vec3(q*.5, uTime*.031)), vnoise(vec3(q.yx*.5 + 7., uTime*.027)))*2.6; float a = 1. - abs(2.*vnoise(vec3(s, uTime*.045)) - 1.), c = 1. - abs(2.*vnoise(vec3(s*1.9 + 3., uTime*.06)) - 1.);
    ca *= .62 + 1.5*pow(a, 7.) + .8*pow(c, 6.);
  }
  return uBeamCol * (pane*mix(1., shade, lift) + ca*lift*dull);
}
/** Light arriving at the desk top. */
vec3 deskLight(vec3 p, out float contact){
  vec2 d = p.xz - uGlobeAt.xz; float r = length(d), lift = abs(uGlobeAt.y);
  contact = 1. - (.97*exp(-max(r - 10.9, 0.)*1.15) + .30*exp(-max(r - 10.9, 0.)*.22)) / (1.30 + lift*1.5);
  vec3 L = uLampPos - p; float l2 = dot(L,L); L /= sqrt(l2);
  vec3 o = p - uGlobeAt, k = vec3(1., 3.9, 1.);
  float sh = mix(1., ballShadow((o + vec3(0.,5.9,0.))*k, normalize(L*k), 11., 5.), 1./(1.+lift)) * mix(1., mix(.55, 1., ballShadow(o, L, 9.6, 4.)), 1./(1.+lift));
  vec3 e = uLampCol * (uLampK * 820./l2 * L.y * sh);
  vec2 w = p.xz - vec2(-33., -12.); e += uWindowCol * (.085 * smoothstep(46., -38., p.x) * smoothstep(-60., 20., p.z) + .16*uWinDisc.w*exp(-dot(w, w)/520.)) * (.35+.65*contact); // and where it falls on the wood
  // the glass, seen over the shoulder of the base
  float g = smoothstep(11.05, 17.5, r) / (1. + pow(r*.0595, 3.4));
  vec2 wd = (transpose(uRoom) * vec3(d.x, 0., d.y)).xz / max(r, 1.);
  float ripple = 1. + .16*uBreath*(vnoise(vec3(wd*3.1, uTime*.045 + r*.06)) - .5)*2.;
  e += (uGlowSky*2.1 + uGlowLamp*lanternSide(wd)*2.6*uBreath) * g * ripple;
  e += beamOnDesk(p);
  return e * contact + uWall*.35*contact;
}
const vec3 WOOD = vec3(.150,.070,.030);

// ---- everything a polished surface can see ----------------------------------------------------
/** Radiance arriving from world direction r at world point p; rough 0 mirror .. 1 matte. */
vec3 roomEnv(vec3 p, vec3 r, float rough){
  rough = min(rough, 1.); vec3 q = uRoom*r, o = toRoom(p);
  vec3 c = roomLight(r, rough);
  // the window and the lamp also light the walls around them: this is what draws long soft lines in the lacquer
  c += uWindowCol * .20*exp(-((q.x+.62)*(q.x+.62)*3.2 + (q.y-.50)*(q.y-.50)*5.5)) * smoothstep(-.5,.4,q.z);
  c += uLampCol * uLampK * .17*exp(-((q.x-.72)*(q.x-.72)*3.6 + (q.y-.10)*(q.y-.10)*8.)) * smoothstep(-.6,.3,q.z);
  c += uWall * (.8 + 1.4*smoothstep(.2, 1., q.y));
  // behind the visitor: a paper door with the snow light on it, and the glow of the lamp on the other wall. They stand as long soft lines in every upright curve
  if (q.z > 0.) { float a = atan(q.x, q.z), up = smoothstep(-.34, -.10, q.y)*smoothstep(.95, .25, q.y); c += uWindowCol * up * (1.5*exp(-((a+.98)/.17)*((a+.98)/.17)) + .36*exp(-((a+.62)/.10)*((a+.62)/.10))); c += uLampCol*uLampK * up * 1.1*exp(-((a-1.08)/.15)*((a-1.08)/.15)); }
  if (q.z < .02) c += farRoom(o, q, rough*22.) * 1.15;
  float down = smoothstep(.03 + rough*.35, -.05 - rough*.35, q.y);
  if (down > .001) {
    float t = clamp((o.y - DESK)/max(-q.y, .06 + rough*.3), 0., 90.); vec3 h = vec3(o.x + q.x*t, DESK, o.z + q.z*t); float ct;
    deskBlur = rough*t*1.3; vec3 w = WOOD * deskLight(h, ct) * 1.1; deskBlur = 0.; w *= smoothstep(95., 30., length(h.xz));
    c = mix(c, w, down);
  }
  // the lit glass above the collar
  float b = dot(p, r), h = b*b - dot(p,p) + 100., s = 1. + 26.*rough;
  if (b < 0. && h > -s) { float w = smoothstep(-s, s, h); vec3 g = p + r*(-b - sqrt(max(h, 0.))); c = mix(c, globeLook(normalize(g)*10.)*(.75+.25*w), w*smoothstep(-4.4, -3.5, g.y + rough*2.)); }
  // sun or moon itself
  float a = max(dot(q, uBeam), 0.), g2 = sqrt(rough);
  return c + uBeamCol * pow(a, mix(1500., 9., g2)) * mix(16., .30, g2);
}
/** Diffuse light at world point p with world normal n. */
vec3 roomIrradiance(vec3 p, vec3 n){
  vec3 q = uRoom*n, o = toRoom(p), L = uLampPos - o; float l2 = dot(L,L); L /= sqrt(l2);
  vec3 e = uWindowCol * .20 * sat(dot(q, vec3(-.52,.60,.61))*.72 + .28);
  e += uLampCol * uLampK * 760./l2 * sat(dot(q, L)*.70 + .30);
  e += uWall * (1.2 + q.y*.6);
  float dg = max(length(p) - 10., 0.);
  e += globeLook(p*(10./max(length(p), 1.))) * sat(dot(n, -normalize(p))*.55 + .45) * .85/(1. + dg*dg*.7) * smoothstep(-6.5, -3.4, p.y + n.y*1.2);
  e += uBeamCol * sat(dot(q, uBeam)) * .9;
  e += WOOD * (uLampCol*uLampK*1.2 + uWindowCol*.8 + uBeamCol*.6) * sat(.35 - q.y*.65); // what the desk sends back up
  return e;
}
/** What lies at a point of a painted, gilded or polished thing. gloss: strength of the clear polished layer above it. */
struct Coat { vec3 base; float metal, rough; vec3 n; float gloss, ao; };
float polish = .035; // how dull the clear layer is: 0 like glass, .2 like waxed leather. Whoever has another one says so before asking for light
const vec3 GOLD = vec3(1.0, .610, .205), PALEGOLD = vec3(.97, .735, .38), BRASS = vec3(.92, .70, .345);
/** Two layers: what is painted, seen through a clear, deep, polished one with its own smoother normal n. And as far as cut says (0..1), the wall w of a stroke
 *  engraved in it: bare metal. All three mirror the room, each in its own direction. The room is by far the longest part of the program: in a loop it stands there once. */
vec3 shadeCoats(Coat m, Coat w, float cut, vec3 p, vec3 n, vec3 v){
  vec3 r = reflect(-v, m.n), q = reflect(-v, n), c = m.metal < .99 ? m.base*(1.-m.metal)*roomIrradiance(p, m.n) : vec3(0.);
  float f = (.070 + .93*pow5(1.-sat(dot(n, v))))*m.gloss, rb = m.rough + .35*fwidth(r.x+r.y+r.z), qb = polish + 1.5*length(fwidth(q)); // where the surface curves away fast a pixel sees much of the room: blur it, or the window turns to dashes
  for (int i = 0; i < 3; i++) { // the metal, the polish above it, the wall of the cut
    if ((i == 0 ? m.metal : i == 1 ? m.gloss : cut) < .006) continue;
    Coat a = m; if (i == 2) { a = w; r = reflect(-v, w.n); rb = w.rough; }
    vec3 e = roomEnv(p, i == 1 ? q : r, i == 1 ? qb : rb);
    if (i == 1) { c = c*(1.-f) + e*f; continue; }
    vec3 F0 = mix(vec3(.03), a.base, a.metal), F = F0 + (1.-F0)*pow5(1.-sat(dot(a.n, v)))*(1.-a.rough*.6);
    e = F*(e + roomIrradiance(p, normalize(a.n + r*.8))*.42); if (i == 2) return mix(c*m.ao, e*w.ao, cut); c += e*m.metal;
  }
  return c * m.ao;
}
vec3 shadeCoat(Coat m, vec3 p, vec3 n, vec3 v){ return shadeCoats(m, m, 0., p, n, v); }
/** The slow gold shimmer every touchable thing answers the pointer with (the same as under the glass). */
vec3 hoverLight(vec3 p, vec3 n, vec3 v){
  if (uHoverAmt < .001) return vec3(0.);
  float hv = smoothstep(uHover.w, uHover.w*.72, distance(p, uHover.xyz)) * uHoverAmt;
  float rim = pow(1. - sat(dot(n, v)), 2.2), band = pow(.5 + .5*sin(dot(p, vec3(2.1,3.4,1.3))*2.6 - uTime*2.2), 6.);
  return vec3(1.,.82,.50) * hv * (rim*.20 + band*.07);
}
#endif
`;

const inv = new Matrix4(),
  tmp = new Color();
const SUN_WARM = new Color(1, 0.62, 0.3),
  SUN_WHITE = new Color(1, 0.9, 0.74),
  MOON = new Color(0.42, 0.58, 1);
const state = { aspect: 1.6 };

/** Follow the clock, the sky and the camera rig. Runs once per frame after the rig. */
export function updateLook(ctx, t) {
  const { u } = ctx,
    night = u.uNight.value,
    lamps = u.uLamp.value;
  ctx.roomFrame.updateWorldMatrix(true, false);
  inv.copy(ctx.roomFrame.matrixWorld).invert();
  look.uToRoom.value.copy(inv);
  look.uRoom.value.setFromMatrix4(inv);
  look.uGlobeAt.value.set(0, 0, 0).applyMatrix4(inv);

  // The picture is exposed for the world under the glass; the room keeps its own dimness whatever that exposure is.
  const level = 1.25 / Math.max(0.6, ctx.engine.post.look.exposure || 1);
  const st = ctx.sky.state,
    alt = st?.sun ? st.sun.alt / DEG : lerp(35, -30, night);
  const breath = 1 + (ctx.calm ? 0.02 : 0.09) * (noise3(t * 0.083, 3.1) - 0.5) + (ctx.calm ? 0 : 0.05) * (noise3(t * 0.41, 7.7) - 0.5);
  look.uBreath.value = breath;

  const s = u.uSkyColor.value,
    sun = u.uSunColor.value;
  look.uGlowSky.value
    .setRGB(s.r * 0.5 + sun.r * 0.055, s.g * 0.5 + sun.g * 0.055, s.b * 0.55 + sun.b * 0.055)
    .multiplyScalar(level * lerp(0.62, 1.5, night));
  look.uGlowLamp.value.setRGB(1, 0.5, 0.17).multiplyScalar(0.55 * lamps * level);
  look.uWall.value.setRGB(lerp(0.034, 0.021, night), lerp(0.0265, 0.0155, night), lerp(0.021, 0.0125, night)).multiplyScalar(level);
  look.uLampK.value = lerp(0.3, 1, Math.max(night, lamps)) * level;
  const w = look.uWindowCol.value,
    dim = clamp(0.25 / (w.r * 0.3 + w.g * 0.59 + w.b * 0.11), 1, 1.9); // on a night without a moon the snow outside still glows
  look.uWinDisc.value.z = lerp(2.3, dim, night) * level;
  look.uWinDisc.value.w = lerp(0.72, dim * 1.15, night) * level;
  look.uLampDisc.value.z = lerp(0.34, 1, Math.max(night, lamps)) * level;

  // Sun or moon through the window. It swings round with the hour; on tall screens it comes from farther behind, so its caustic falls where the desk shows.
  const day = smoothstep(2, 16, alt),
    warm = 1 - smoothstep(8, 26, alt);
  const moon = st?.moon ? smoothstep(4 * DEG, 24 * DEG, st.moon.alt) * smoothstep(-4, -10, alt) * st.moon.illuminated : 0;
  tmp.lerpColors(SUN_WHITE, SUN_WARM, warm);
  look.uBeamCol.value
    .setRGB(tmp.r * 1.5 * day + MOON.r * 0.07 * moon, tmp.g * 1.5 * day + MOON.g * 0.07 * moon, tmp.b * 1.5 * day + MOON.b * 0.07 * moon)
    .multiplyScalar(level);
  const swing = (clamp(ctx.clock.hours(), 8, 16) - 12) * 5 * DEG,
    tall = smoothstep(1.15, 0.7, state.aspect);
  const az = lerp(206 * DEG, 243 * DEG, tall) - swing * 0.6; // heading the light travels FROM, measured from +x toward +z: over the globe's shoulder, so its caustic falls in front
  const h = Math.tan(BEAM_ALT),
    c = Math.cos(az),
    sn = Math.sin(az),
    l = Math.hypot(1, h);
  look.uBeam.value.set(c / l, h / l, sn / l);
  look.uBeamTurn.value.set(c, sn, h, lerp(0.8, 1.6, night));
}
export const BEAM_ALT = 27 * DEG;

/** Keep the lights far behind inside the picture on any screen. */
export function fitLook(w, h) {
  const a = w / h;
  state.aspect = a;
  const wide = smoothstep(0.6, 1.5, a);
  look.uWinDisc.value.x = lerp(-15, -39, wide);
  look.uWinDisc.value.y = lerp(31, 5.5, wide);
  look.uLampDisc.value.x = lerp(17, 41, wide);
  look.uLampDisc.value.y = lerp(25, 4.6, wide);
  look.uLampDisc.value.w = lerp(0.8, 1, wide);
  look.uLampPos.value.set(lerp(43, 30, wide), lerp(13, 7, wide), lerp(20, 32, wide));
}

/** Trace sunlight through the ball of water onto the desk: 36 x 28 units beside the base, three colours. Runs in slices. */
export async function traceCaustic(pause) {
  const W = 216,
    H = 168,
    RAYS = 460,
    n = [1.329, 1.334, 1.341],
    acc = new Float32Array(W * H * 3);
  const ca = Math.cos(BEAM_ALT),
    sa = Math.sin(BEAM_ALT); // light travels along (ca, -sa, 0)
  const area = Math.PI * R * R,
    flux = area / (RAYS * RAYS * (Math.PI / 4)),
    cell = (36 / W) * (28 / H);
  let t0 = performance.now();
  for (let j = 0; j < RAYS; j++) {
    for (let i = 0; i < RAYS; i++) {
      const a = (((i + 0.5) / RAYS) * 2 - 1) * R,
        b = (((j + 0.5) / RAYS) * 2 - 1) * R,
        q = a * a + b * b; // a: up in the beam's own frame, b: across
      if (q >= R * R * 0.998) continue;
      const k = Math.sqrt(R * R - q);
      const ex = a * sa - k * ca,
        ey = a * ca + k * sa,
        ez = b; // entry point
      if (ey < RIM + 0.1) continue;
      const nx = ex / R,
        ny = ey / R,
        nz = ez / R,
        cosi = -(ca * nx - sa * ny);
      for (let c = 0; c < 3; c++) {
        const eta = 1 / n[c],
          kt = Math.sqrt(1 - eta * eta * (1 - cosi * cosi)),
          m = eta * cosi - kt;
        const dx = eta * ca + m * nx,
          dy = -eta * sa + m * ny,
          dz = m * nz;
        const L = -2 * (ex * dx + ey * dy + ez * dz),
          px = ex + dx * L,
          py = ey + dy * L,
          pz = ez + dz * L; // exit point
        if (py < RIM + 0.1) continue;
        const mx = -px / R,
          my = -py / R,
          mz = -pz / R,
          co = -(dx * mx + dy * my + dz * mz),
          kk = 1 - n[c] * n[c] * (1 - co * co);
        if (kk <= 0) continue;
        const mm = n[c] * co - Math.sqrt(kk),
          ox = n[c] * dx + mm * mx,
          oy = n[c] * dy + mm * my,
          oz = n[c] * dz + mm * mz;
        if (oy >= -1e-3) continue;
        const f = (py + 7.35) / -oy;
        if (py > -7.35 && Math.hypot(px + ox * f, pz + oz * f) < 11.15) continue; // the foot of the base is in the way
        const s = (py - DESK) / -oy,
          u = ((px + ox * s - 8) / 36) * W - 0.5,
          v = ((pz + oz * s) / 28 + 0.5) * H - 0.5;
        const iu = Math.floor(u),
          iv = Math.floor(v);
        if (iu < 0 || iv < 0 || iu >= W - 1 || iv >= H - 1) continue;
        const fu = u - iu,
          fv = v - iv,
          w = 0.93;
        acc[(iv * W + iu) * 3 + c] += w * (1 - fu) * (1 - fv);
        acc[(iv * W + iu + 1) * 3 + c] += w * fu * (1 - fv);
        acc[((iv + 1) * W + iu) * 3 + c] += w * (1 - fu) * fv;
        acc[((iv + 1) * W + iu + 1) * 3 + c] += w * fu * fv;
      }
    }
    if (performance.now() - t0 > 6) {
      await pause();
      t0 = performance.now();
    }
  }
  // the sun is a disc, not a point: soften a little, more far away
  const out = new Float32Array(W * H * 4),
    g = (x, y, c) => acc[(clamp(y, 0, H - 1) * W + clamp(x, 0, W - 1)) * 3 + c];
  const scale = flux / cell / sa; // relative to the light the open desk gets
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 3; c++) {
        let s = 0,
          w = 0;
        const r = 1 + (x / W) * 1.5;
        for (let j = -2; j <= 2; j++)
          for (let i = -2; i <= 2; i++) {
            const k = Math.exp(-(i * i + j * j) / (r * r));
            s += g(x + i, y + j, c) * k;
            w += k;
          }
        const edge = smoothstep(0, 10, Math.min(x, W - 1 - x, y, H - 1 - y));
        out[(y * W + x) * 4 + c] = Math.min(9, (s / w) * scale) * edge;
      }
  return { data: out, w: W, h: H };
}
