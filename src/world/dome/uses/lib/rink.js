// The rink: boards with their advertisements, glass, nets, and the ice. The ice is a pane one looks into: under it stands everything that is on it once more, upside
// down, the still things as geometry in the static model (mirrored()), the players on the same bones (Mirror). It remembers every skate, and forgets it again when
// the machine has gone over it (Wear).
import { DataTexture, DetachedBindMode, DoubleSide, LinearFilter, Matrix4, RedFormat, SkinnedMesh, UnsignedByteType } from 'three';
import { GROUND } from '../../../../core/layout.js';
import { col } from '../../../../core/palette.js';
import { FLOOR, RINK } from '../../shape.js';
import { GOAL } from './shinny.js';

const { sin, cos, PI, max, min, hypot, round, floor, ceil } = Math,
  Y = FLOOR.y;
export const HIGH = 0.084, // the boards
  DEEP = 0.27, //             how far down one can look into the ice
  DOOR = [0.105, 0.305]; //   the door at the end by the gate, through which the machine comes

/** Points along the boards, m outside of them, with the normal that points in: from one side of the door all the way round to the other. n: how fine a corner is. */
export function rim(m = 0, n = 8) {
  const a = RINK.x,
    b = RINK.z,
    c = RINK.corner,
    out = [],
    put = (x, z, nx, nz) => out.push({ x: x - nx * m, z: z - nz * m, nx, nz }),
    corner = (sx, sz, from) => {
      for (let i = 0; i <= n; i++) {
        const q = from + (i / n) * (PI / 2);
        put(sx * (a - c) + cos(q) * c, sz * (b - c) + sin(q) * c, -cos(q), -sin(q));
      }
    };
  put(DOOR[0], b, 0, -1);
  put(0, b, 0, -1);
  corner(-1, 1, PI / 2);
  put(-a, 0, 1, 0);
  corner(-1, -1, PI);
  put(0, -b, 0, 1);
  corner(1, -1, PI * 1.5);
  put(a, 0, -1, 0);
  corner(1, 1, 0);
  put(DOOR[1], b, 0, -1);
  let s = 0;
  out.forEach((p, i) => {
    if (i) s += hypot(p.x - out[i - 1].x, p.z - out[i - 1].z);
    p.s = s;
  });
  return out;
}
/** A band that stands on a line of points, from y0 to y1 over the floor. face: 1 it looks at the ice, -1 it looks out. */
export function band(k, points, y0, y1, face, o) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (const p of points)
    for (const y of [y0, y1]) {
      raw.p.push(p.x, Y + y, p.z);
      raw.n.push(p.nx * face, 0, p.nz * face);
      raw.g.push(p.s, y);
    }
  for (let j = 0; j + 1 < points.length; j++) {
    const a = j * 2;
    if (face > 0) raw.i.push(a, a + 2, a + 3, a, a + 3, a + 1);
    else raw.i.push(a, a + 3, a + 2, a, a + 1, a + 3);
  }
  k.emit(raw, { snow: 0, ...o });
}
/** And one that lies flat between two such lines. */
export function flat(k, inner, outer, y, o) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j < inner.length; j++)
    for (const p of [inner[j], outer[j]]) {
      raw.p.push(p.x, Y + y, p.z);
      raw.n.push(0, 1, 0);
      raw.g.push(p.x, p.z);
    }
  for (let j = 0; j + 1 < inner.length; j++) {
    const a = j * 2;
    raw.i.push(a, a + 3, a + 1, a, a + 2, a + 3);
  }
  k.emit(raw, { snow: 0, ...o });
}

// ---- boards, glass, nets --------------------------------------------------------------------------
const POSTS = 0.1,
  BAR = 0.118;
const BASE = [[-POSTS, 0], [-0.118, 0.055], [-0.07, 0.096], [0, 0.104], [0.07, 0.096], [0.118, 0.055], [POSTS, 0]], // prettier-ignore
  SHELF = [[-POSTS, 0], [-0.096, 0.026], [-0.055, 0.044], [0, 0.047], [0.055, 0.044], [0.096, 0.026], [POSTS, 0]]; // prettier-ignore
