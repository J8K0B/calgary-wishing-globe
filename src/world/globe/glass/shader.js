import { R, DOME, GROUND } from '../../../core/layout.js';
import { GLSL_ROOM } from '../roomlight.js';
import { GLSL_LENS } from './lens.js';
import { FROST_HALF, GROWN } from './frost.js';
import { WET_HALF } from './wet.js';
import { CRACK_HALF, CRACK_WIDE, CRACK_LONG } from './cracks.js';

// One shader for the whole outside of the globe. At rest it reads the interior image once in the calm middle, four times
// toward the rim and up to sixteen in the narrow band where the whole land is squeezed into a few pixels, evaluates no noise, and everything else (frost, fog, cracks, rings, seeds) waits behind a uniform branch.

export const VERT = /* glsl */ `
uniform float uNear, uPx, uFocal; varying vec3 vRay;
void main(){
  if (uNear > .5) {
    // So close that the near plane would cut the ball open: the same grid becomes a sheet over the whole screen,
    // each vertex at the depth where its ray meets the glass. The fragment shader cannot tell the difference.
    vec2 q = (uv*2. - 1.)*vec2(1.03, 1.09); // a sphere's grid ends in teeth at its poles: keep them off the screen
    vRay = vec3((q.x + projectionMatrix[2][0])/projectionMatrix[0][0], (q.y + projectionMatrix[2][1])/projectionMatrix[1][1], -1.) * mat3(viewMatrix);
    vec3 d = normalize(vRay); float b = dot(cameraPosition, d), h = b*b - dot(cameraPosition, cameraPosition) + ${(R * R).toFixed(1)}, t = h > 0. ? -b - sqrt(h) : 0.;
    vec4 c = projectionMatrix * (t < 0. ? vec4(0., 0., -uFocal, 1.) : viewMatrix * vec4(cameraPosition + d*max(t, 1e-3), 1.)); // inside the wall itself: where the eye is focused, or the lens would blur it
    gl_Position = vec4(q, clamp(c.z/c.w, -1., 1.), 1.);
  } else {
    // A little larger than the ball, so that the edge can be drawn by the fragment shader, smooth on every tier; depth stays that of the ball.
    vec4 c = viewMatrix * vec4(position, 1.); vec3 p = position*(1.0027 + 1.6*uPx*max(-c.z,0.)*${(1 / R).toFixed(3)});
    vRay = p - cameraPosition; c = projectionMatrix*c;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z = c.z/c.w*gl_Position.w;
  }
}`;

