import { Matrix3, Matrix4, Color, Vector4, Vector3 } from 'three';

// The room exists only as light: a tall window up and to the left with snow in the corners of its panes and a bare
// branch outside, a paper lamp to the right, darkness elsewhere. Glass and lacquer both reflect it through this one
// function, so their highlights agree.
//
//   uniforms: { ...roomUniforms, ... }      `${GLSL_ROOM}` in the fragment shader (no other includes needed)
//   vec3 light = roomLight(worldDirection, blur);      blur 0 mirror .. 1 matte. Small on screen? Give it at least .05
//
// Directions are turned into the room's own frame (x right, y up, z toward the viewer) because the room follows the camera's azimuth.
export const roomUniforms = {
  uRoom: { value: new Matrix3() }, //        world -> room frame
  uWindowCol: { value: new Color(0.55, 0.68, 0.95) }, // moonlit or daylit sky behind the panes; follows the hour
  uLampCol: { value: new Color(1.0, 0.6, 0.28) },
  uGiant: { value: 0 }, //                    0..1 something vast looks in at the window. Set it to anything: it is eased here
  uGiantEye: { value: new Vector4(0, 0, 0, 0) }, // x, y where it looks, z how far the lid is open, w how far it has risen
  uBranch: { value: new Vector3(0, 0, 0) }, // slow sway of the branch outside
};

// Sun altitude in degrees -> colour of the sky behind the panes.
const HOURS = [
  [-14, 0.13, 0.2, 0.42],
  [-7, 0.2, 0.3, 0.62],
  [-3, 0.42, 0.4, 0.66],
  [0.5, 1.05, 0.56, 0.42],
  [6, 1.25, 0.94, 0.7],
  [16, 1.2, 1.26, 1.36],
  [40, 1.25, 1.4, 1.58],
];
const inv = new Matrix4();
let last = 0,
  blink = 0,
  nextBlink = 2.5,
  seen = 0;
const ease = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Call once per frame, after the camera rig has turned ctx.roomFrame. */
export function updateRoom(ctx) {
  const R = roomUniforms,
    t = ctx.u.uTime.value,
    dt = Math.min(0.1, Math.max(0, t - last));
  last = t;
  ctx.roomFrame.updateMatrixWorld(true);
  R.uRoom.value.setFromMatrix4(inv.copy(ctx.roomFrame.matrixWorld).invert());

  const st = ctx.sky?.state,
    night = ctx.u.uNight.value;
  const alt = st?.sun ? (st.sun.alt * 180) / Math.PI : 30 - 44 * night;
  let i = 0;
  while (i < HOURS.length - 2 && alt > HOURS[i + 1][0]) i++;
  const a = HOURS[i],
    b = HOURS[i + 1],
    k = ease(a[0], b[0], alt);
  const moon = st?.moon ? night * (0.7 + 0.75 * (st.moon.illuminated ?? 0.5) * ease(-0.05, 0.3, st.moon.alt)) + 1 - night : 1;
  R.uWindowCol.value.setRGB((a[1] + (b[1] - a[1]) * k) * moon, (a[2] + (b[2] - a[2]) * k) * moon, (a[3] + (b[3] - a[3]) * k) * moon);
  const lamp = 0.4 + 0.6 * ease(8, -4, alt);
  R.uLampCol.value.setRGB(1.0 * lamp, 0.58 * lamp, 0.25 * lamp);
  R.uBranch.value.set(0.02 * Math.sin(t * 0.37) + 0.012 * Math.sin(t * 0.83 + 1), 0.012 * Math.sin(t * 0.29 + 2), 0);

  // The giant takes his time whatever the caller does: he rises over about two seconds, opens the eye once he fills the window,
  // looks to one side, then to the globe, and blinks slowly.
  const e = R.uGiantEye.value,
    want = R.uGiant.value;
  e.w += (want - e.w) * (1 - Math.exp(-dt * (want > e.w ? 1.5 : 1.1)));
  if (want === 0 && e.w < 0.004) {
    e.set(0, 0, 0, 0);
    seen = 0;
    nextBlink = 2.5;
  }
  if (e.w > 0) {
    seen = e.w > 0.72 ? seen + dt : Math.max(0, seen - dt * 2);
    if (seen > nextBlink) {
      blink = 1;
      nextBlink = seen + 2.8 + 1.9 * Math.abs(Math.sin(seen * 7.1));
    }
    blink = Math.max(0, blink - dt * 1.5); // one blink lasts two thirds of a second: slow, heavy lids
    const lid = ease(0.3, 1.5, seen) * ease(0.55, 0.85, e.w) * (1 - Math.sin(Math.PI * blink) ** 2);
    e.z += (lid - e.z) * Math.min(1, dt * 14);
    const look = ease(2.2, 3.1, seen); // first out of the corner of the eye, then straight at you
    e.x += (-0.34 * (1 - look) + 0.05 * Math.sin(t * 0.61) - e.x) * Math.min(1, dt * 5);
    e.y += (0.1 * (1 - look) - 0.06 * look + 0.03 * Math.sin(t * 0.43) - e.y) * Math.min(1, dt * 5);
  }
}