const curve = (list, t) => {
  const x = min(list.length - 1.0001, t * (list.length - 1)),
    i = floor(x),
    f = x - i,
    s = f * f * (3 - 2 * f) * 0.35 + f * 0.65;
  return [list[i][0] + (list[i + 1][0] - list[i][0]) * s, list[i][1] + (list[i + 1][1] - list[i][1]) * s];
};
/** Each net in a frame of its own: the mouth at z 0, looking toward -z. */
const nets = (k, fn) => {
  for (const s of [1, -1]) k.at([0, Y, s * GOAL], [0, s > 0 ? 0 : PI, 0], fn);
};
function frame(k, color = 'signal') {
  const pipe = { kind: 'lacquer', color, snow: 0, seg: 9, caps: false };
  k.tube([[-POSTS, 0, 0], [-POSTS, BAR - 0.006, 0], [-POSTS + 0.006, BAR, 0], [POSTS - 0.006, BAR, 0], [POSTS, BAR - 0.006, 0], [POSTS, 0, 0]], 0.0062, { straight: true, ...pipe }); // prettier-ignore
  if (!k.d) return;
  k.tube(Array.from({ length: 13 }, (_, i) => curve(BASE, i / 12)).map(([x, z]) => [x, 0.005, z]), 0.0048, { steps: 24, ...pipe, color: 'felt' }); // prettier-ignore
  k.tube(Array.from({ length: 13 }, (_, i) => curve(SHELF, i / 12)).map(([x, z]) => [x, BAR - 0.002, z]), 0.0036, { steps: 24, ...pipe, color: 'felt' }); // prettier-ignore
}
/** Boards as they stand, or as the ice shows them. */
function boards(k, n) {
  const inner = rim(0, n),
    y = (m) => rim(m, n);
  band(k, inner, 0, 0.0135, 1, { kind: 'skin', color: 'amber', rough: 0.4 });
  band(k, inner, 0.0135, HIGH - 0.006, 1, { kind: 'skin', color: 'felt', rough: 0.35 });
  band(k, y(-0.002), HIGH - 0.011, HIGH, 1, { kind: 'skin', color: 'signal', rough: 0.4 });
  nets(k, () => frame(k));
}
export function rink(k, { ads = [] } = {}) {
  const n = [3, 6, 11][k.d],
    y = (m) => rim(m, n);
  boards(k, n);
  // the red cap on top of the boards, and their outer side
  flat(k, y(-0.002), y(0.028), HIGH, { kind: 'skin', color: 'signal', rough: 0.4 });
  band(k, y(0.028), HIGH - 0.02, HIGH, -1, { kind: 'skin', color: 'signal', rough: 0.4 });
  band(k, y(0.026), 0.012, HIGH - 0.02, -1, { kind: 'skin', color: 'felt', rough: 0.4 });
  band(k, y(0.0265), 0, 0.012, -1, { kind: 'skin', color: 'amber', rough: 0.4 });
  if (k.d) {
    const all = y(0.013),
      panes = [];
    // posts between the panes, where there is glass
    let s = 0.1;
    for (let j = 0; j + 1 < all.length; j++) {
      const a = all[j],
        b = all[j + 1];
      while (s < b.s) {
        const t = (s - a.s) / (b.s - a.s),
          x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t,
          h = pane(x, z);
        if (h) panes.push([x, z, a.nx + (b.nx - a.nx) * t, a.nz + (b.nz - a.nz) * t, h]);
        s += 0.198;
      }
    }
    for (const [x, z, nx, nz, h] of panes)
      k.box(0.0055, h - HIGH, 0.0065, { at: [x, Y + (h + HIGH) / 2, z], rot: [0, Math.atan2(nx, nz), 0], kind: 'metal', color: 'silver', snow: 0, bevel: 0 });
  }
  for (const { x, z, turn, w, ink, color } of ads)
    k.quad(w, 0.055, { at: [x, Y + 0.0455, z], rot: [0, turn, 0], kind: 'skin', color: color ?? 'felt', rough: 0.35, ink, snow: 0 });
  // what one sees in the ice
  k.at([0, 2 * Y, 0], null, () => boards(k, max(3, n - 3)), [1, -1, 1]);
  const under = rim(0.004, n);
  band(k, under, -DEEP, -HIGH, 1, { kind: 'plaster', color: 'slate', shade: (a, b) => 0.75 + 0.9 * (b - Y + DEEP) });
  const mid = under.map((p) => ({ ...p, x: 0, z: 0 }));
  flat(k, mid, under, -DEEP, { kind: 'plaster', color: 'roof' });
}
/** How high the glass is there: high behind the nets, lower along the sides, none before the benches. */
export function pane(x, z) {
  if (z > RINK.z - 0.05 && x > DOOR[0] - 0.01 && x < DOOR[1] + 0.01) return 0;
  if (Math.abs(z) > 1.0) return 0.196;
  if (x < 0 && Math.abs(z) < 0.72) return 0;
  return 0.15;
}

