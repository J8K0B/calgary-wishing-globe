import {
  ClampToEdgeWrapping,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  RedFormat,
  UnsignedByteType,
  Vector2,
  Vector4,
} from 'three';
import { Kit } from '../../../core/kit.js';
import { col } from '../../../core/palette.js';
import { ARCH, PILLAR, RINK, boards } from './shape.js';

// The ice of the plaza for whoever stands at its edge: it keeps every line that is skated on it for a few minutes, and shows once more, upside down, what stands
// round it. The row of arches and its bulbs are worked out in the shader, where the glance goes on after it has met the ice, and so are the skaters, as soft shapes
// in the colours of what they wear.
//
//   ice.line(x, z, x2, z2, depth)     a skate from here to there, in the frame of the plaza
//   ice.stand(i, x, z, look)          somebody to mirror: look { top, legs, head: colours, tall, wide }. Without a look nobody. Wider than .09 is a bear: legs are
//                                     its fur, top is what it wears, head its hat
const W = 640,
  LONG = 1.68, //   the part of the plaza that the lines are kept for
  WIDE = 1.02,
  H = Math.round((W * WIDE) / LONG),
  PX = LONG / W,
  SEEN = 6; //      how many figures it mirrors
const { min, max, floor, ceil, hypot, cos, sin } = Math,
  f = (x) => Number(x).toFixed(5);

export class Ice {
  constructor(ctx, h) {
    this.data = new Uint8Array(W * H);
    this.rows = [H, -1];
    this.wait = 0;
    this.old = 0;
    const t = (this.texture = new DataTexture(this.data, W, H, RedFormat, UnsignedByteType));
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.unpackAlignment = 1;
    t.anisotropy = 4;
    t.name = 'plaza-skates';
    t.needsUpdate = true;
    const list = (make) => Array.from({ length: SEEN }, make);
    this.u = {
      uLines: { value: t },
      uTurn: { value: new Vector2(cos(h.at.h), sin(h.at.h)) },
      uWho: { value: list(() => new Vector4()) }, // x, z, how tall, how wide
      uTop: { value: list(() => new Color()) },
      uLegs: { value: list(() => new Color()) },
      uHead: { value: list(() => new Color()) },
    };
    this.colors = new Map();
    const k = new Kit({ detail: 2, name: 'plaza88:ice' }),
      rim = boards(0.004, 10),
      raw = { p: [0, 0, RINK.mid], n: [0, 1, 0], g: [0, 0], i: [] };
    rim.forEach(([x, z], i) => {
      raw.p.push(x, 0, z);
      raw.n.push(0, 1, 0);
      raw.g.push(x, z);
      raw.i.push(0, ((i + 1) % rim.length) + 1, i + 1);
    });
    k.emit(raw, { snow: 0 });
    this.mesh = new Mesh(k.build(), material(ctx, this.u));
    this.mesh.name = 'plaza88:ice';
    this.mesh.position.y = RINK.y;
    this.mesh.receiveShadow = true;
    h.group.add(this.mesh);
  }
  line(x, z, x2, z2, depth = 1) {
    const ax = (x / LONG + 0.5) * W - 0.5,
      az = ((z - RINK.mid) / WIDE + 0.5) * H - 0.5,
      vx = (x2 - x) / PX,
      vz = (z2 - z) / PX,
      l2 = vx * vx + vz * vz || 1e-6,
      j0 = max(0, floor(min(az, az + vz) - 2)),
      j1 = min(H - 1, ceil(max(az, az + vz) + 2)),
      i0 = max(0, floor(min(ax, ax + vx) - 2)),
      i1 = min(W - 1, ceil(max(ax, ax + vx) + 2)),
      { data } = this,
      broad = depth > 0.9 ? 1.75 : 1.2;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const q = min(1, max(0, ((i - ax) * vx + (j - az) * vz) / l2)),
          v = 255 * depth * max(0, min(1, broad - hypot(i - ax - vx * q, j - az - vz * q)));
        if (v > data[j * W + i]) data[j * W + i] = v;
      }
    this.rows[0] = min(this.rows[0], j0);
    this.rows[1] = max(this.rows[1], j1);
  }
  stand(i, x, z, look) {
    if (i >= SEEN) return;
    const { uWho, uTop, uLegs, uHead } = this.u,
      w = uWho.value[i];
    if (!look) return void (w.z = 0);
    w.set(x, z, look.tall ?? 0.42, look.wide ?? 0.05);
    const c = (name) => {
      if (!this.colors.has(name)) this.colors.set(name, new Color(typeof name === 'number' ? name : col(name)));
      return this.colors.get(name);
    };
    uTop.value[i].copy(c(look.top));
    uLegs.value[i].copy(c(look.legs));
    uHead.value[i].copy(c(look.head));
  }
  /** seen: near enough that somebody could tell a line from no line. */
  update(dt, seen) {
    this.mesh.visible = seen;
    if ((this.old += dt) > 2) {
      this.old = 0;
      const { data } = this; // wind and new snow close them: a light one in a minute and a half, a bold one in four
      for (let o = 0; o < data.length; o++) if (data[o]) data[o]--;
      this.stale = true;
    }
    if (!seen || (this.wait -= dt) > 0) return;
    this.wait = 0.05;
    const [from, to] = this.rows;
    if (to < from && !this.stale) return;
    this.stale = false;
    this.rows[0] = H;
    this.rows[1] = -1;
    this.texture.needsUpdate = true;
  }
  dispose() {
    this.texture.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}