export const GLSL_ROOM = /* glsl */ `
#ifndef GLOBE_ROOM
#define GLOBE_ROOM
uniform mat3 uRoom; uniform vec3 uWindowCol, uLampCol, uBranch; uniform vec4 uGiantEye;
float roomSeg(vec2 p, vec2 a, vec2 b, float r0, float r1){ vec2 q = p-a, d = b-a; float h = clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h) - mix(r0,r1,h); }
float roomBough(float x){ return .10 + .15*sin(x*2.1+.9) - .05*sin(x*5.3); }
/** w: -1..1 across the window. rgb behind the panes, already in light units. */
vec3 roomPanes(vec2 w, float e){
  vec3 c = uWindowCol * (.86 - .22*w.y + .10*w.x); // palest above the snow outside
  // a bare plum bough outside, twigs left and right, snow along its upper side
  vec2 b = w + uBranch.xy * (w.x+1.6);
  if (b.y > -.75 && b.x > -.98) {
    float thick_ = mix(.006, .078, smoothstep(-1., 1.35, b.x)), up = b.y - roomBough(b.x), d = abs(up)*.93 - thick_, id = floor(b.x/.31);
    for (int i=0;i<3;i++) { // the twigs lean outward, so a point may lie under those of the next two forks
      float n = id + float(i), x = (n+.5)*.31 - .06; if (x < -.95) continue; float s = mod(n,2.) < .5 ? 1. : -1., l = .30 + .13*sin(n*2.7); vec2 r = vec2(x, roomBough(x)), t = r + vec2(-.62, s > 0. ? .92 : -.60)*l;
      d = min(d, roomSeg(b, r, t, .021, .005)); vec2 m = mix(r, t, .52); d = min(d, roomSeg(b, m, m + vec2(s*.02 + .04, .17*s), .010, .003));
    }
    c *= mix(.10, 1., smoothstep(-e*.45, e*.7+.008, d)); c = mix(c, uWindowCol*1.08 + .03, smoothstep(.030, .012, abs(up - thick_ - .020))*smoothstep(-.7,.1,b.x)*.9);
  }
  // snow heaped in the lower corners of each pane
  vec2 g = vec2(fract((w.x+1.)*1.) - .5, fract((w.y+1.)*1.5));
  float bank = .10 + .20*g.x*g.x*(1.+g.x) ;
  c = mix(c, uWindowCol*.80 + vec3(.05), smoothstep(bank+e, bank-e, g.y));
  if (uGiantEye.w > .002) { // a shoulder heaves up past the window, then an eye fills it
    float rise = uGiantEye.w, sh = mix(-1.9, 1.9, smoothstep(0., .8, rise)) + .35*sin(w.x*1.4+.7) - .5*w.x*(1.-rise);
    c = mix(c, vec3(.012,.011,.016) + uWindowCol*.018*(1.+sin(w.x*23.+sin(w.y*7.)*2.)*.5), smoothstep(sh+.12+e, sh-.12-e, w.y));
    float lid = uGiantEye.z; vec2 q = w*vec2(.92,1.35); float r2 = q.x*q.x;
    float open = min(lid*.92*(1.-r2*.86) - q.y, q.y + lid*.70*(1.-r2*.86)); // almond between two lids
    vec2 k = w*vec2(.92,1.28) - uGiantEye.xy; float r = length(k), an = atan(k.y,k.x);
    vec3 iris = mix(vec3(.80,.47,.13), vec3(.30,.13,.04), smoothstep(.20,.58,r)) * (.78+.22*sin(an*31.+sin(an*7.)*3.));
    vec3 eye = mix(iris, vec3(.62,.57,.50), smoothstep(.56,.60,r)); eye = mix(vec3(.008), eye, smoothstep(.205,.235,r)); eye *= .35 + .75*smoothstep(-.02,.42,open);
    eye += vec3(1.1,1.0,.85)*smoothstep(.085,.06,length(k-vec2(-.19,.20))) + .35*smoothstep(.05,.03,length(k-vec2(.15,-.17)));
    c = mix(c, eye*(.42+.95*max(uWindowCol, vec3(.62,.55,.46))), smoothstep(-.015-e, .015+e, open)*smoothstep(.02,.10,lid));
    c = mix(c, vec3(.10,.065,.045), smoothstep(.05+e, 0., abs(open))*step(r2,1.15)*.85*smoothstep(.3,.8,rise)); // the rim of the lids, a crease when closed
  }
  // lattice: a stout frame, a meeting stile, two thin bars
  float bar = smoothstep(.055-e*.6, .055+e, abs(w.x)) * smoothstep(.020-e*.6, .020+e, abs(abs(w.y)-.333));
  return c * mix(.05, 1., bar);
}
vec3 roomLight(vec3 dir, float blur){
  vec3 L = normalize(uRoom * dir);
  float e = .010 + .5*blur;
  // walls and ceiling: dark, with the light of window and lamp pooled on them; the desk below
  float gw = max(dot(L, vec3(-.688,.679,-.255)), 0.), gl = max(dot(L, vec3(.985,.165,.05)), 0.); float gw2 = gw*gw, gl2 = gl*gl;
  vec3 c = mix(vec3(.0085,.0085,.0125), vec3(.030,.019,.012), smoothstep(.02,-.7,L.y)) + uWindowCol*(gw2*gw2*.040) + uLampCol*(gl2*gl2*.055);
  // the window stands upright in the left wall; p is where the ray meets that wall
  float k = dot(L, vec3(-.9379,0.,-.3469));
  if (k > .02) {
    vec3 p = L/k; vec2 w = vec2(p.x*.3469 - p.z*.9379, p.y - .99) / vec2(.355,.50);
    vec2 m = smoothstep(vec2(1.+e), vec2(1.-e), abs(w)); float inside = m.x*m.y;
    if (inside > .001) c += (blur > .55 ? uWindowCol*.62 : mix(roomPanes(w, e), uWindowCol*.62, smoothstep(.05,.55,blur))) * inside * 1.55 / (1.+4.*blur);
  }
  // the lamp: a paper andon, a small upright box of light with a halo
  float q = dot(L, vec3(.985,.165,.05));
  if (q > .5) {
    vec2 a = vec2(-L.z*.9987 + L.x*.0507 , (L.y - .165*q)*1.0137) / q;
    vec2 s = abs(a) - vec2(.080,.135) + .012; float box = length(max(s,0.)) + min(max(s.x,s.y),0.) - .012; float rib = mix(1., mix(.22, 1., smoothstep(.004, .010, min(abs(a.x), abs(abs(a.y) - .047)))), 1. - min(blur*5., 1.));
    float glow = exp(-max(box,0.)*(blur > .3 ? 5. : 15.));
    c += uLampCol * (smoothstep(.012+.6*blur, -.012-.25*blur, box)*(1.9 - 6.*a.y*(1.-blur)*.6)*rib / (1.+6.*blur) + glow*.20);
  }
  return c;
}
#endif
`;