// ---- the ice ---------------------------------------------------------------------------------------
const W = 96,
  H = 208,
  SX = 1.4, // the part of the floor the marks are kept for
  SZ = 3.0;
export class Wear {
  constructor(random) {
    this.data = new Uint8Array(W * H);
    for (let i = 0; i < this.data.length; i++) this.data[i] = 34 + 40 * random();
    this.texture = new DataTexture(this.data, W, H, RedFormat, UnsignedByteType);
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    this.texture.unpackAlignment = 1;
    this.texture.needsUpdate = true;
  }
  mark(x, z, by = 9) {
    const i = round((x / SX + 0.5) * W - 0.5),
      j = round((z / SZ + 0.5) * H - 0.5);
    if (i < 1 || j < 1 || i > W - 2 || j > H - 2) return;
    const o = j * W + i,
      { data } = this;
    data[o] = min(235, data[o] + by);
    data[o + 1] = min(235, data[o + 1] + by * 0.4);
    data[o + W] = min(235, data[o + W] + by * 0.4);
  }
  /** Fresh ice behind the machine: a stroke across the way h it goes. */
  wipe(x, z, h, wide = 0.095) {
    const { data } = this,
      r = wide,
      i0 = max(0, floor(((x - r) / SX + 0.5) * W)),
      i1 = min(W - 1, ceil(((x + r) / SX + 0.5) * W)),
      j0 = max(0, floor(((z - r) / SZ + 0.5) * H)),
      j1 = min(H - 1, ceil(((z + r) / SZ + 0.5) * H)),
      c = cos(h),
      s = sin(h);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = ((i + 0.5) / W - 0.5) * SX - x,
          dz = ((j + 0.5) / H - 0.5) * SZ - z,
          across = Math.abs(dx * c - dz * s),
          along = Math.abs(dx * s + dz * c);
        if (across < wide && along < 0.028) data[j * W + i] *= 0.25;
      }
  }
  done() {
    this.texture.needsUpdate = true;
  }
}

