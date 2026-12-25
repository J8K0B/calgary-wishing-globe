// What the Rockies are made of: limestone in tilted beds, snow on every ledge, scree at the foot of the walls, a dark hem of forest. The broad relief comes from
// the carved grid (two maps in polar coordinates) and the pile of beds from the same table that shaped the walls (sculpt.js), so the bands of the stone and
// the ledges are one thing. What the grid is too coarse for is worked out here from noise, each size fading before it would shimmer.
import {
  DataTexture,
  RGBAFormat,
  HalfFloatType,
  UnsignedByteType,
  LinearFilter,
  LinearMipmapLinearFilter,
  ClampToEdgeWrapping,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { GROUND } from '../../../core/layout.js';
import { NA, NR, A0, A1, R0, R1 } from './grid.js';
import { BEDS, DIP, RUN, TALL, bedTable } from './sculpt.js';

function map(data, w, h, type, name) {
  const t = new DataTexture(data, w, h, RGBAFormat, type);
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.name = name;
  t.needsUpdate = true;
  return t;
}
const F = (x) => x.toFixed(4);

const VERTEX = /* glsl */ `in vec4 aFoot; out float vFoot, vCut;`; // x: stands free of the land, y: the cut along the glass
const VERTEX_WORLD = /* glsl */ `vFoot = aFoot.x; vCut = aFoot.y;`;

const FRAGMENT = /* glsl */ `
in float vFoot, vCut;
uniform sampler2D tRelief; // slope x, slope z, how it lies against its neighbours (gully < 0 < rib), how much sky it sees
uniform sampler2D tKind;   // snow as a share, scree, running water, how far the beds stray
uniform sampler2D tBeds;   // the pile from below: shade, wall or ledge, seam, thin beds
uniform float uBounce;
uniform vec4 uRose; uniform vec2 uRoseFrom; uniform vec3 uRoseDir; // light on the summits while the city lies in the shade: rgb and how much; the heights where it begins and is full; where it comes from
uniform vec4 uRun3; uniform vec3 uSisters; // a light that runs along the range: where (along), how wide, how strong; and how brightly each of the Three Sisters answers
vec3 tilt(vec3 n, vec3 g){ return normalize(n - g + n*dot(g, n)); }
float bedAt(float s){ float u = (s - ${F(DIP.mid)})/${F(DIP.soft)}, a = abs(u); return ${F(DIP.left)}*(s - ${F(DIP.mid)}) + ${F(DIP.right - DIP.left)}*${F(DIP.soft * 0.5)}*(u + a + log(1. + exp(-2.*a))); }
`;

const SURFACE = /* glsl */ `
float ang = atan(p.x, -p.z), rad = length(p.xz), along = ang*${F(RUN)}, h = p.y - ${F(GROUND)};
float a1 = lodf(.07), a2 = lodf(.022), a3 = lodf(.007), a4 = lodf(.0024);
vec4 zero = vec4(.5,0.,0.,0.), n0 = vnoised(p*2.7), n1 = vnoised(p*8.5 + 2.*n0.x);
vec4 n2 = a1 > .01 ? vnoised(p*27. + n1.x) : zero, n3 = a2 > .01 ? vnoised(p*84.) : zero, n4 = a3 > .01 ? vnoised(p*260.) : zero, n5 = a4 > .01 ? vnoised(p*800.) : zero;
vec2 uv = vec2((ang - ${F(A0)})*${F(NA / (A1 - A0))} + .5 + (n2.x - .5)*a1*2.2, (rad - ${F(R0)})*${F(NR / (R1 - R0))} + .5 + (n1.x - .5)*a1*1.2)/vec2(${NA + 1}., ${NR + 1}.);
vec4 R = texture(tRelief, uv), K = texture(tKind, uv);
n = normalize(mix(n, normalize(vec3(-R.x, 1., -R.y)), vFoot));
float cav = R.z*vFoot, slope = length(R.xy)*${F(1 / TALL)}*vFoot;

float grit = (n1.x-.5)*.34 + (n2.x-.5)*.32*a1 + (n3.x-.5)*.22*a2 + (n4.x-.5)*.12*a3; // breaks every edge at every scale
vec3 gritSlope = n1.yzw*(8.5*.34) + n2.yzw*(27.*.32*a1) + n3.yzw*(84.*.22*a2) + n4.yzw*(260.*.12*a3);

// ---- limestone
float bed = h*${F(1 / TALL)} - bedAt(along) + (K.a - .5)*.24 + .18*(rad - ${F(RUN)}) + (n1.x - .5)*.010*a1;
vec4 B = texture(tBeds, vec2((bed - ${F(BEDS.from)})*${F(1 / (BEDS.to - BEDS.from))}, .5));
float wall = max(smoothstep(.80, 1.35, slope), vCut), weather = smoothstep(.35, .75, n0.x*.6 + vnoise(vec3(along*.8, h*.6, 3.))*.5);
vec3 rock = mix(vec3(.092,.102,.124), vec3(.300,.300,.308), .20 + .80*B.r);
n = normalize(n + vec3(0., 1., 0.)*(.55*(1. - B.g) - .16)*smoothstep(.7, 1.2, slope)*lodf(.05)); // the grid is too coarse for the edge of a ledge
rock = mix(rock, vec3(.345,.275,.205), weather*(.18 + .40*B.r)*.62); // iron in the stone, weathered to rust and honey
rock *= (.80 + .40*B.a*a1 + .16*(1. - a1)) * (1. - .50*B.b*wall);
float drip = vnoise(vec3(along*6.5 + n1.x*.4, h*.55, rad*3.)); // meltwater left dark streaks down the walls
rock *= 1. - .38*smoothstep(.52, .82, drip)*wall;
rock *= 1. + 1.25*grit;
vec4 b1 = a1 > .01 ? vnoised(vec3(along*1.4, bed*62., rad*1.4)) : zero, b2 = a2 > .01 ? vnoised(vec3(along*4., bed*210., rad*4.)) : zero, j1 = a1 > .01 ? vnoised(vec3(along*13. + 2.*b1.x, h*2.4, rad*13.)) : zero;
vec3 gr = n1.yzw*(8.5*.010) + n2.yzw*(27.*.0050*a1) + n3.yzw*(84.*.0031*a2) + n4.yzw*(260.*.00095*a3) + n5.yzw*(800.*.00022*a4);
gr.y += (b1.z*62.*.0075*a1 + b2.z*210.*.0016*a2)*wall; // thin beds stand out like the pages of a book
gr.xz += normalize(p.xz)*(j1.w*13.*.0060*a1*wall) + vec2(cos(ang), sin(ang))*(j1.y*13.*.0075*a1*wall); // and break along upright joints
rock *= mix(1., .62 + .66*b1.x, .55*wall*a1)*mix(1., .70 + .6*b2.x, .5*wall*a2);
if (a1 > .01) { // every bed is a row of blocks, no two of quite the same shade; here and there the joint between them has opened
  float at = bed*46. + 1.6*vnoise(vec3(bed*19., along*.5, 1.)), row = floor(at), x = along*(7. + 9.*hash11(row)) + 17.*hash11(row + 3.) + .9*n1.x + .5*n2.x, e = abs(fract(x) - .5), id = hash12(vec2(floor(x), row));
  rock *= 1. + a1*wall*((id - .5)*.30 - .34*smoothstep(.5 - max(.03, gPx*12.), .5, e)*smoothstep(.45, .8, vnoise(p*6.)*.6 + id*.4));
}
rock = mix(rock, vec3(.225,.220,.222)*(1. + 1.5*grit), K.g*.8); // scree is the same stone in small pieces

// ---- snow lies on ledges, in gullies, on every slope that holds it. K.r already knows how much of the place is ledge; near by every thin bed carries its own line of white,
// here a long one and there none, where the wall leans out
float held = smoothstep(.30, .62, vnoise(vec3(along*2.6, bed*9., 7.))*.7 + n0.x*.3), shelf = 1. - B.g;
float cover = K.r + (uSnowCover - .80)*.42 - .10*smoothstep(.2, 1., cav) + (n0.x - .5)*.20 + .10*K.g;
cover += wall*held*(a1*.95*smoothstep(.54, .74, b1.x) + a2*.40*smoothstep(.55, .75, b2.x) + .16*(1. - a1)) + (.34*shelf - .10)*wall;
cover += .85*smoothstep(.42, .10, h) - 9.*vCut;
float pot = cover - .5 + grit*mix(.55, .85, a1);
vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx); float det = dot(dx, r1); det = abs(det) > 1e-12 ? det : 1e-12;
vec3 lip = (dFdx(cover)*r1 + dFdy(cover)*r2)/det + gritSlope*.7; lip -= n*dot(lip, n);
float ll = max(length(lip), 1e-3), aa = clamp(ll*gPx*.8, .03, .5), white = mix(smoothstep(-.34, .34, pot), smoothstep(-aa*.5, aa, pot), .35 + .65*a1);

// ---- the forest floor, up to where the trees give up; snow has swept some lanes clean
float line = 1.14 + .52*(fbm2(vec3(along*.62, 2.2, rad*.3)) - .5)*2. + .20*cav + (n1.x - .5)*.24;
float wood = smoothstep(.08, .24, h)*(1. - smoothstep(line - .16, line + .10, h))*(1. - .85*smoothstep(.22, .6, K.b))*(1. - .7*smoothstep(1.5, 2.3, slope))*vFoot*(1. - vCut)*mix(1., .28, a1); // near by the trees themselves are there (nature/forest)
float crowns = mix(.62, smoothstep(.36, .62, n2.x*.6 + n1.x*.4), a1);
rock = mix(rock, vec3(.022,.034,.034)*(1. + 1.4*grit), wood*.92); white *= 1. - wood*mix(.80, .92*crowns, a1)*mix(1., .45, a2);

s.albedo = rock; s.rough = .96; s.snowable = 0.; s.snow = white; s.height = .004; // equal to what the snow layer adds, so that it adds no edge of its own
float edge = pot/ll;
s.ao = mix(1., pow(R.w, 1.25), vFoot)*(1. - .30*(1.-white)*smoothstep(-.03, 0., edge)*a1);
// the city's snow throws light back up at the walls: it keeps the shaded faces from going grey
s.emissive = mix(rock, vec3(.83, .87, .92), white) * uSunColor * (uBounce * (.10 + smoothstep(.0, .5, uSunDir.y)*.5) * s.ao * (1.-n.y) * (1. + .5*clamp(cav, -1., 1.)) * (1. - .85*smoothstep(0., .45, dot(n, uSunDir))));
vec3 gs = n0.yzw*(2.7*.012) + n1.yzw*(8.5*.0045);
if (a1 > .01) { vec4 rip = vnoised(p*vec3(17., 46., 17.) + vec3(0., 1.8*n1.x, 0.)); gs += rip.yzw*vec3(17., 46., 17.)*(.0011*a1); }
gs += lip/ll*.65*(1. - smoothstep(0., .012, edge))*lodf(.012);
n = tilt(n, mix(gr, gs, white));
`;

// Less sky reaches into a gully than onto a rib, so gullies stay blue in any light. And between the city and the mountains there is air: they stand back a little, most
// at the foot, so that nothing up there is ever louder than the building in front.
const FINAL = /* glsl */ `
float hollow = smoothstep(.05, -.8, cav), rib = smoothstep(.15, 1., cav);
outgoingLight *= mix(vec3(1.), mix(vec3(1.035), vec3(.62, .755, .945), hollow), white*(rib + hollow));
vec3 bare = mix(rock, vec3(.83, .87, .92), white);
if (uRose.a > .001) { float up = smoothstep(uRoseFrom.x, uRoseFrom.y, h + .5*(n0.x - .5)); outgoingLight = mix(outgoingLight, outgoingLight*.5 + bare*uRose.rgb*(.22 + 1.25*max(0., dot(n, uRoseDir)))*s.ao, uRose.a*up); }
{ float d = (along - uRun3.x)/uRun3.y, run = uRun3.z*exp(-d*d)*smoothstep(1.2, 2.7, h);
  vec3 w = vec3(along - ${F(0.57 * RUN)}, along - ${F(0.74 * RUN)}, along - ${F(0.92 * RUN)})/.46; run += dot(uSisters, exp(-w*w))*smoothstep(2.4, 4., h);
  if (run > .001) outgoingLight += bare*vec3(1.55, .74, .30)*run*(.35 + .85*max(0., dot(n, vec3(-.55, .35, .76))))*s.ao; }
float air = (.10 + .20*smoothstep(4.2, .3, h))*smoothstep(4., 15., distance(cameraPosition, p))*(1. - .35*uNight);
outgoingLight = mix(outgoingLight, mix(uHaze.rgb, uSkyColor, .35), air);
`;

/** One material for all of it: near, far and in the river. Detail fades by the size of a pixel. */
export function rockMaterial(ctx, { relief, kind }) {
  const uniforms = {
    tRelief: { value: map(relief, NA + 1, NR + 1, HalfFloatType, 'rockies-relief') },
    tKind: { value: map(kind, NA + 1, NR + 1, UnsignedByteType, 'rockies-kind') },
    tBeds: { value: map(bedTable(), 2048, 1, UnsignedByteType, 'rockies-beds') },
    uBounce: { value: 0.24 },
    uRose: { value: new Vector4(1.5, 0.52, 0.5, 0) },
    uRoseFrom: { value: new Vector2(1.4, 3.2) },
    uRoseDir: { value: new Vector3(-0.35, 0.22, 0.91) },
    uRun3: { value: new Vector4(0, 1, 0, 0) },
    uSisters: { value: new Vector3() },
  };
  const mat = ctx.mat.make({
    name: 'rockies',
    vertexPars: VERTEX,
    vertexWorld: VERTEX_WORLD,
    fragPars: FRAGMENT,
    surface: SURFACE,
    final: FINAL,
    uniforms,
  });
  mat.userData.textures = [uniforms.tRelief.value, uniforms.tKind.value, uniforms.tBeds.value];
  mat.userData.uniforms = uniforms;
  return mat;
}
