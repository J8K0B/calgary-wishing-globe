import { Mesh, PlaneGeometry, SphereGeometry, ShaderMaterial, BackSide } from 'three';
import { GLSL_SHADE, look, DESK } from './shade.js';
import { places } from './things.js';

// The desk: planks of old zelkova (keyaki), oiled, their grain running toward the wall so the figure keeps its shape
// at a low angle. Growth rings are real: each plank is a flat cut through its own slightly conical, slightly crooked trunk.
const DESK_FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP; uniform vec4 uPlace[4];
/** The things on the desk keep the light from the wood under and behind them. */
float underThings(vec2 p){
  float k = 1.;
  for (int i = 0; i < 4; i++) {
    vec4 a = uPlace[i]; vec2 d = (p - a.xy)/a.w; if (dot(d,d) > 330.) continue; float c = cos(a.z), s = sin(a.z); d = vec2(d.x*c - d.y*s, d.x*s + d.y*c); // into the thing's own frame
    vec2 h = i == 0 ? vec2(2.3) : i == 1 ? vec2(5.7,3.2) : i == 2 ? vec2(3.0,6.6) : vec2(2.7,.35); vec2 q = abs(d) - h; float r = length(max(q, 0.)) + min(max(q.x,q.y), 0.) - (i == 0 ? .6 : .25);
    float near = i == 2 ? .55 : i == 0 ? .85 : .8, reach = i == 0 ? 2.2 : i == 2 ? .55 : 1.2; k *= 1. - near*exp(-max(r, 0.)/reach) * smoothstep(-6., 0., r + 6.);
    if (i == 3) { vec2 e = d - vec2(.98, clamp(d.y, -9.4, 13.2)); k *= 1. - .6*exp(-length(e)*1.7)*smoothstep(-16., 12., d.y + 4.); } // the brush lies ever closer to the wood
  }
  return k;
}
/** Colour in rgb, polish in a; sl: slope of the grain. */
vec4 zelkova(vec2 p, vec2 px, out vec2 sl){
  const float W = 15.5;
  float x = p.x + 3.4, i = floor(x/W), b0 = (i + .24*(hash11(i*7.3+1.) - .5))*W, b1 = (i + 1. + .24*(hash11(i*7.3+8.3) - .5))*W;
  if (x < b0) { i -= 1.; b1 = b0; b0 = (i + .24*(hash11(i*7.3+1.) - .5))*W; } else if (x > b1) { i += 1.; b0 = b1; b1 = (i + 1. + .24*(hash11(i*7.3+8.3) - .5))*W; }
  vec3 h = hash33(vec3(i, 3.7, 1.9)); float u = x - .5*(b0+b1), z = p.y + h.x*70.;
  float n1 = vnoise(vec3(u*.13, z*.031, i*7.)), n2 = vnoise(vec3(u*.42, z*.085, i*3.+20.)), n3 = vnoise(vec3(u*1.3, z*.21, i*5.+40.));
  float cx = u - (h.y - .5)*7. + (vnoise(vec3(z*.043, i*5., 1.)) - .5)*5.;
  float depth = 3.2 + 4.5*h.z + (h.x > .5 ? 1. : -1.)*(.035 + .05*h.y)*(p.y + 6.) + (n1 - .5)*5.;
  float r = length(vec2(cx, depth)) + (n2 - .5)*.75 + (n3 - .5)*.16;
  float ring = r*1.72 + (vnoise(vec3(r*.55, i, 2.)) - .5)*2.2, f = fract(ring);
  float fw = max(length(vec2(cx, 0.))/max(r, .1)*px.x*1.72 + px.y*.09, 1e-4), seen = smoothstep(.75, .22, fw);
  float late = smoothstep(.20, .86, f) * smoothstep(1., .93, f), early = smoothstep(.30, .03, f) + smoothstep(.97, 1., f);
  vec3 lightw = vec3(.168,.083,.040), darkw = vec3(.062,.0265,.0125);
  float fig = mix(.42, late, seen)*(.55 + .55*n2);
  vec3 c = mix(lightw, darkw, fig*.80);
  c *= .80 + .40*n1; c *= .86 + .28*h.y; c = mix(c, c*vec3(1.10,.88,.70), n2*.5);
  sl = vec2(0.); float polish = 1. - .35*fig*seen;
  // pores: short dark lines along the grain, thickest in the spring wood
  float fine = smoothstep(.034, .014, px.x);
  if (fine > 0.) {
    vec4 fb = vnoised(vec3(u*13., z*.55, i)); c *= 1. + (fb.x - .5)*.30*fine; sl.x += fb.y*.011*fine;
    vec2 q = vec2(u*8.5, z*.62 + vnoise(vec3(u*8.5, i, 4.))*3.), qi = floor(q), qf = fract(q); vec3 hh = hash33(vec3(qi, i));
    float len = .18 + .30*hh.z, w = .10 + .10*hh.y, dash = smoothstep(w + px.x*8., w*.4, abs(qf.x - .3 - .4*hh.x)) * smoothstep(len, len*.7, abs(qf.y - .5)) * step(.30 + .55*(1.-early*seen), hh.x*.35 + hh.y*.65);
    c *= 1. - .62*dash*fine; polish *= 1. - .5*dash*fine; sl.x += (qf.x - .5)*dash*.05*fine;
  }
  // the joints, eased by a plane and dark with years
  float e = min(x - b0, b1 - x), g = smoothstep(.055 + px.x, .02, e);
  c *= 1. - .90*g; c *= 1. - .22*smoothstep(.9, 0., e); polish *= 1. - .8*g; sl.x += (x - b0 < b1 - x ? -1. : 1.)*smoothstep(.20, .05, e)*.30*(1.-g);
  return vec4(c, polish);
}
void main(){
  vec3 V = normalize(cameraPosition - vP); mat3 fr = transpose(uRoom); // columns: the room's axes in the world
  vec3 p = toRoom(vP), v = uRoom*V;
  vec2 q = mat2(.988,-.156,.156,.988)*p.xz; // nobody puts a desk quite square
  vec2 px = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y))));
  vec2 sl; vec4 w = zelkova(q, px, sl); float polish = w.a;
  // a ring left by a cup, twice
  for (int i = 0; i < 2; i++) { vec2 c = i == 0 ? vec2(13.6, 9.2) : vec2(14.3, 9.9); vec2 d = p.xz - c; float r = length(d); if (r > 3.3 + px.x) continue; float a = atan(d.y, d.x), k = smoothstep(.16 + px.x, .02, abs(r - 2.9 + .05*sin(a*3.))) * smoothstep(.25, .6, vnoise(vec3(a*1.4 + float(i)*9., 1., 2.)));
    w.rgb = mix(w.rgb, w.rgb*vec3(.52,.48,.46), k*(i == 0 ? .75 : .4)); polish *= 1. - k*.4; w.rgb *= 1. + .10*smoothstep(2.9, 2.2, r)*(i == 0 ? 1. : 0.); }
  // scratches
  { vec2 a = vec2(-12.5, 10.2), b = vec2(-7.4, 12.1), d = b-a; float t = sat(dot(p.xz-a, d)/dot(d,d)); float s = distance(p.xz, a + d*t + vec2(0., .25*sin(t*3.1))); float k = smoothstep(.030 + px.x*.7, 0., s)*smoothstep(0.,.1,t)*smoothstep(1.,.8,t); w.rgb = mix(w.rgb, vec3(.26,.15,.08), k*.6); sl += vec2(.2,-.1)*k; }
  float ct; vec3 e = deskLight(p, ct); { float s = underThings(p.xz); e *= s; polish *= .3 + .7*s; }
  vec3 c = w.rgb * e;
  // polish: what the wood mirrors, long and soft
  vec3 n = normalize(vec3(-sl.x, 1., -sl.y)); float nv = sat(v.y), F = .035 + .62*pow5(1.-nv);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 g = uGlobeAt; vec3 m = vec3(0.); float hit = 0.;
  { // the base and the glass, standing on their heads
    vec2 o = p.xz - g.xz, d = r.xz; float A = dot(d,d), B = dot(o,d), C = dot(o,o) - 116., H = B*B - A*C;
    float t = H > 0. ? (-B - sqrt(H))/A : -B/A, y = t > 0. ? t*r.y : 99., soft = .18 + t*.030;
    float side = smoothstep(-9. - t*1.6, 9. + t*.5, H/max(A,.01)*.25);
    if (t > 0.) {
      vec2 at = (o + d*t)/10.8; vec3 wr = normalize(vec3(at.x, .10, at.y)); vec3 L = normalize(uLampPos);
      float lit = pow(sat(dot(normalize(wr + vec3(0.,0.,.2)), normalize(L + v))), 14.), win = pow(sat(dot(wr, normalize(vec3(-.52,.60,.61) + v))), 10.);
      float band = smoothstep(1.15-soft, 1.15+soft, y)*smoothstep(2.05+soft, 2.05-soft, y), collar = smoothstep(3.95-soft, 3.95+soft, y)*smoothstep(4.4+soft, 4.4-soft, y);
      vec3 b = vec3(.006) + uWall*.5 + uLampCol*uLampK*lit*.10 + uWindowCol*win*.05;
      b += vec3(1.,.66,.28)*(band*.24 + collar*.85)*(uWall*2. + uLampCol*uLampK*(.03 + .22*lit) + uWindowCol*(.02 + .10*win) + uGlowSky*.10*collar);
      vec3 gl = globeLook(transpose(uRoom)*normalize(vec3(at.x*9.4, y - 8.1, at.y*9.4))*10.);
      b = mix(b, gl*.8, smoothstep(4.35-soft, 4.35+soft, y));
      hit = side/(1. + abs(g.y)*2.); m = b;
    }
  }
  // the far end of the desk is nobody's business, but its polish still carries the window and the lamp, drawn out into long soft streaks
  float away = smoothstep(17., -30., p.z), aside = smoothstep(22., 52., abs(p.x + 2.)); c *= 1. - .55*smoothstep(12., 34., p.z);
  c *= mix(1., .20, away)*mix(1., .35, aside);
  float t = (WALL_Z - p.z)/min(r.z, -.02); vec2 far = p.xy + r.xy*t + vec2(sl.x*30., 0.), W = far - uWinDisc.xy, L = far - uLampDisc.xy; float behind = smoothstep(-.05, -.5, r.z);
  vec3 sky = uWall*1.1 + uWindowCol*uWinDisc.z*behind*(.15*exp(-W.x*W.x/170. - W.y*W.y/900.) + .035*exp(-dot(W,W)/2200.)) + uLampCol*uLampDisc.z*uBreath*behind*(.26*exp(-L.x*L.x/110. - L.y*L.y/800.) + .06*exp(-dot(L,L)/1600.));
  float kept = F*polish*.95*ct; c = mix(c, mix(sky, m, hit), kept);
  { // the lit snow lies on the varnish as a breath of blue, the lanterns as a breath of amber
    vec2 d = p.xz - uGlobeAt.xz; float R = length(d), near = smoothstep(11.05, 14.5, R)*exp(-max(R - 13., 0.)*.13)/(1. + abs(uGlobeAt.y)); vec2 wd = (transpose(uRoom)*vec3(d.x,0.,d.y)).xz/max(R, 1.);
    c += (uGlowSky*1.15 + uGlowLamp*lanternSide(wd)*.85*uBreath)*near*(.055 + .10*F)*polish; }
  gl_FragColor = vec4(c, 1.);
}`;

const WALL_FS = /* glsl */ `
${GLSL_SHADE}
varying vec3 vP;
void main(){
  vec3 o = toRoom(cameraPosition), d = normalize(uRoom*(vP - cameraPosition));
  vec3 c = farRoom(o, d, 0.);
  gl_FragColor = vec4(c, 1.);
}`;

export function buildDesk(ctx) {
  const uniforms = {
    ...look,
    uPlace: places,
    uTime: ctx.u.uTime,
    uNight: ctx.u.uNight,
    uLamp: ctx.u.uLamp,
    uHover: ctx.u.uHover,
    uHoverAmt: ctx.u.uHoverAmt,
  };
  const vertexShader =
    'varying vec3 vP; void main(){ vec4 w = modelMatrix*vec4(position,1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }';
  const desk = new Mesh(
    new PlaneGeometry(150, 100, 1, 1).rotateX(-Math.PI / 2).translate(0, DESK, 16),
    new ShaderMaterial({ name: 'desk', uniforms, vertexShader, fragmentShader: DESK_FS }),
  );
  desk.name = 'desk';
  desk.renderOrder = 4; // after the globe and the things on it: what they hide need not be computed
  const wall = new Mesh(
    new SphereGeometry(1, 16, 12),
    new ShaderMaterial({
      name: 'far-room',
      uniforms,
      side: BackSide,
      depthWrite: false,
      depthTest: true,
      fragmentShader: WALL_FS,
      vertexShader:
        'varying vec3 vP; void main(){ vP = cameraPosition + position*50.; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.); gl_Position.z = gl_Position.w*.999999; }',
    }),
  );
  wall.name = 'far-room';
  wall.frustumCulled = false;
  wall.renderOrder = 5;
  ctx.roomFrame.add(desk, wall);
  return {
    desk,
    wall,
    dispose() {
      for (const m of [desk, wall]) {
        m.geometry.dispose();
        m.material.dispose();
        m.removeFromParent();
      }
    },
  };
}