const tone = (name, by = 1) => {
  const c = col(name);
  return `vec3(${(c.r * by).toFixed(4)}, ${(c.g * by).toFixed(4)}, ${(c.b * by).toFixed(4)})`;
};
const f = (x) => x.toFixed(4);
export function iceMaterial(ctx, wear) {
  return ctx.mat.make({
    name: 'rink',
    params: { transparent: true, side: DoubleSide },
    depth: false,
    uniforms: { uWear: { value: wear.texture } },
    vertexPars: 'in vec2 aUv; in vec4 aMove; out vec2 vG2; out float vWhat;',
    vertexWorld: 'vG2 = aUv; vWhat = aMove.w;',
    fragPars: /* glsl */ `
      uniform sampler2D uWear; in vec2 vG2; in float vWhat;
      float ln(float d, float w){ float e = max(gPx*.8, .0006); return (1. - smoothstep(w - e*.5, w + e, abs(d)))*min(1., w*2.4/e); }
      vec3 paint(vec2 k, vec3 c){
        vec2 a = abs(k); vec3 red = ${tone('signal', 1.05)}, blue = ${tone('riverBlue', 0.95)};
        c = mix(c, blue, ln(a.y - .42, .0125)*.95);
        c = mix(c, red, ln(a.y - ${f(GOAL)}, .0036)*step(a.y, ${f(RINK.z)}));
        c = mix(c, red, ln(k.y, .0095)*(1. - .75*ln(k.y, .0045)*step(.5, fract(k.x*14.))));
        vec2 e = vec2(a.x - .34, a.y - .93); // the four circles at the ends
        c = mix(c, red, max(ln(length(e) - .17, .0036), 1. - smoothstep(.017, .017 + gPx, length(e))));
        vec2 h = abs(e); c = mix(c, red, max(ln(h.x - .034, .0026)*step(.026, h.y)*step(h.y, .062), ln(h.y - .026, .0026)*step(.034, h.x)*step(h.x, .072))*.9);
        c = mix(c, red, 1. - smoothstep(.013, .013 + gPx, length(vec2(a.x - .34, a.y - .31))));
        vec2 g = vec2(k.x, ${f(GOAL)} - a.y); float r = length(g); // the crease
        if (g.y > 0.) { c = mix(c, ${tone('sky', 1.0)}, (1. - smoothstep(.148, .148 + gPx, r))*.75); c = mix(c, red, ln(r - .15, .0032)); }
        c = mix(c, red, ln(length(vec2(a.x - ${f(RINK.x)}, k.y)) - .13, .003)*step(0., k.x));
        // our own mark: the line of the roof over a horseshoe, for luck
        float m = length(k);
        if (m < .27) {
          vec3 w = vec3(.72, .81, .88); c = mix(c, w, 1. - smoothstep(.232, .232 + gPx, m)); c = mix(c, blue, ln(m - .235, .0052));
          vec2 q = vec2(k.x, -k.y)/.2; vec2 s = q - vec2(0., -.10); s.x *= mix(1., 1.13, smoothstep(-.3, .6, s.y)); float R = length(s), px = gPx/.2, an = atan(abs(s.x), s.y);
          float shoe = smoothstep(px, -px, abs(R - .56) - .145)*smoothstep(-px, px, (an - .60)*R), hole = 0.;
          for (int i = 0; i < 4; i++) { float t = 1.02 + float(i)*.42; hole = max(hole, smoothstep(px, -px, length(vec2(abs(s.x), s.y) - .56*vec2(sin(t), cos(t))) - .036)); }
          c = mix(c, red, shoe); c = mix(c, w, hole);
          float roof = q.y - (.50 + .40*q.x*q.x); c = mix(c, ${tone('ink', 1.6)}, smoothstep(px, -px, abs(roof) - .075)*smoothstep(px, -px, abs(q.x) - .80));
          c = mix(c, ${tone('amber')}, smoothstep(px, -px, abs(roof + .125) - .022)*smoothstep(px, -px, abs(q.x) - .77));
        }
        return c;
      }
      /** Cuts of skates: long thin arcs, broken off here and there. */
      float cuts(vec2 k){
        float s = 0., w = max(.0007, gPx*.55), thin = min(1., .0011/w);
        for (int i = 0; i < 6; i++) {
          float n = float(i); vec2 c = vec2(sin(n*2.4 + .7), cos(n*1.7 + .3))*(.55 + .22*n); float r = length(k - c), row = r*(13. + 2.*n), id = floor(row);
          float d = abs(fract(row) - .3 - .4*hash13(vec3(id, n, 3.)))/(13. + 2.*n), on = smoothstep(.56, .66, vnoise(vec3(atan(k.x - c.x, k.y - c.y)*(3. + 2.*r), id*7.1, n*3.)));
          s = max(s, (1. - smoothstep(w*.5, w*1.5, d))*on);
        }
        return s*thin;
      }`,
    surface: /* glsl */ `
      s.snowable = 0.;
      if (vWhat > .75) {
        // netting: threads close by, a pale veil from afar
        vec2 c = vG2/.0105, d = abs(fract(c) - .5); float px = gPx/.0105, line = max(d.x, d.y), a = smoothstep(.5 - .085 - px*.6, .5 - .085 + px*.6, line);
        s.albedo = vec3(.86); s.rough = .9; diffuseColor.a = mix(a, .34, smoothstep(.35, .9, px));
      } else if (vWhat > .25) {
        float e = 1. - abs(dot(n, v)), rim2 = smoothstep(.006, .001, vG2.y);
        s.albedo = vec3(.70, .84, .90); s.rough = .06; diffuseColor.a = .045 + .30*e*e*e + .55*rim2;
        s.emissive = vec3(.75, .9, 1.)*(rim2*.22 + .02*e)*uHouse.a;
      } else {
        vec2 k = q.xz, a = abs(k) - vec2(${f(RINK.x - RINK.corner)}, ${f(RINK.z - RINK.corner)}); float edge = ${f(RINK.corner)} - length(max(a, 0.)) - min(max(a.x, a.y), 0.);
        float used = texture(uWear, k/vec2(${f(SX)}, ${f(SZ)}) + .5).r, near = 1. - smoothstep(.0035, .012, gPx);
        // the paint lies a finger deep
        vec3 c = paint(k - v.xz/max(v.y, .25)*.006, vec3(.62, .735, .83)*(.95 + .10*vnoise(k*5.)));
        float cut = cuts(k)*near*smoothstep(.10, .42, used), dust = used*(.45 + .85*vnoise(vec3(k*34., 1.))*near + .25*(1. - near));
        float heap = smoothstep(.034, .004, edge + .016*vnoise(k*31.) - .006);
        c = mix(c, vec3(.90, .94, .975), clamp(dust*.85 + cut*.75, 0., .92)); c = mix(c, vec3(.93, .96, .99), heap*.9);
        s.albedo = c; s.rough = mix(.075, .40, clamp(dust*.85, 0., 1.)) + cut*.3 + heap*.5;
        s.dq = vec3(cut*.4, 0., cut*.3)*near; s.sss = .1;
        float grazing = pow(1. - clamp(dot(n, v), 0., 1.), 2.6);
        diffuseColor.a = 1. - (.20 + .62*grazing)*(1. - .7*clamp(dust, 0., 1.))*(1. - cut*.8)*(1. - heap);
      }`,
  });
}
/** What is clear: the ice, the panes, the netting. One mesh with iceMaterial(). */
export function clear(k) {
  const n = 9,
    line = rim(0, n),
    raw = { p: [0, Y, 0], n: [0, 1, 0], g: [0, 0], i: [] };
  for (const p of line) {
    raw.p.push(p.x, Y, p.z);
    raw.n.push(0, 1, 0);
    raw.g.push(p.x, p.z);
  }
  // out of the door the ice runs on as far as the boards are thick
  for (let i = 1; i <= line.length; i++) raw.i.push(0, i === line.length ? 1 : i + 1, i);
  k.emit(raw, { snow: 0, aux: 0 });
  nets(k, () => {
    const m = 16;
    k.emit(cloth((u, v) => {
      const [x0, z0] = curve(BASE, u),
        [x1, z1] = curve(SHELF, u),
        w = v * v * 0.35 + v * 0.65;
      return [x0 + (x1 - x0) * w, 0.004 + (BAR - 0.006) * v, z0 + (z1 - z0) * w];
    }, m, 4, 0.38, BAR), { snow: 0, aux: 1 }); // prettier-ignore
    k.emit(cloth((u, v) => {
      const [x, z] = curve(SHELF, u);
      return [x, BAR - 0.001, z * v];
    }, m, 1, 0.2, 0.05), { snow: 0, aux: 1 }); // prettier-ignore
  });
  const glass = rim(0.013, n);
  for (let j = 0; j + 1 < glass.length; j++) {
    // the panes: a new one wherever the height changes
    const a = glass[j],
      b = glass[j + 1],
      parts = max(1, round((b.s - a.s) / 0.1));
    for (let i = 0; i < parts; i++) {
      const at = (t) => ({ ...a, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: a.nx + (b.nx - a.nx) * t, nz: a.nz + (b.nz - a.nz) * t }),
        p = at(i / parts),
        q = at((i + 1) / parts),
        h = pane((p.x + q.x) / 2, (p.z + q.z) / 2);
      if (!h) continue;
      const g = { p: [], n: [], g: [], i: [0, 3, 2, 0, 1, 3] };
      for (const e of [p, q])
        for (const y of [HIGH, h]) {
          g.p.push(e.x, Y + y, e.z);
          g.n.push(e.nx, 0, e.nz);
          g.g.push(0, h - y);
        }
      k.emit(g, { snow: 0, aux: 0.5 });
    }
  }
}
function cloth(at, nu, nv, w, h) {
  const raw = { p: [], n: [], g: [], i: [] };
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        v = j / nv,
        p = at(u, v),
        a = at(min(1, u + 0.02), v),
        b = at(max(0, u - 0.02), v),
        dx = a[0] - b[0],
        dz = a[2] - b[2],
        l = hypot(dx, dz) || 1;
      raw.p.push(...p);
      raw.n.push(-dz / l, 0.2, dx / l);
      raw.g.push(u * w, v * h);
    }
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i,
        b = a + nu + 1;
      raw.i.push(a, a + 1, b + 1, a, b + 1, b);
    }
  return raw;
}

/** The players once more, under the ice, on the same bones and in their plainest shape. */
export class Mirror {
  constructor(h, cast) {
    this.cast = cast;
    const y = 2 * (GROUND + FLOOR.y);
    cast.ready.then(() => {
      if (cast.gone) return;
      const { mesh, image } = cast.bodies,
        m = (this.mesh = new SkinnedMesh(image.geometry, mesh.material));
      m.name = `${mesh.name}:ice`;
      m.bindMode = DetachedBindMode; // or its own place in the world would be taken out of the sum again
      m.bind(mesh.skeleton, mesh.bindMatrix);
      m.matrixAutoUpdate = false;
      m.boundingSphere = cast.sphere;
      // every point as far under the ice as it is over it
      m.matrix.copy(h.matrix).invert().multiply(new Matrix4().set(1, 0, 0, 0, 0, -1, 0, y, 0, 0, 1, 0, 0, 0, 0, 1));
      m.visible = false;
      h.group.add(m);
    });
  }
  update() {
    if (this.mesh) this.mesh.visible = this.cast.on;
  }
}
