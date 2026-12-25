import { GLSL_UNIFORMS, GLSL_NOISE, GLSL_SURFACE } from '../../core/glsl.js';

// How a lump of smoke moves and looks. What the sixteen numbers mean is written in vapour.system.js.
const COMMON = /* glsl */ `
precision highp float;
${GLSL_UNIFORMS}
${GLSL_NOISE}
`;

export const VERT = /* glsl */ `
${COMMON}
uniform vec2 uDrift; uniform float uCalm; uniform vec4 uPart; uniform float uParted;
out vec3 vP; out vec3 vN; out vec3 vO; out vec4 vC; out vec3 vL; out float vOver; // vL: life 0..1, seed, size. vOver: height over the ground
float topAt(vec2 xz){ return textureLod(uTopMap, xz/19.2 + .5, 0.).r; } // the plan of core/glsl.js
mat2 turn(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main(){
  vec4 A = instanceMatrix[0], B = instanceMatrix[1], C = instanceMatrix[2], D = instanceMatrix[3];
  float age = uTime - A.w, t = age / B.x, seed = D.z, spread = abs(D.w);
  if (t <= 0. || t >= 1.) { gl_Position = vec4(0., 0., 9., 1.); vP = vN = vO = vL = vec3(0.); vC = vec4(0.); vOver = 0.; return; }
  vec3 c = A.xyz; vec2 gone = uDrift - D.xy;
  float up = 1. - pow(max(1. - t, 0.), 1.3);
  if (D.w < 0.) { // a puff: thrown out in all directions, held back by the water at once
    float a = seed*6.2831*7., e = fract(seed*13.7)*1.5 - .35;
    c += vec3(cos(a)*sqrt(1.-e*e*.9), e*.8, sin(a)*sqrt(1.-e*e*.9)) * spread * (1. - exp(-4.2*t));
    c.y += B.w * t; c.xz += gone * smoothstep(0., .8, t);
  } else { // a plume: holds its line at the mouth, then gives way to the current, swaying and winding about itself
    float h = B.w * up;
    c.y += h; c.xz += gone * (.2 + .8*t);
    float a = h * 4.1/(.25 + spread) - uTime*.31*uCalm + seed*1.7, r = spread * h * (.16 + .30*seed);
    c.xz += vec2(cos(a), sin(a)) * r;
    vec3 n = vec3(vnoise(c*1.9 + vec3(0., -uTime*.21, seed*3.)), vnoise(c.zxy*1.7 + vec3(uTime*.17, 9., seed*3.)), vnoise(c.yzx*1.9 + vec3(5., uTime*.19, seed*3.))) - .5;
    c += n * vec3(1., .45, 1.) * spread * h * 1.5 * uCalm;
  }
  c += uShakeOff * smoothstep(0., .3, t) * .8; c.xz += vec2(sin(uTime*7. + seed*40.), cos(uTime*6. + seed*31.)) * uShake * .05 * t;
  float size = mix(B.y, B.z, 1. - (1. - t)*(1. - t));
  // steam that has been asked to stand aside
  vec3 away = c - uPart.xyz; float near = (1. - smoothstep(uPart.w*.4, uPart.w*1.25, length(away))) * uParted;
  c.xz += normalize(away.xz + 1e-4) * near * uPart.w * .55;

  // the lump itself: a sphere pulled out of shape, turning slowly as it goes
  vec3 o = position; vec4 g = vnoised(o*1.35 + seed*57. + vec3(0., -t*.9, 0.)), g2 = vnoised(o*2.9 + seed*31.);
  float r = 1. + (g.x - .5)*.85 + (g2.x - .5)*.34;
  vec3 slope = g.yzw*1.35*.85 + g2.yzw*2.9*.34; vec3 n = normalize(o*r - (slope - dot(slope, o)*o)*.62);
  vec3 q = o*r*vec3(1., .86 + .3*seed, 1.);
  float a1 = seed*6.2831 + age*(.35 + .5*seed)*uCalm, a2 = seed*19. + age*.27*uCalm;
  q.xz = turn(a1)*q.xz; n.xz = turn(a1)*n.xz; q.xy = turn(a2)*q.xy; n.xy = turn(a2)*n.xy;
  vec3 wp = c + q*size;
  { // what it rises from, as one level or sloping plane for the whole lump: read point by point, the map would draw the teeth of its grid wherever a roof or a rock ends
    float e = size*.6; vec4 side = vec4(topAt(c.xz + vec2(e, 0.)), topAt(c.xz - vec2(e, 0.)), topAt(c.xz + vec2(0., e)), topAt(c.xz - vec2(0., e)));
    float mid = topAt(c.xz), roof = c.y + .06; vec4 floors = step(side, vec4(roof)); float m = step(mid, roof), many = m + dot(floors, vec4(1.)); // what is higher than the lump is a wall or a roof, not its floor
    vec2 lean = clamp(vec2(side.x - side.y, side.z - side.w)/(2.*e), -1., 1.) * vec2(floors.x*floors.y, floors.z*floors.w);
    vOver = many < .5 ? 9. : wp.y - (mid*m + dot(side, floors))/many - dot(lean, wp.xz - c.xz);
  }
  vO = o; vN = n; vP = wp; vC = vec4(C.rgb, C.a * (1. - .92*near)); vL = vec3(t, seed, size);
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`;

