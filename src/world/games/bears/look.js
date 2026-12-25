// What the shared skin of the animals does not know. Cloth, told apart by its phase: felt (above .9), suede (.83 to .9), fleece (.76 to .83), and below that a cotton woven
// finer than the shared one. And their eyes: dark, wet and round, with a lamp in them.
export const BEAR_SURFACE = /* glsl */ `
if (kind == 13) {
  float a = lodf(.0016), b = lodf(.006), c = vnoise(q*26.), f = vnoise(ODD*q*900.), m = vnoise(ODD*q*210.);
  s.dg = vec2(0.); s.albedo = vCol.rgb;
  if (vMv.y > .9) { // felt: matted hair, without a thread in it
    s.albedo *= (.93 + .12*c)*(1. + (f - .5)*.16*a + (m - .5)*.10*b); s.rough = .96; s.sss = .25;
    s.dq += (vnoised(ODD*q*420.).yzw*ODD)*420.*.00006*b;
  } else if (vMv.y > .83) { // suede: a short nap that somebody has stroked this way and that
    float stroke = vnoise(vec3(q.x*30., q.y*11., q.z*30.));
    s.albedo *= (.78 + .42*stroke)*(1. + (f - .5)*.22*a); s.rough = .92; s.sss = .05;
  } else if (vMv.y > .76) { // fleece: small curls
    vec3 w = worley(q*250.); float curl = smoothstep(.0, .62, w.x);
    s.albedo *= mix(1., 1.12 - .42*curl, b)*(.95 + .1*c); s.height = -.0011*curl*b; s.rough = .95; s.sss = .3;
  } else {
    vec2 t = g*3450.; float w = sin(t.x)*sin(t.y);
    a = lodf(.0008); s.albedo *= (.88 + .24*c)*(1. + .16*w*a); s.dg = .00006*a*vec2(cos(t.x)*sin(t.y), sin(t.x)*cos(t.y))*3450.*.5; s.rough = .92; s.sss = .25;
  }
  if ((vKind & 64) != 0) { vec4 ink = texture(uInk, vI); s.albedo = s.albedo*(1. - ink.a) + ink.rgb; }
}
if (kind == 25) {
  vec2 e = vG; float r = length(e), w = gPx*70., an = atan(e.y, e.x), rays = vnoise(vec2(an*7., r*2.5))*.6 + vnoise(vec2(an*21., r*4.))*.4;
  float low = smoothstep(.35, -.75, e.y); // light falls in from above and wakes the lower half
  vec3 iris = vCol.rgb*(.30 + .5*rays + 1.5*low*smoothstep(.34, .72, r))*(1. - .86*smoothstep(.70, .87, r));
  vec3 c = mix(iris, vec3(.74,.68,.60)*(1. - .5*smoothstep(.90, 1.08, r)), smoothstep(.855, .90 + w, r));
  s.albedo = mix(vec3(.0025,.002,.0025), c, smoothstep(.44 - w, .50 + w, r)); s.rough = .05; s.snowable = 0.; s.sss = 0.; s.ao = mix(.42, 1., smoothstep(.95, .1, e.y));
  vec3 R = reflect(-v, n); s.emissive = mix(uGroundColor*.25, uSkyColor, smoothstep(.42, .62, clamp(R.y*.5 + .5, 0., 1.)))*(.02 + .42*pow(1. - clamp(dot(n, v), 0., 1.), 3.))*mix(1., .5, uNight);
  vec3 up = normalize(vec3(.34,.93,.10) + v*.9), lo = normalize(vec3(-.5,-.62,.0) + v*1.25);
  s.emissive += (smoothstep(.952 - w*.1, .980, dot(R, up))*1.15 + smoothstep(.986 - w*.1, .996, dot(R, lo))*.34)*vec3(.97,.97,1.)*mix(1., .55, uNight);
  s.emissive += vCol.rgb*low*smoothstep(.50, .66, r)*smoothstep(.86, .70, r)*(.10 + .35*uLamp*uNight); // the lamps of the walk
}
`;