export const FRAG = /* glsl */ `
uniform mat4 projectionMatrix;
uniform sampler2D tInterior;
uniform vec4 uFrame, uKeep; // how the picture lies on the window: (u - xy)*zw; and how far it goes
vec3 under(vec2 u){ return max(textureLod(tInterior, clamp((u - uFrame.xy)*uFrame.zw, uKeep.xy, uKeep.zw), 0.).rgb, vec3(0.)); } // the world inside; a pixel without a value is black, and does not spread
uniform float uDist, uVeil, uTime, uSoft, uDetail, uNear;
varying vec3 vRay;
${GLSL_ROOM}
${GLSL_LENS}
#define RAD ${R.toFixed(1)}
float sq(float x){ return x*x; }

/** What the lower half of the ball mirrors: the brass collar that holds it, the walnut round it, the desk in the lamplight. */
vec3 below(vec3 P, vec3 L){
  if (L.y > -.03) return vec3(0.);
  vec3 h = P - L*((P.y + 3.75)/L.y); float r = length(h.xz); vec3 q = uRoom*vec3(h.x, 0., h.z)/max(r, .1);
  float warm = .5 + .5*q.x, cool = .5 - .5*q.x; vec3 light = uLampCol*(.25 + warm) + uWindowCol*(.12 + .35*cool);
  vec3 gilt = vec3(.62,.40,.14)*light*(.5 + .5*sq(sin(r*9.))), wood = vec3(.105,.047,.021)*light*(.7 + .5*smoothstep(9.85,10.2,r));
  h = P - L*((P.y + 8.1)/L.y); float far = length(h.xz); vec3 desk = vec3(.080,.043,.023)*light*exp(-max(far-11.,0.)*.055);
  return mix(gilt, mix(wood, desk, smoothstep(10.9,11.1,r)), smoothstep(9.80,9.86,r));
}

// ---- frost
uniform sampler2D tFrost; uniform mat3 uFrostFrame;
uniform vec4 uFrost; //  x how much ice is left, 1 all .. 0 none   y growing time   z the dawn behind it, 1 .. 0 the world   w how far the world is built
uniform vec4 uCreep; //  xyz the side it comes from, w how far it has come (radii)
/** Before there is a world: a warm light low behind the Saddledome, breathing. dir as seen from the camera, so the saddle stands exactly where it will. */
vec3 dawn(vec3 dir){
  vec2 h = normalize(cameraPosition.xz); vec3 n = vec3(h.x, 0., h.y), o = vec3(${DOME.x.toFixed(2)}, ${GROUND.toFixed(2)}, ${DOME.z.toFixed(2)});
  vec3 p = cameraPosition + dir*(dot(o - cameraPosition, n)/min(dot(dir, n), -1e-3)) - o; float x = dot(p, vec3(h.y, 0., -h.x)), y = p.y;
  float breath = 1. + .10*sin(uTime*.53) + .06*sin(uTime*.31 + 1.), rise = .55 + .45*uFrost.w;
  float d = length(vec2(x*.72, y - 2.6));
  vec3 sky = mix(vec3(1.55,.86,.34), vec3(1.05,.36,.10), smoothstep(0., 4.2, d)); sky = mix(sky, vec3(.17,.075,.085), smoothstep(3., 9., d)); sky = mix(sky, vec3(.030,.040,.085), smoothstep(5.5, 11.5, d + y*.35));
  float far = 2.9 + .10*abs(x) - 1.0*exp(-x*x*.10) - 1.1*abs(sin(x*.71 + .4)) - .45*abs(sin(x*1.73 + 1.)) - .16*abs(sin(x*4.7)); // the Rockies, lowest behind the Dome
  sky = mix(sky, sky*.42 + vec3(.030,.020,.045), smoothstep(.34, -.34, y - far)*.85);
  float u = x/${DOME.r.toFixed(2)}, ridge = ${DOME.mid.toFixed(2)} + ${(DOME.high - DOME.mid).toFixed(2)}*u*u, soft = .13 + .03*abs(x); // the saddle, the same curve the roof is built from
  float wide = mix(${DOME.foot.toFixed(2)}, ${DOME.r.toFixed(2)}, clamp(y/${DOME.high.toFixed(2)}, 0., 1.)), hall = smoothstep(soft, -soft, y - ridge)*smoothstep(soft, -soft, abs(x) - wide), river = smoothstep(.10, -.45, y);
  sky = mix(sky, vec3(.075,.036,.046) + vec3(.20,.045,.02)*smoothstep(-.55, .02, y - ridge) + vec3(.42,.20,.07)*smoothstep(.55, .05, abs(y - .2)), hall*.93); // the ring glows, and the glass at its foot
  sky = mix(sky, vec3(.20,.085,.045)*exp(-abs(x)*.22), river*.75);
  return sky*breath*rise;
}
vec2 onMap(vec3 L, float half_){ return L.xy/sqrt(1.+abs(L.z))*(.5/half_) + .5; }
/** Height of the ice at a point of the map, after growing and melting. */
float iceAt(vec4 f, float grown, float left){
  float born = (1.-f.g)*${GROWN.toFixed(2)}; float h = f.r*smoothstep(0., .045, grown - born);
  return h*smoothstep(0., .085, f.a + .20*f.r - (1.-left)*1.24);
}
vec3 frosted(vec3 c, vec3 rd, vec3 behind, vec3 N, float ci, float whole, inout float veil){
  vec3 L = uFrostFrame*N; vec2 uv = onMap(L, ${FROST_HALF}), fw = fwidth(uv); float e = clamp(max(fw.x, fw.y)*.8, 1./2048., .004);
  float left = uFrost.x, grown = uCreep.w > 0. ? ${GROWN.toFixed(2)}*clamp(uCreep.w*2.9 - 1.2*length(N - uCreep.xyz) - .1, 0., 1.) : uFrost.y;
  vec4 f = texture2D(tFrost, uv); if (grown <= 0.) return c;
  float h = iceAt(f, grown, left)*whole;
  float hx = iceAt(texture2D(tFrost, uv + vec2(e,0.)), grown, left)*whole - h, hy = iceAt(texture2D(tFrost, uv + vec2(0.,e)), grown, left)*whole - h;
  vec3 X = vec3(uFrostFrame[0].x, uFrostFrame[1].x, uFrostFrame[2].x), Y = vec3(uFrostFrame[0].y, uFrostFrame[1].y, uFrostFrame[2].y);
  vec3 n = normalize(N - (X*hx + Y*hy)*(.0019/e)); // relief of the needles
  // front light: cool from the window, a little warmth from the lamp; the ice also glows with what stands behind it
  vec3 Ln = uRoom*n; float win = max(dot(Ln, vec3(-.60,.62,.505)), 0.), lamp = max(dot(Ln, vec3(.87,.10,.48)), 0.);
  vec3 cool = uWindowCol*.35 + vec3(.38,.49,.68), front = cool*(.20 + 1.35*win*win) + uLampCol*lamp*.26;
  float dense = h/max(ci, .28), cover = 1. - exp(-dense*2.7);
  vec3 ice = mix(vec3(.20,.36,.62), vec3(.90,.95,1.), smoothstep(.12, .70, h));
  vec3 lit = ice*(front + behind*vec3(.52,.42,.40)*(.35 + .65*win));
  // facets: all the barbs on one side of a needle lie the same way and flash together
  float an = f.b*6.2831; vec3 facet = normalize(N + (X*cos(an) + Y*sin(an))*.55 + (n - N)*.8); float glint = pow(max(dot(reflect(rd, facet), normalize(vec3(-.688,.679,-.255)*uRoom)), 0.), 22.);
  lit += (cool*1.4 + vec3(.25))*glint*smoothstep(.2, .55, h)*.9;
  // and here and there one crystal catches the light, slowly
  vec2 g = uv*210., id = floor(g); float rnd = fract(sin(dot(id, vec2(127.1,311.7)))*43758.5453), rn2 = fract(rnd*91.7);
  if (rnd > .90) { vec2 d = abs(fract(g) - .5 - vec2(rn2-.5, fract(rnd*37.3)-.5)*.6); float tw = sq(max(sin(uTime*(.35+.5*rn2) + rnd*400. + dot(rd, vec3(90.,70.,90.))), 0.)); lit += vec3(1.3,1.35,1.5)*tw*tw*tw*smoothstep(.13, .0, length(d))*smoothstep(.12,.4,h); }
  veil *= (1. - smoothstep(.0, .10, h)*.94)*(1. - .85*uFrost.z);
  // where it has just let go, a film of water: its edge runs smoothly ahead of the ice, light on one side and dark on the other
  if (left < 1.) { float m = f.a - (1.-left)*1.24, w = max(fwidth(m), .006); behind *= 1. + .34*exp(-sq((m+.034)/w)) - .20*exp(-sq((m+.034+w*1.6)/(w*1.3))); behind += cool*.10*exp(-sq((m+.034)/w))*win; }
  return mix(behind*mix(vec3(1.), vec3(.80,.90,1.), min(h*3.,1.)), lit, cover*.93);
}

// ---- water on the outside: breath, finger strokes, drops
uniform sampler2D tFilm, tDrops; uniform mat3 uWetFrame; uniform vec2 uWet; // x 1 while anything is wet, y 1 while it comes from melting ice
uniform vec3 uDown;
/** Breath: a grey bloom that blurs and lifts what is behind it. Twelve reads, only where there is fog. */
vec3 fogged(vec3 c, vec2 u, float fog, vec3 N, float ci){
  float thick = 1. - exp(-fog*3.4); vec2 k = vec2(projectionMatrix[0][0], projectionMatrix[1][1])*(.16 + .75*thick)*.5/max(uDist - RAD*.6, 1.); float turn = 6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))); vec2 d = vec2(cos(turn), sin(turn)); vec3 s = c*1.5; float w = 1.5; // turned from pixel to pixel: the fine grain of a thousand droplets
  for (int i=0;i<12;i++) { d = mat2(-.7373689,.6754903,-.6754903,-.7373689)*d; s += under(u + d*k*sqrt((float(i)+.5)/12.)); w += 1.; }
  s /= w; vec3 Ln = uRoom*N; float win = max(dot(Ln, vec3(-.60,.62,.505)), 0.), lamp = max(dot(Ln, vec3(.87,.10,.48)), 0.);
  vec3 milk = s*.48 + (uWindowCol*(.19 + .26*win) + uLampCol*(.045 + .07*lamp) + vec3(.016,.018,.023));
  return mix(c, milk, thick*(.90 + .10*(1.-ci)));
}
/** A drop: a small strong lens that shows the scene upside down, dark round the edge, with the window in it. */
vec3 dropped(vec3 c, vec4 drop, vec2 u, vec3 rd, vec3 N, vec3 dawnlight){
  vec2 sl = drop.rg*2.-1.; vec3 D = normalize(uDown - N*dot(N, uDown)), S = cross(N, D), t = S*sl.x + D*sl.y, n = normalize(N + t*1.1);
  vec2 off = (mat3(viewMatrix)*t).xy*vec2(projectionMatrix[0][0], projectionMatrix[1][1])*.5*(4.2/uDist);
  vec3 b = mix(under(u - off), dawnlight*(1. + .5*sl.y), uFrost.z)*1.08 + .008; float e = dot(sl, sl);
  b *= 1. - .66*smoothstep(.45, 1., e); vec3 L = uRoom*reflect(rd, n);
  b += uWindowCol*(1.5*smoothstep(.93,.975, dot(L, vec3(-.688,.679,-.255))) + .10*smoothstep(-.2,.9,L.y)) + uLampCol*1.3*smoothstep(.955,.985, dot(L, vec3(.985,.165,.05)));
  return mix(c, b, drop.a);
}

// ---- the wall itself: rings from a knock, cracks, silver, air. A shift of the picture along the glass is a vector in world units.
uniform float uPx, uRinging; uniform vec4 uRing[2], uBubble[3], uBubbleLook; // rings: xyz where, w age in seconds (< 0 none)   bubble: xyz where, w radius
uniform sampler2D tCrack; uniform mat3 uCrackFrame; uniform vec4 uCrack; //     cracks have run to x, silver to y; z how plainly it shows, w flash
const vec3 WINDOW = vec3(-.688,.679,-.255), LAMP = vec3(.985,.165,.05);
vec2 nudge(vec3 t){ return (mat3(viewMatrix)*t).xy*vec2(projectionMatrix[0][0], projectionMatrix[1][1])*.5/max(uDist - RAD*.5, 1.); }
vec3 rings(vec3 N){ // xy shift, z light
  vec3 o = vec3(0.);
  for (int i=0;i<2;i++) { vec4 k = uRing[i]; if (k.w < 0.) continue;
    float c = dot(N, k.xyz), a = acos(clamp(c, -1., 1.)), x = (a - k.w*2.5)/(.045 + .06*k.w), e = exp(-x*x - k.w*3.); vec3 t = k.xyz - N*c; t /= max(length(t), 1e-3);
    o += vec3(nudge(t*sin(x*2.4)*e*.17), e*cos(x*2.4) + exp(-sq(a/.022) - k.w*11.)); }
  return o;
}
float seamD, seamS; vec3 seamOut; // nearest crack: distance in world units, how far along it, the way away from it
void lookForCracks(vec3 N){
  seamD = 9.; seamS = 9.; seamOut = vec3(0.); vec3 C = uCrackFrame*N; if (C.z < .3) return; vec2 at = onMap(C, ${CRACK_HALF}); if (max(abs(at.x-.5), abs(at.y-.5)) > .498) return;
  vec4 k = texture2D(tCrack, at); seamD = k.r*${(CRACK_WIDE * R).toFixed(3)}; seamS = k.g; vec2 s = k.ba*2.-1.;
  seamOut = vec3(uCrackFrame[0].x, uCrackFrame[1].x, uCrackFrame[2].x)*s.x + vec3(uCrackFrame[0].y, uCrackFrame[1].y, uCrackFrame[2].y)*s.y;
}
vec3 seams(vec3 c, vec3 rd, vec3 P, vec3 N, float pw, float plain){
  float on = smoothstep(uCrack.x, uCrack.x - .025, seamS)*plain; if (on <= 0. || seamD > .5) return c;
  vec3 W = WINDOW*uRoom, T = W - N*dot(N,W); float face = dot(seamOut, normalize(T)), w = .005 + .013*(1.-seamS);
  // the bare crack: a bright hair with a dark one beside it, and the broken face inside the wall shining on one side
  float bare = 1. - smoothstep(uCrack.y, uCrack.y - .03, seamS), hair = clamp((w - seamD)/pw + .5, 0., 1.)*on;
  // the pit where the stone hit: crushed white in the middle, and round it the cone that has come loose, bright toward the window, dark away from it
  vec3 C = uCrackFrame*N; float pit = length(C.xy)*RAD;
  vec3 pitOut = normalize(N - vec3(uCrackFrame[0].z, uCrackFrame[1].z, uCrackFrame[2].z)*C.z + 1e-5);
  if (pit < .5) { float side_ = dot(pitOut, normalize(T)), cone = clamp((.25 - pit)/pw + .5, 0., 1.)*bare*on, crush = clamp((.075 + .02*sin(atan(C.y, C.x)*5.) - pit)/pw + .5, 0., 1.)*bare*on;
    c *= 1. - cone*(.18 + .40*smoothstep(-.1, -.9, side_))*smoothstep(.05, .24, pit); c += (uWindowCol*.62 + uLampCol*.1)*cone*(.12 + sq(max(side_, 0.)))*smoothstep(.04, .24, pit); c = mix(c, uWindowCol*.75 + uLampCol*.18 + .10, crush*.85); }
  c *= 1. - (.62 - .22*face)*clamp((w*2.7 - seamD)/pw + .5, 0., 1.)*on*bare; vec3 bright = uWindowCol*(.42 + .75*face*face) + uLampCol*.22 + .05;
  c = mix(c, bright, hair*bare*.9) + uWindowCol*bare*on*max(face, 0.)*smoothstep(.26, .0, seamD)*(.10 + .06*sin(seamS*190. + seamD*40.)) + (uWindowCol + .25)*uCrack.w*exp(-sq(seamD/(w*1.5 + pw*.7)))*on*.8;
  float run = 1. - bare; if (run <= 0.) return c;
  // silver, run in like solder: a round drop in the pit, and from it a thin raised bead that swells and thins as it is drawn along
  float gw = (.024 + .016*sq(1.-seamS))*(1. + .13*sin(seamS*61. + sin(seamS*23.)*2.) + .07*sin(seamS*151. + 1.7))*(.35 + .65*run), drop = .118*run,
     line = seamD - gw, ball = pit - drop, h = clamp(.5 + .5*(ball - line)/.045, 0., 1.), edge = mix(ball, line, h) - .045*h*(1.-h), g = clamp(.5 - edge/pw, 0., 1.)*on*run;
  vec3 lean = mix(pitOut*min(pit/max(drop, .01), 1.), seamOut*min(seamD/gw, 1.), h), beat = vec3(sin(P.y*11.+P.z*7.), sin(P.z*12.-P.x*5.), sin(P.x*13.+P.y*8.)) + .6*vec3(sin(P.y*37.), sin(P.z*41.), sin(P.x*33.)),
     n = normalize(N + lean*1.05 + .035*beat), L = reflect(rd, n), Ln = uRoom*n, Lr = uRoom*L;
  float win = max(dot(Ln, normalize(WINDOW + vec3(0.,0.,1.))), 0.), lamp = max(dot(Ln, normalize(LAMP + vec3(0.,0.,1.))), 0.), above = smoothstep(-.12, .20, Lr.y); win = sq(sq(sq(win))); lamp = sq(sq(sq(lamp)));
  vec3 shine = roomLight(L, .10)*2.0 + uWindowCol*(mix(.035, .27, above) + .45*win) + uLampCol*(mix(.035, .16, above) + .50*lamp) + .02; // the desk below is dark, the room above it light
  vec3 silver = vec3(.88,.94,1.02)*mix(vec3(dot(shine, vec3(.3,.6,.1))), shine, .35) + (uWindowCol*2.2*sq(sq(win)) + uLampCol*1.3*sq(sq(lamp)));
  c = mix(c, vec3(.030,.033,.040)*(uWindowCol*.6 + uLampCol*.4 + .2), clamp((gw*.45 - edge)/pw + .5, 0., 1.)*on*run*.75);
  float ahead = (seamS - uCrack.y + .012)*${(CRACK_LONG * R).toFixed(1)};
  return mix(c, silver, g) + vec3(1.05,1.02,1.)*exp(-(sq(ahead) + sq(seamD))/sq(.07 + pw))*plain; // and the molten drop that runs ahead
}
float airR, airSoft; vec3 airOut; // place inside the bubble: 0 middle .. 1 edge, and the way out
void lookForAir(vec3 N){
  airR = 9.; airOut = vec3(0.); float f = 0.; vec3 along = normalize(vec3(uBubbleLook.x, 0., uBubbleLook.y));
  for (int i=0;i<3;i++) { vec4 b = uBubble[i]; if (b.w <= 0.) continue; vec3 d = N - b.xyz; float s = dot(d, along); d -= along*s*(1. - 1./(1. + uBubbleLook.z + uBubbleLook.w*.6)); d *= 1. + uBubbleLook.w*.3; float q = dot(d,d)/(b.w*b.w) + 1e-4; q = 1./(q*q); f += q; airOut += d*q; }
  if (f > .03) { airR = pow(f, -.25); airOut /= max(length(airOut), 1e-6); } // beads run together before they are one
  airSoft = clamp(fwidth(airR), .02, .5);
}
vec3 air(vec3 c, vec3 N, float r, vec3 outward, float soft_){
  vec3 W = WINDOW*uRoom, T = normalize(W - N*dot(N,W)), M = LAMP*uRoom; M = normalize(M - N*dot(N,M)); float a = dot(outward, T), l = dot(outward, M), in_ = smoothstep(1.+soft_, 1.-soft_, r);
  c *= 1. - .80*smoothstep(.66, .90, r)*smoothstep(1.10+soft_, .97, r); //                      the dark meniscus
  c += in_*(uWindowCol*(.16*smoothstep(1., .0, r) + .85*exp(-sq((r-.86)/.085))*(.10 + sq(max(a,0.)) + .45*sq(max(-a,0.)))) + uLampCol*.55*exp(-sq((r-.86)/.08))*sq(max(l,0.)));
  return c + uWindowCol*1.9*smoothstep(.17+soft_, .10, length(outward*r - T*.52))*in_ + uLampCol*.9*smoothstep(.11+soft_, .05, length(outward*r - M*.6))*in_; // window and lamp, small, on its cap
}
const vec3 SEED[3] = vec3[3](vec3(-.327,.402,.855), vec3(.561,-.095,.822), vec3(.208,.640,-.740)); // three pinhead seeds from the furnace

void main(){
  vec3 rd = normalize(vRay), hub = -cameraPosition/uDist; float along = dot(rd, hub); vec3 side = rd - hub*along; float s = length(side); side /= max(s, 1e-6);
  float b = along > 0. ? s*uDist/RAD : 2.; // how far from the centre the ray passes: 0 middle, 1 rim
  vec2 uv0 = toScreen(rd); float aa = max(fwidth(b), 1e-5);
  if (uDist <= RAD) { gl_FragColor = vec4(under(uv0), 1.); return; } // between the walls: nothing but the view
  float cover = clamp((1.-b)/aa + .5, 0., 1.); if (cover <= 0. && uNear < .5) discard;
  b = min(b, 1.); float ci = sqrt(1.-b*b); vec3 P = cameraPosition + rd*(-dot(cameraPosition, rd) - ci*RAD), N = normalize(P);

  // ---- through the water
  float q = lensAt(b); vec2 off = unevenness(N); vec3 c, ring = vec3(0.);
  if (uRinging > 0.) { ring = rings(N); off += ring.xy; }
  if (uCrack.x > 0.) { lookForCracks(N); off -= nudge(seamOut*exp(-seamD*4.2)*(.16 - .10*smoothstep(uCrack.y, uCrack.y-.05, seamS))*smoothstep(uCrack.x, uCrack.x - .04, seamS)*uCrack.z*uVeil*(1.-.6*seamS)); } // each splinter sits a little askew
  float airy = N.y > .5 ? uVeil : 0.; if (airy > 0.) { lookForAir(N); if (airR < 1.) off += nudge(airOut*uBubble[0].w*RAD*1.5*airR*sq(airR)*airy); else if (airR > 1.3) airy = 0.; }
  if (b < .76) c = under(toScreen(passing(hub, side, q, uDist)) + off);
  else { // toward the rim colours part a little; the four reads also keep the squeezed picture from flickering
    float dq = abs(lensAt(b + aa) - q), w = max(dq*.42, min(uBend*.0036*smoothstep(.76,.95,b), dq*2.2)); // where the picture turns back it is stretched, and colours that parted as far as elsewhere would become four ghosts
    vec2 ua = toScreen(passing(hub, side, q - 1.5*w, uDist)) + off, ub = toScreen(passing(hub, side, q + 1.5*w, uDist)) + off;
    float span = length((ub - ua)*uFrame.zw*vec2(textureSize(tInterior, 0)));
    if (span > 5.) { // squeezed so hard that four reads would miss most of it: a row of spruces would turn into coloured noise
      float n = min(ceil(span*.6), 16.), part = mix(.34, .10, smoothstep(5., 16., span)); vec3 sum = vec3(0.), all = vec3(1e-4);
      for (float i = .5; i < n; i++) { float t = i/n; vec3 k = max(1. - abs(t - vec3(.5 + part, .5, .5 - part))/.5, 0.); sum += k*min(under(mix(ua, ub, t)), vec3(4.)); all += k; }
      c = sum/all;
    } else {
      vec3 s0 = under(ua), s1 = under(mix(ua,ub,.3333)), s2 = under(mix(ua,ub,.6667)), s3 = under(ub);
      c = vec3(s2.r*.4+s3.r*.6, (s1.g+s2.g)*.5, s1.b*.4+s0.b*.6);
    }
  }

  if (airy > 0.) c = mix(c, air(c, N, airR, airOut, airSoft), airy);
  if (uDetail > 0.) for (int i=0;i<3;i++) { vec3 d = N - SEED[i]; float r = length(d)/(.0052 + .0021*float(i)); if (r < 1.3) c = mix(c, air(c, N, r, d/max(length(d),1e-6), clamp(uPx*uDist/(.05 + .02*float(i)), .02, .5)), uDetail*uVeil*.8); }
  c *= 1. + .16*ring.z;
  if (uCrack.x > 0.) c = seams(c, rd, P, N, max(uPx*length(P - cameraPosition), 1e-4), uCrack.z*uVeil);

  float veil = uVeil; vec4 film = vec4(0.,1.,0.,0.), drop = vec4(.5,.5,0.,0.); vec3 early = vec3(0.);
  if (uWet.x > .5) { vec3 W = uWetFrame*N; if (W.z > -.15) { vec2 at = onMap(W, ${WET_HALF});
    film = texture2D(tFilm, at); drop = texture2D(tDrops, at); float fog = film.r*film.g;
    if (fog > .003 && uWet.y < .5) { c = fogged(c, toScreen(passing(hub, side, q, uDist)) + off, fog, N, ci); veil *= 1. - .8*min(fog*2., 1.); c *= 1. - .30*min(fwidth(film.g)*1.4, 1.)*min(film.r*2., 1.); }
  } }
  if (uFrost.x > 0.) { if (uFrost.z > 0.) early = dawn(passing(hub, side, q, uDist)); c = mix(c, early, uFrost.z); c = frosted(c, rd, c, N, ci, mix(1., film.g, uWet.y), veil); }
  if (drop.a > .004) c = dropped(c, drop, toScreen(passing(hub, side, q, uDist)) + off, rd, N, early);

  // ---- the wall of the ball and the room around it
  if (uVeil > 0.) {
    vec3 V = -rd, T = (N - V*ci)/max(b, 1e-4), Nw = normalize(N + .0035*vec3(sin(N.y*9.+N.z*4.), sin(N.z*8.-N.x*5.), sin(N.x*7.+N.y*6.))); // a trace of unevenness
    float F = .035 + .965*sq(sq(1.-ci))*(1.-ci);
    vec3 L = reflect(rd, Nw), refl = roomLight(L, uSoft) + below(P, L), Ln = uRoom*N;
    vec3 rimCol = uWindowCol*sq(max(dot(Ln, vec3(-.66,.72,.2)), 0.)) + uLampCol*(.9*sq(max(dot(Ln, vec3(.93,.05,.3)), 0.)) + .10);
    c *= 1. - veil*(.10*smoothstep(.55,.95,b) + .62*smoothstep(.945,.990,b));
    c = mix(c, refl, F*mix(veil, uVeil, .35)) + refl*.055*veil;
    float b2 = b*1.17; if (b2 < 1.) c += veil*.034*smoothstep(1.,.93,b2)*roomLight(reflect(rd, V*sqrt(1.-b2*b2) - T*b2), uSoft + .05); // upside down, from the back wall
    float lw = max(.0030, aa*.8); c += uVeil*rimCol*(.34*exp(-sq((b-.9715)/lw)) + .55*smoothstep(1.-max(.0062, aa*1.8), 1.-aa*.4, b));
  }
  gl_FragColor = vec4(c, cover);
}`;