export const FRAG = /* glsl */ `
${COMMON}
${GLSL_SURFACE}
uniform vec4 uHaze;
in vec3 vP; in vec3 vN; in vec3 vO; in vec4 vC; in vec3 vL; in float vOver;
void main(){
  float t = vL.x, sd = vL.y, size = vL.z;
  vec3 n = normalize(vN), eye = cameraPosition - vP; float L = length(eye); vec3 v = eye/L;
  float px = length(fwidth(vP)) / size;
  // the way through a lump is longest in its middle
  float deep = clamp(dot(n, v), 0., 1.), body = deep*mix(deep, 1., .12);
  // teased fibres: noise pulled out along a direction that winds round the lump
  vec3 o = vO; float wind = o.y*2.2 + sd*30.; o.xz = mat2(cos(wind), -sin(wind), sin(wind), cos(wind))*o.xz;
  float f = vnoise(o*vec3(2.3, 1.5, 2.3) + sd*71.)*.62;
  f += vnoise(o*vec3(6.4, 3.2, 6.4) + sd*23.)*.38 * mix(1., .5, smoothstep(.05, .5, px)) + .10*smoothstep(.05, .5, px);
  #ifndef PLAIN
  float fine = 1. - smoothstep(.009, .028, px); // gone before they are finer than the pixels, or they would show as hatching
  if (fine > 0.) f += (vnoise(o*vec3(31., 7., 31.) + sd*11.) - .5)*.10*fine;
  #endif
  float thin = mix(.015, .72, smoothstep(.2, 1., t)); // it frays before it goes
  float a = smoothstep(thin, thin + .78, body*(.16 + 1.62*f)); // body, not deep: the edge must end in nothing, or every lump shows its outline
  a *= vC.a * smoothstep(0., .10, t) * (1. - smoothstep(.72, 1., t));
  // it neither cuts into the ground nor fills the lens
  a *= smoothstep(-.01, min(.16, size*.75), vOver);
  a *= smoothstep(size*.5 + .02, size*2.2 + .16, L);
  if (a < .004) discard;

  float wrap = pow(clamp(dot(n, uSunDir)*.5 + .5, 0., 1.), 1.35);
  float hollow = .66 + .46*f; // the depths between the fibres are darker and bluer
  vec3 amb = mix(uGroundColor, uSkyColor, clamp(n.y*.5 + .5, 0., 1.));
  vec3 glow = glowLight(vP, n); glow /= 1. + 2.6*glow.r; // the fire on the Tower tinges what drifts by, and does not turn it into rags of light
  vec3 c = vC.rgb * (uSunColor*wrap*.3183*(.55 + .5*hollow) + amb*hollow + (lanternLight(vP, n)*1.15 + glow)*(.6 + .4*hollow));
  float back = pow(clamp(dot(-v, uSunDir), 0., 1.), 5.);
  c += vC.rgb * uSunColor * back * .16 * (1. - deep*.7); // light behind it makes its edges shine
  { // the haze of the water, as in core/material.js
    float b = dot(vP, v), far = clamp(-b + sqrt(max(b*b - dot(vP, vP) + 94.5, 0.)), 0., L);
    c = mix(c, uHaze.rgb, 1. - exp(-far*uHaze.a));
  }
  gl_FragColor = vec4(c*a, a);
}`;
