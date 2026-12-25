import { Color, Vector4 } from 'three';
import { HORIZON_Y } from '../../core/astro.js';

// The clouds. They are not things in the globe but part of its painted sky: flat sheets high over the city, seen by somebody who stands at the river
// in the middle of it. So rows of cloud draw together toward the horizon and open out overhead, as they do over the prairie.
//
//   tails   mares' tails: ice, combed by the wind that comes over the mountains
//   rows    long rows broken up by the wind, white by day, dark against the glow in the evening
//   lens    one smooth stack of plates that stands in the lee of the peaks and does not move
//   sheet   the grey of a snowy day
//   roof    a chinook: cloud from overhead to a straight edge along the mountains. A straight edge seen from below is an arch.
//
// The same functions tell the stars and the moon how much cloud lies before them. clouds.system.js sets the numbers.
export const cloudUniforms = () => ({
  uCloud: { value: new Vector4(0.5, 0.3, 0, 0) }, //    0..1 each: tails, rows, sheet, lens
  uCloudRun: { value: new Vector4(0, 0, 0, 0) }, //     how far tails, rows and roof have drifted, in heights of their sheet; the seed of the day
  uLens: { value: new Vector4(0.45, 0.6, 0.42, 1) }, // where it stands: angle from the middle, height, half its width; which way it leans
  uRoof: { value: new Vector4(-2.6, 0, 0, 0) }, //      where the edge of the roof lies, how much of it there is, the light of the city on it, moonlight
  uCloudLit: { value: new Color() },
  uCloudDim: { value: new Color() },
  uRoofLow: { value: new Color() }, //                  the roof itself
  uRoofLit: { value: new Color() }, //                  the light that comes in under its edge
});

export const GLSL_CLOUDS = /* glsl */ `
uniform vec4 uCloud, uCloudRun, uLens, uRoof;
/** Where the line of sight through a point of the dome meets a sheet, in heights of that sheet: 0 overhead, far away toward the horizon. rise: sine of its height above the land. */
vec2 overhead(vec3 P, out float rise){ vec3 d = P - vec3(0., ${HORIZON_Y.toFixed(2)}, 0.); rise = d.y/length(d); return d.xz/max(d.y, .5); }
float tails(vec2 q){
  vec2 a = vec2((q.x - q.y)*.7071 + uCloudRun.x, (q.x + q.y)*.7071); // along the west wind, and across it
  float bend = vnoise(a*vec2(.62, .55) + uCloudRun.w); a.y += (bend - .5)*1.25;
  float mass = vnoise(a*vec2(.40, .95) + uCloudRun.w*1.7 + 5.);
  float hair = vnoise(vec2(a.x*.85, a.y*7.3))*.52 + vnoise(vec2(a.x*1.7 + 7., a.y*19.))*.30 + vnoise(vec2(a.x*3.1, a.y*43.))*.18;
  float t = mix(.74, .40, uCloud.x);
  return smoothstep(t, t + .30, mass)*smoothstep(.24, .82, hair);
}
/** x: how thick, y: how much of it is edge. */
vec2 rows(vec2 q){
  q.y += uCloudRun.y; q.x += uCloudRun.y*.4;
  float big = vnoise(q*vec2(.33, 1.05) + uCloudRun.w*2.3), mid = vnoise(q*vec2(1.05, 3.3) + 11.), small = vnoise(q*vec2(3.4, 8.1) + 3.);
  float d = big*.62 + mid*.27 + small*.11, t = mix(.74, .46, uCloud.y), k = smoothstep(t, t + .16, d);
  return vec2(k, 1. - smoothstep(t + .05, t + .24, d));
}
/** Three plates, one on the other, the upper ones shorter. x: how thick, y: 0 at the foot of its plate .. 1 at the top. */
vec2 lens(vec3 P){
  float az = atan(P.x, -P.z) - uLens.x, el = atan(P.y - (${HORIZON_Y.toFixed(2)}), length(P.xz)) - uLens.y; vec2 o = vec2(0.);
  az *= uLens.w; if (abs(az) > uLens.z*1.3 || abs(el) > .16) return o;
  for (int i = 0; i < 3; i++) {
    float f = float(i), w = uLens.z*(1. - .27*f), h = .034 - .006*f, x = (az - .055*f)/w, y = el - .036*f + .010*x, e = 1. - x*x;
    if (e <= 0.) continue;
    float top = h*e, foot = -.30*h*e, k = smoothstep(0., .010, min(top - y, y - foot))*smoothstep(0., .22, e);
    float v = clamp((y - foot)/(top - foot), 0., 1.); if (k > .003) o = vec2(max(o.x, k), mix(o.y, v, k));
  }
  return o;
}
/** How far in from the edge of the roof, in heights of the sheet: below 0 there is open sky. */
float roofEdge(vec2 q){
  float x = q.x + 1.7; return q.y + uRoof.x + (vnoise(vec2(x*.46, 2.7 + uCloudRun.z*.05)) - .5)*.34/(1. + .22*abs(q.x)) + (vnoise(vec2(x*1.9, 6.1 + uCloudRun.z*.09)) - .5)*.055;
}
/** How much cloud hides what lies behind it at this point of the dome. */
float cloudCover(vec3 P){
  float rise; vec2 q = overhead(P, rise); float open = smoothstep(.08, .26, rise), c = 0.;
  if (uCloud.x > .01) c = tails(q)*.55*open;
  if (uCloud.y > .01) c = max(c, rows(q).x*.92*open);
  if (uCloud.w > .01) c = max(c, lens(P).x*uCloud.w*.9);
  c = max(c, uCloud.z);
  if (uRoof.y > .01) c = max(c, uRoof.y*smoothstep(-.01, .05, roofEdge(q)));
  return c;
}
`;