const tone = (name, k = 1) => {
  const c = new Color(col(name));
  return `vec3(${f(c.r * k)}, ${f(c.g * k)}, ${f(c.b * k)})`;
};
function material(ctx, uniforms) {
  const W2 = ARCH.w / 2,
    face = ARCH.back + ARCH.deep / 2;
  return ctx.mat.make({
    name: 'plaza-ice',
    depth: false,
    uniforms,
    fragPars: /* glsl */ `
      uniform sampler2D uLines; uniform vec2 uTurn; uniform vec4 uWho[${SEEN}]; uniform vec3 uTop[${SEEN}], uLegs[${SEEN}], uHead[${SEEN}];
      float shown = 0.; vec3 mirrored = vec3(0.);
      /** The row of arches behind the ice as the ice shows it. o: where one looks, r: the way the glance goes on, both in the frame of the plaza. rgb, and how much is there. */
      vec4 rowOf(vec2 o, vec3 r, vec3 light){
        if (r.z > -.03) return vec4(0.);
        float t = (${f(face)} - o.y)/r.z, x = o.x + r.x*t; t = (${f(face)} + x*x*${f(0.5 / ARCH.bend)} - o.y)/r.z; if (t < 0.) return vec4(0.);
        x = o.x + r.x*t; float y = r.y*t, s = .0035 + .020*t, id = floor(x/${f(ARCH.w)} + .5), c = x - id*${f(ARCH.w)}, far = length(vec2(c, y - ${f(ARCH.spring)}));
        float pillar = smoothstep(${f(PILLAR)} + s, ${f(PILLAR)} - s, ${f(W2)} - abs(c)), up = smoothstep(${f(ARCH.spring)} - s, ${f(ARCH.spring)} + s, y), hole = smoothstep(${f(ARCH.r)} + s, ${f(ARCH.r)} - s, far);
        float a = max(pillar*(1. - up), up*(1. - hole)) * smoothstep(${f(ARCH.top + 0.02)} + s, ${f(ARCH.top + 0.02)} - s, y) * smoothstep(${f((ARCH.n / 2) * ARCH.w + 0.05)} + s, ${f((ARCH.n / 2) * ARCH.w + 0.05)} - s, abs(x));
        vec3 stone = mix(${tone('sandstone')}, ${tone('canvas')}, .42);
        float edge = floor(x/${f(ARCH.w)}), cloth = pillar*(1. - up)*smoothstep(.305 - s, .305 + s, y)*smoothstep(.555 + s, .555 - s, y); // the banners
        float which = mod(edge + 3., 4.); vec3 dye = which < .5 ? ${tone('turquoise')} : which < 1.5 ? ${tone('amber')} : which < 2.5 ? ${tone('riverBlue')} : ${tone('wine')};
        stone = mix(stone, dye, cloth);
        vec3 c3 = stone*light;
        // the bulbs round every arch
        float turn = atan(y - ${f(ARCH.spring)}, c), step1 = (turn - .06)/${f((Math.PI - 0.12) / 8)}, along = (abs(fract(step1 + .5) - .5))*${f(((Math.PI - 0.12) / 8) * (ARCH.r + 0.013))}, off = far - ${f(ARCH.r + 0.013)}, w = .010 + s*.8;
        float on = step(-.02, turn)*step(abs(x), ${f((ARCH.n / 2) * ARCH.w)}), bulb = exp(-(along*along + off*off)/(w*w))*on, lamp = exp(-(c*c + (y - ${f(ARCH.spring + 0.045)})*(y - ${f(ARCH.spring + 0.045)}))/((.024 + s)*(.024 + s)))*step(abs(x), ${f((ARCH.n / 2) * ARCH.w)});
        c3 += vec3(1., .66, .27)*(bulb*2.6*(.010/w) + lamp*3.2)*uLamp; a = max(a, clamp((bulb + lamp)*uLamp*1.3, 0., 1.));
        return vec4(c3, a);
      }
      /** The people on it. */
      vec4 whoOf(vec2 o, vec3 r, vec3 light){
        float rr = dot(r.xz, r.xz), best = 1e9; vec4 c = vec4(0.);
        for (int i = 0; i < ${SEEN}; i++) {
          vec4 w = uWho[i]; if (w.z < .01) continue;
          vec2 d = w.xy - o; float t = dot(d, r.xz)/max(rr, 1e-4); if (t < -.02 || t > best) continue;
          float y = r.y*t/w.z, off = length(d - r.xz*t), s = .004 + .02*t, wide = w.w*(y < .43 ? .72 : y < .77 ? 1.12 - .35*(y - .43) : y < .81 ? .4 : .74);
          bool bear = w.w > .09; // round below, a round head, and a brim. Fur has no hard edge
          if (bear) s = .012 + .06*t, wide = w.w*(y < .58 ? sqrt(max(0., 1. - pow((y - .29)/.36, 2.))) : y < .83 ? .84*sqrt(max(0., 1. - pow((y - .71)/.2, 2.))) : y < .88 ? 1.2 : .56);
          float a = smoothstep(wide + s, wide - s, off)*smoothstep(1.04, .98, y);
          if (bear) a *= mix(smoothstep(.12, .42, off/w.w), 1., smoothstep(.09, .19, y)); // two legs
          if (a < .02) continue;
          vec3 look = bear ? (y > .83 ? uHead[i] : y > .16 && y < .55 ? uTop[i] : uLegs[i]) : y < .43 ? uLegs[i] : y < .79 ? uTop[i] : uHead[i];
          best = t; c = vec4(look*light, a);
        }
        return c;
      }`,
    surface: /* glsl */ `
      s.snowable = 0.;
      vec2 k = q.xz, a = abs(k - vec2(0., ${f(RINK.mid)})) - vec2(${f(RINK.x - RINK.corner)}, ${f(RINK.z - RINK.corner)}); float edge = ${f(RINK.corner)} - length(max(a, 0.)) - min(max(a.x, a.y), 0.);
      float near = 1. - smoothstep(.004, .016, gPx), cut = texture(uLines, vec2(k.x/${f(LONG)}, (k.y - ${f(RINK.mid)})/${f(WIDE)}) + .5).r;
      float cloud = fbm2(vec3(k*5.5, 3.)), dust = smoothstep(.45, .85, vnoise(k*19.)*.55 + cloud*.6)*(.12 + .30*uSnowCover) + .10*vnoise(k*61.)*near;
      float heap = smoothstep(.040, .002, edge + .030*vnoise(k*17.) - .012);
      // frozen in layers, clear and dark in the middle, with a few old cracks deep down
      vec2 deep = k - v.xz*vec2(1.)/max(v.y, .3)*.012; float crack = 1. - smoothstep(0., .012 + gPx, abs(vnoise(deep*3.1 + 7.) - .5)*.35);
      vec3 c = mix(vec3(.235, .40, .53), vec3(.40, .58, .69), cloud) + vec3(.10, .12, .13)*crack*.6*near;
      float white = clamp(dust + cut*.92, 0., .95);
      c = mix(c, vec3(.86, .92, .965), white); c = mix(c, vec3(.92, .95, .985), heap*.92);
      float under = 0.; for (int i = 0; i < ${SEEN}; i++) if (uWho[i].z > .01) { vec2 d = k - uWho[i].xy; under += exp(-dot(d, d)/.0016); }
      s.albedo = c; s.rough = mix(.07, .5, clamp(dust + heap, 0., 1.)) + cut*.25; s.dq = vec3(cut*.35, 0., cut*.25)*near; s.sss = .15; s.ao = 1. - .45*clamp(under, 0., 1.);
      vec3 r = reflect(-v, vec3(0., 1., 0.)); r.xz += (vec2(vnoise(k*23.), vnoise(k*23. + 40.)) - .5)*.022; // no ice is quite even
      r.xz = vec2(r.x*uTurn.x - r.z*uTurn.y, r.x*uTurn.y + r.z*uTurn.x);
      vec3 light = uSkyColor*.62 + uGroundColor*.18 + uSunColor*.20 + vec3(1., .62, .30)*uLamp*.42;
      vec4 far = rowOf(k, r, light), folk = whoOf(k, r, light); far.rgb = mix(far.rgb, folk.rgb, folk.a); far.a = max(far.a, folk.a);
      float glance = pow(1. - clamp(v.y, 0., 1.), 2.1); mirrored = far.rgb; shown = far.a*(.16 + .66*glance)*(1. - white*.85)*(1. - heap);`,
    final: 'outgoingLight = mix(outgoingLight, mirrored, shown);',
  });
}