/** Paints them over the sky c. w: 1 toward the sun .. 0 away from it, near: 1 at the sun itself, wide: what the sheet of a snowy day is made of. */
export const GLSL_CLOUD_PAINT = /* glsl */ `
uniform vec3 uCloudLit, uCloudDim, uRoofLow, uRoofLit;
vec3 cloudy(vec3 c, vec3 P, float w, float near){
  float rise; vec2 q = overhead(P, rise); float open = smoothstep(.08, .26, rise);
  if (uCloud.x > .01) { float t = tails(q)*open; c = mix(c, uCloudLit*(1. + .55*near), t*mix(.62, .80, near)); }
  if (uCloud.y > .01) {
    vec2 r = rows(q); float light = clamp(r.y*.72 + near*.75 + .22*w*r.y, 0., 1.);
    c = mix(c, mix(uCloudDim, uCloudLit*(1. + .5*near), light), r.x*open*mix(.90, .62, r.y));
  }
  if (uCloud.w > .01) { vec2 l = lens(P); c = mix(c, mix(uCloudDim, uCloudLit*1.04, smoothstep(.10, .95, l.y)*.85 + .25*near), l.x*uCloud.w*.88); }
  if (uCloud.z > .01) { // snow clouds: soft bellies, hardly darker than what lies between them
    float n = vnoise(q*vec2(.8, 1.5) + vec2(0., uCloudRun.y*2.))*.6 + vnoise(q*vec2(2.1, 3.7) + vec2(4., uCloudRun.y*3.))*.4; c *= 1. + (n - .5)*.42*uCloud.z*smoothstep(.02, .30, rise);
  }
  if (uRoof.y > .01) {
    float s = roofEdge(q), e = fwidth(s)*.8 + .012, x = q.x;
    // small lenses torn off before the edge: they mark it, and lie in the light
    float scrap = smoothstep(.50, .72, vnoise(vec2(x*.7 + 9., 3.)))*smoothstep(.052, .016, abs(s + .215 + .05*vnoise(vec2(x*1.3, 5.))));
    c = mix(c, mix(uRoofLow*1.5, uRoofLit, .62 + .38*w), scrap*uRoof.y*.75);
    float in_ = smoothstep(-e, e, s);
    if (in_ > .002) {
      // the wind goes up and down in waves behind the mountains, and the underside shows them: long folds along the edge, and finer ones drawn out by the wind
      float run = uCloudRun.z, warp = vnoise(vec2(x*.55 + 4., s*1.1 - run*.6)), fold = .5 + .5*sin(s*8.2 + warp*5.2 + x*.35 - run*.8);
      float fine = vnoise(vec2(x*1.25 + warp*2., s*13. - run*2.2))*.6 + vnoise(vec2(x*3.1, s*29. - run*4.))*.4, rel = fold*.55 + fine*.45;
      vec3 roof = uRoofLow*(.70 + .52*rel);
      float reach = exp(-max(s, 0.)*1.05), lip = exp(-s*s/.0042);
      roof += uRoofLit*reach*(.10 + .92*rel*rel)*mix(.30, .95, w) + uRoofLit*lip*mix(.42, .9, w);
      c = mix(c, roof, in_*uRoof.y);
    }
  }
  return c;
}
`;
