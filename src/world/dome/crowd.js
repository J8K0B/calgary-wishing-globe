// The people in the seats, about nine hundred. A simple figure for all of them in one call, and a finer one for those within a few steps of the camera in a
// second. They sit, look about, clap, jump up and do the wave; all of that happens on the graphics card, from a few numbers.
//
//   fill(0..1, seconds)      people come and go         cheer(0..1)        the louder, the more of them get up; it dies down by itself
//   wave({ from, dye })      once round the bowl: from the angle where it begins. dye: whoever it passes wears red afterwards
//   wear('red' | null)       everybody in one colour    cards(0..1)        everybody holds a card over their head: a red ring with a white gap, a C from above
import { BufferAttribute, Color, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, Sphere, Vector3, Vector4 } from 'three'; // prettier-ignore
import { DOME, GROUND } from '../../core/layout.js';
import { col } from '../../core/palette.js';
import { clamp, rng, smoothstep } from '../../core/random.js';
import { HAIRS, SKINS } from '../people/looks.js';
import { seatAt, seats, toWorld } from './shape.js';

const { sin, cos, PI, max, min } = Math,
  TAU = PI * 2,
  NEAR = 170, //  so many at most are drawn with care
  TURN = PI + DOME.h, // from the angle of a seat to the way whoever sits there looks
  SOFT = 0.05; // while the hall fills or empties, one in twenty is on the way
/** Half as wide as the gap in the C, as an angle, and where it is: on the right for whoever looks from the river. */
const GAP = [0.44, PI / 2];

// ---- one figure, sitting and standing -----------------------------------------------------------------------------------------------------------
// Slots say what a point belongs to, and with it which colour it gets.
const COAT = 0,
  SKIN = 1,
  LEGS = 2,
  CAP = 3,
  BRIM = 4,
  FEET = 5,
  CARD = 6,
  EYES = 7,
  LIPS = 8;
const SIT = 0.062, // the hips of somebody who sits, and who stands
  STAND = 0.104;

class Form {
  constructor() {
    this.sit = [];
    this.up = [];
    this.nor = [];
    this.part = [];
    this.index = [];
  }
  point(p, q, n, slot, side = 0) {
    this.sit.push(...p);
    this.up.push(...q);
    this.nor.push(...n);
    this.part.push(slot, side);
    return this.sit.length / 3 - 1;
  }
  /** A skin over rings, each a function of the turn that gives [sitting, standing, normal]. They go upward; `down`: from the hips to the feet, or outward. */
  skin(rings, seg, slot, side = 0, down = false) {
    let last = null;
    for (const [i, ring] of rings.entries()) {
      const s = Array.isArray(slot) ? slot[i] : slot,
        now = Array.from({ length: seg + 1 }, (_, j) => this.point(...ring((j / seg) * TAU), s, side));
      const [p, q] = down ? [now, last] : [last, now];
      if (last) for (let j = 0; j < seg; j++) this.index.push(p[j], p[j + 1], q[j], q[j], p[j + 1], q[j + 1]);
      last = now;
    }
  }
  quad(points, slot) {
    const [a, b, c, d] = points.map((p) => this.point(...p, slot));
    this.index.push(a, b, c, c, b, d);
  }
}
/** Something upright on the hips: at height y over them, at depth z. */
const ring =
  (y, z, rx, rz, slope = 0) =>
  (a) => {
    const p = [sin(a) * rx, SIT + y, -0.004 + z + cos(a) * rz],
      l = Math.hypot(sin(a), cos(a), slope);
    return [p, [p[0], STAND + y, 0.02 + z + cos(a) * rz], [sin(a) / l, slope / l, cos(a) / l]];
  };
/** A piece of an arm: how far along, how thick. The card puts it where it belongs. */
const cuff = (l, r) => (a) => [
  [sin(a) * r, l, cos(a) * r],
  [sin(a) * r, l, cos(a) * r],
  [sin(a), 0, cos(a)],
];
/** A piece of a leg, x aside: [y, z, how steep] sitting and standing, 0 lying, 1 upright. */
const limb =
  (x, r, [y, z, s], [y2, z2, s2]) =>
  (a) => {
    const at = (y0, z0, k) => [x + sin(a) * r, y0 + cos(a) * r * cos((k * PI) / 2), z0 + cos(a) * r * sin((k * PI) / 2)];
    return [at(y, z, s), at(y2, z2, s2), [sin(a), cos(a) * cos((s * PI) / 2), cos(a) * sin((s * PI) / 2)]];
  };
const HIP = [[SIT, -0.012, 0], [STAND - 0.004, 0.018, 1]], // prettier-ignore
  KNEE = [[SIT + 0.002, 0.05, 0.5], [0.054, 0.024, 1]], // prettier-ignore
  FOOT = [[0.012, 0.054, 1], [0.012, 0.02, 1]], // prettier-ignore
  TOE = [[0.006, 0.076, 0], [0.006, 0.042, 0]]; // prettier-ignore

function figure(fine) {
  const f = new Form(),
    n = fine ? 9 : 4,
    head = 0.104;
  // the coat
  f.skin(
    fine
      ? [ring(-0.012, 0, 0.0285, 0.0205), ring(0.012, 0.001, 0.0265, 0.0195), ring(0.04, 0.001, 0.0285, 0.02), ring(0.058, 0, 0.026, 0.0175, 0.5), ring(0.071, 0, 0.014, 0.012, 1.4), ring(0.082, 0, 0.0115, 0.011, 0.2)] // prettier-ignore
      : [ring(-0.012, 0, 0.0285, 0.0205), ring(0.052, 0, 0.0275, 0.019, 0.3), ring(0.076, 0, 0.011, 0.01, 1.2)],
    n,
    COAT,
  );
  // the head
  const R = 0.0215,
    globe = (k, m, from, to, grow = 1, slot = SKIN) =>
      f.skin(
        Array.from({ length: m + 1 }, (_, i) => {
          const b = from + ((to - from) * i) / m;
          return ring(head - cos(b) * R * 1.08 * grow, 0.002, sin(b) * R * 0.95 * grow, sin(b) * R * grow, -cos(b) * 1.2 / max(0.2, sin(b))); // prettier-ignore
        }),
        k,
        slot,
      );
  if (fine) globe(9, 6, 0.25, PI * 0.8);
  else globe(4, 1, PI * 0.22, PI * 0.62);
  // hair, or whatever is worn over it
  if (fine) {
    // lower at the back of the head than over the eyes
    const cap = (i) => (a) => {
      const front = 0.5 + 0.5 * cos(a),
        b0 = PI * (0.4 + 0.25 * smoothstep(0.35, 0.8, front)),
        b = b0 + ((PI * 0.995 - b0) * i) / 4;
      return ring(head - cos(b) * R * 1.21, 0.001, sin(b) * R * 1.07, sin(b) * R * 1.12, (-cos(b) * 1.2) / max(0.2, sin(b)))(a);
    };
    f.skin([0, 1, 2, 3, 4].map(cap), 12, CAP);
  } else globe(4, 2, PI * 0.5, PI * 0.995, 1.14, CAP);
  if (fine) {
    const y = head + 0.0098,
      rim = (r, up, slope) => (a) => {
        const q = ring(y, 0.002, r, r * 1.08, slope)(a),
          curl = up * sin(a) ** 2;
        q[0][1] += curl;
        q[1][1] += curl;
        return q;
      };
    f.skin([rim(0.021, 0, 4), rim(0.034, 0.002, 4), rim(0.0415, 0.013, 2)], 12, BRIM, 0, true);
    for (const s of [-1, 1]) {
      const at = (x, yy) =>
        ring(head + yy, 0.0222, 0, 0)(0).map((p, i) => (i < 2 ? [s * 0.0078 + x, p[1], p[2] - Math.abs(x) * 0.3] : [0, 0, 1]));
      f.quad([at(-0.0019, 0.0002), at(0.0019, 0.0002), at(-0.0019, 0.0058), at(0.0019, 0.0058)], EYES);
    }
    // a mouth in three pieces, its corners up
    const lip = (x, yy) =>
      ring(head - 0.0098 + 9 * x * x + yy, 0.0201 - 14 * x * x, 0, 0)(0).map((p, i) => (i < 2 ? [x, p[1], p[2]] : [0, 0, 1]));
    for (const x of [-0.0072, -0.0024, 0.0024])
      f.quad([lip(x, -0.0008), lip(x + 0.0048, -0.0008), lip(x, 0.0008), lip(x + 0.0048, 0.0008)], LIPS);
    const nose = (x, yy, z) => ring(head + yy, z, 0, 0)(0).map((p, i) => (i < 2 ? [x, p[1], p[2]] : [x * 40, -0.2, 0.8]));
    f.quad([nose(-0.0034, -0.0055, 0.0215), nose(0.0034, -0.0055, 0.0215), nose(0, 0.0015, 0.0222), nose(0, -0.0045, 0.0262)], SKIN);
  } else {
    const at = (x, z) => ring(head + 0.008, 0.002 + z, 0, 0)(0).map((p, i) => (i < 2 ? [x, p[1], p[2]] : [0, 1, 0]));
    f.quad([at(0, 0.04), at(0.04, 0), at(-0.04, 0), at(0, -0.04)], BRIM);
  }
  // legs and feet
  if (fine)
    for (const s of [-1, 1]) {
      const x = s * 0.0135;
      f.skin([limb(x, 0.0125, ...HIP), limb(x, 0.0112, ...KNEE), limb(x, 0.0085, ...FOOT)], 6, LEGS, 0, true);
      f.skin([limb(x, 0.0095, [0.024, 0.053, 1], [0.024, 0.019, 1]), limb(x, 0.0098, ...FOOT), limb(x, 0.0075, ...TOE), limb(x, 0.0008, [0.006, 0.081, 0], [0.006, 0.047, 0])], 6, FEET, 0, true); // prettier-ignore
    }
  else {
    const edge = (j, x) => {
      const [p, q] = [HIP, KNEE, FOOT][j].map(([y, z, s]) => [x, y + 0.011 * cos((s * PI) / 2), z + 0.011 * sin((s * PI) / 2)]);
      return [p, q, [[0, 1, 0], [0, 0.7, 0.7], [0, 0, 1]][j]]; // prettier-ignore
    };
    for (const j of [0, 1]) f.quad([edge(j + 1, -0.022), edge(j + 1, 0.022), edge(j, -0.026), edge(j, 0.026)], LEGS);
  }
  // arms
  for (const s of [-1, 1]) {
    if (fine) {
      f.skin([cuff(0, 0.0098), cuff(0.25, 0.0092), cuff(0.5, 0.0084), cuff(0.75, 0.0076), cuff(0.95, 0.0074)], 6, COAT, s);
      f.skin([cuff(0.93, 0.005), cuff(1.0, 0.0078), cuff(1.09, 0.0082), cuff(1.18, 0.0008)], 6, SKIN, s);
    } else f.skin([cuff(0, 0.0095), cuff(1.05, 0.0085)], 3, COAT, s);
  }
  // the card, tilted so that it shows from above and from across the ice
  const w = 0.052,
    lean = 0.6,
    corner = (x, y) => {
      const p = [x * w, STAND + 0.165 + y * w * sin(lean), 0.02 - y * w * cos(lean)];
      return [p, p, [0, cos(lean), sin(lean)]];
    };
  f.quad([corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)], CARD);
  return f;
}

// ---- the graphics card's part ---------------------------------------------------------------------------------------------------------------------
const v3 = (c) => `vec3(${[c.r, c.g, c.b].map((x) => x.toFixed(3)).join(',')})`,
  list = (name, colours) => `const vec3 ${name}[${colours.length}] = vec3[${colours.length}](${colours.map(v3).join(',')});`,
  hex = (h) => new Color(h);
const COATS = ['signal', 'denim', 'crimson', 'canvas', 'pineLight', 'amber', 'inkSoft', 'turquoise', 'signal', 'riverBlue', 'rawhide', 'wine', 'slate', 'barn', 'sky', 'walnut'].map((c) => col(c)); // prettier-ignore
const TOQUES = ['signal', 'amber', 'felt', 'turquoise', 'denim', 'pine', 'crimson', 'ember'].map((c) => col(c));

const VERT = /* glsl */ `
in vec3 aUp; in vec2 aPart; in vec4 aSeat, aOwn; // the same point of somebody who stands; what it belongs to, which arm. A place and the way it looks; numbers of its own
uniform vec4 uFolk;   // how full, how loud, how red, how many cards are up
uniform vec4 uRound;  // how far the wave has come (in radians, below -9: there is none), where it began, whether it dyes, how lively
uniform vec4 uCare;   // where the finer figures are, and how far around it
uniform float uFine, uSoft; // uSoft: how many are on their way at a time
flat out float vSlot; out vec3 vTone; out float vShade;
${list('COATS', COATS)}
${list('TOQUES', TOQUES)}
${list('SKINS', SKINS.map(hex))}
${list('HAIRS', HAIRS.map(hex))}
`;
const WORLD = /* glsl */ `
{
  vec4 o = aOwn; float slot = aPart.x, side = aPart.y, a = aSeat.w - ${TURN.toFixed(5)}, T = uTime*uRound.w;
  float here = smoothstep(o.x, o.x + uSoft, uFolk.x*1.05); if ((distance(aSeat.xyz, uCare.xyz) < uCare.w) != (uFine > .5)) here = 0.;
  // who gets up: some at the first good pass, some only for a goal
  float loud = smoothstep(o.y*.72, o.y*.72 + .26, uFolk.y), d = uRound.x - mod(a - uRound.y, ${TAU.toFixed(5)});
  float wave = uRound.x > -9. ? smoothstep(-.42, .02, d)*smoothstep(1.25, .35, d) : 0., card = smoothstep(o.y*.6, o.y*.6 + .4, uFolk.w);
  float way = o.z, rise = max(max(wave, card), loud*step(.22, way)), hop = loud*(1. - max(wave, card))*pow(abs(sin(T*(4.6 + 1.6*way) + o.y*40.)), 1.4)*.016;
  float hips = mix(${SIT.toFixed(3)}, ${STAND.toFixed(3)}, rise), deep = mix(-.004, .02, rise);
  vec3 p = mix(position, aUp, rise), N = normal;
  float gap = step(abs(mod(a - ${GAP[1].toFixed(5)} + ${PI.toFixed(5)}, ${TAU.toFixed(5)}) - ${PI.toFixed(5)}), ${GAP[0].toFixed(3)});
  // what they wear
  float dyed = max(smoothstep(o.y*.7, o.y*.7 + .3, uFolk.z), uRound.z*smoothstep(-.05, .25, d)); vec3 red = vec3(.66,.022,.016)*(.8 + .45*o.w);
  vec3 coat = mix(COATS[int(fract(o.w*7.31)*15.99)]*(.78 + .4*o.z), red, dyed), skin = SKINS[int(fract(o.z*5.17)*6.99)], hair = HAIRS[int(fract(o.w*3.77)*8.99)];
  float hat = fract(o.x*11.7 + o.w*3.1); bool toque = hat < .40, wide = hat > .80; // the others show their hair
  vec3 worn = toque ? mix(TOQUES[int(fract(o.w*13.3)*7.99)], red, dyed*.9) : wide ? (hat > .90 ? vec3(.80,.77,.70) : vec3(.09,.05,.035)) : hair;
  if (slot == ${CAP}.) { float top = p.y - hips - .104; if (toque) p.y += .35*top; if (wide) { p.y += .75*top + .002; p.xz = vec2(0., deep + .002) + (p.xz - vec2(0., deep + .002))*(1. - 9.*max(top - .008, 0.)); } }
  if (slot == ${BRIM}. && !wide) here = 0.;
  if (slot == ${COAT}. && side == 0. && position.y < .06) p.z += .055*rise*(1. - rise)*max(normal.z, 0.); // over the knees of whoever is getting up
  if (slot == ${LIPS}.) p.y = hips + .0945 + (p.y - hips - .0945)*(1. + 2.6*max(loud, max(wave, card)));
  if (slot == ${CARD}.) { here *= card; p.xz = vec2(0., .02) + (p.xz - vec2(0., .02))*card; }
  if (slot == ${CAP}. || slot == ${BRIM}. || slot >= ${EYES}. || (slot == ${SKIN}. && side == 0.)) { // the head turns to whatever there is to see
    float y = (.42*sin(T*(.23 + .3*o.z) + o.y*50.) + .2*sin(T*(.61 + .2*o.w) + o.z*20.))*(1. - rise*.8), c = cos(y), s = sin(y); vec2 q = p.xz - vec2(0., deep + .002);
    p.xz = vec2(0., deep + .002) + vec2(c*q.x + s*q.y, c*q.y - s*q.x); N.xz = vec2(c*N.x + s*N.z, c*N.z - s*N.x); p.y -= .0016*(1. - cos(T*(.7 + o.w) + o.x*30.));
  }
  if (side != 0.) {
    // arms: from the shoulder, and from the elbow on
    float l = p.y, beat = sin(T*(13. + 3.*o.y) + o.x*30.), one = step(.78, way), lift = 2.72 + .22*sin(T*(5. + 2.*o.y) + side*o.x*20.);
    float to = way < .45 ? lift : one > 0. ? (side > 0. ? 2.5 + .5*sin(T*7. + o.x*9.) : .5) : 1.32, bend = way < .45 ? .25 : one > 0. ? .5 : .75, in1 = way < .45 || one > 0. ? 0. : .62 + .38*beat;
    float th = mix(.42 + .3*o.y, to, loud), ph = mix(1.12 - .3*o.w, bend, loud), inw = mix(.55, in1, loud), all = max(wave, card);
    th = mix(th, 2.95, all); ph = mix(ph, .1, all); inw = mix(inw, .12*card, all);
    vec3 D1 = normalize(vec3(side*(.30 - .22*inw), -cos(th), sin(th))), D2 = normalize(vec3(-side*inw*.72, -cos(th + ph), sin(th + ph))), D = normalize(l < .4 ? D1 : l > .6 ? D2 : D1 + D2);
    vec3 Y = normalize(cross(D, vec3(1.,0.,0.))), X = cross(D, Y), arm = X*p.x + Y*p.z;
    N = normalize(arm); p = vec3(side*.0268, hips + .054, deep) + (D1*min(l, .5) + D2*max(l - .5, 0.))*.078 + arm;
  }
  if (slot != ${LEGS}. && slot != ${FEET}. && slot != ${CARD}.) p.x += .05*(p.y - .06)*sin(T*(.35 + .5*o.w) + o.y*30.)*(.5 + loud);
  p.y += hop + (slot == ${CARD}. ? .003*sin(T*3. + o.y*9.) : 0.);
  float big = o.w > .93 ? .80 : .93 + .15*fract(o.y*9.1); p = vec3(0., .058*(1. - big), 0.) + p*big; // now and then a child
  float C = cos(aSeat.w), S = sin(aSeat.w);
  wp = here > 0. ? aSeat.xyz + vec3(p.x*C + p.z*S, p.y*mix(.55, 1., here), p.z*C - p.x*S)*mix(.4, 1., here) : vec3(0., -60., 0.);
  wn = normalize(vec3(N.x*C + N.z*S, N.y, N.z*C - N.x*S));
  vSlot = slot; vShade = .52 + .48*smoothstep(.0, .11, p.y);
  vTone = slot == ${COAT}. ? coat : slot == ${SKIN}. ? skin : slot == ${LEGS}. ? mix(vec3(.022,.032,.075), vec3(.10,.075,.05), step(.55, fract(o.y*4.7))) : slot == ${CAP}. || slot == ${BRIM}. ? worn : slot == ${CARD}. ? mix(vec3(.72,.022,.016), vec3(.86,.84,.79), gap) : slot == ${LIPS}. ? vec3(.15,.024,.02) : vec3(.018,.014,.012);
}
`;
const FRAG = `flat in float vSlot; in vec3 vTone; in float vShade;`;
const SURFACE = /* glsl */ `
s.albedo = vTone; s.ao *= vShade; s.rough = vSlot == ${SKIN}. ? .55 : .9; s.sss = vSlot == ${SKIN}. ? .35 : .15; s.snowable = 0.;
s.emissive += vTone*uHouse.rgb*uHouse.a*(vSlot == ${CARD}. ? .30 : .11); // what the ice and the others throw back
`;

export class Crowd {
  constructor(ctx) {
    this.ctx = ctx;
    const all = (this.all = seats()),
      n = all.length,
      r = rng('dome:crowd');
    this.place = new Float32Array(n * 4);
    this.own = new Float32Array(n * 4);
    const q = [0, 0, 0];
    all.forEach(({ row, a }, i) => {
      this.place.set([...toWorld(seatAt(row, a, q)), a + TURN], i * 4);
      // the best places go first
      this.own.set([0.1 * (row / 9) + 0.88 * r(), r(), r(), r()], i * 4);
    });
    this.U = {
      uFolk: { value: new Vector4(0, 0, 0, 0) },
      uRound: { value: new Vector4(-99, 0, 0, 1) },
      uCare: { value: new Vector4(0, 99, 0, 0) },
      uSoft: { value: SOFT },
    };
    this.many = this.#mesh('dome:crowd', figure(false), n, this.place, this.own, 0);
    this.few = this.#mesh('dome:crowd-near', figure(true), NEAR, new Float32Array(NEAR * 4), new Float32Array(NEAR * 4), 1);
    this.level = 0; //    how full it is, and is to be
    this.goal = 0;
    this.pace = 1;
    this.loud = 0;
    this.keep = 0;
    this.red = 0;
    this.up = 0; //       cards
    this.running = null;
    this.was = new Vector3(0, 99, 0);
    this.heard = -9;
  }
  #mesh(name, form, n, place, own, fine) {
    const g = new InstancedBufferGeometry(),
      add = (id, data, size) => g.setAttribute(id, new BufferAttribute(new Float32Array(data), size));
    add('position', form.sit, 3);
    add('normal', form.nor, 3);
    add('aUp', form.up, 3);
    add('aPart', form.part, 2);
    g.setIndex(form.index);
    for (const [id, data] of [
      ['aSeat', place],
      ['aOwn', own],
    ]) {
      const a = new InstancedBufferAttribute(data, 4);
      if (fine) a.setUsage(DynamicDrawUsage);
      g.setAttribute(id, a);
    }
    g.instanceCount = fine ? 0 : n;
    g.boundingSphere = new Sphere(new Vector3(DOME.x, GROUND + 0.5, DOME.z), 4.1);
    const m = new Mesh(
      g,
      this.ctx.mat.make({
        name: 'crowd',
        params: { side: DoubleSide },
        vertexPars: VERT,
        vertexWorld: WORLD,
        fragPars: FRAG,
        surface: SURFACE,
        uniforms: { ...this.U, uFine: { value: fine } },
        depth: false,
      }),
    );
    m.name = name;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.visible = false;
    this.ctx.scene.add(m);
    return m;
  }

  // ---- what one can ask of them -------------------------------------------------------------------------------------------------------------
  fill(level, seconds = 3) {
    this.goal = clamp(Number(level) || 0);
    this.pace = Math.abs(this.goal - this.level) / max(0.05, seconds);
  }
  cheer(amount = 1) {
    const k = clamp(Number(amount) || 0),
      { audio, dome, engine } = this.ctx;
    this.loud = max(this.loud, k);
    this.keep = max(this.keep, 0.6 + 2.2 * k);
    if (this.goal > 0.05 && k > 0.15 && engine.time - this.heard > 1.4) {
      this.heard = engine.time;
      audio.play('crowd.cheer', { at: dome.at, gain: (0.35 + 0.65 * k) * (0.4 + 0.6 * this.goal) });
    }
  }
  /** Resolves with true when it has gone round, and with false when another one has taken its place. */
  wave({ from = 0, dye = false, seconds = null } = {}) {
    this.running?.done(false);
    const long = seconds ?? (this.ctx.calm ? 5 : 3.9);
    this.ctx.audio.play('crowd.wave', { at: this.ctx.dome.at, gain: 0.9 });
    return new Promise((done) => (this.running = { t: 0, long, from: ((from % TAU) + TAU) % TAU, dye, done }));
  }
  wear(colour) {
    this.red = colour ? 1 : 0;
    if (!colour) this.U.uRound.value.z = 0;
  }
  cards(level) {
    this.up = clamp(level);
  }

  /** Those near the camera get the finer figure. The simple one leaves out the same places, by the same rule. */
  #choose(eye, reach, most) {
    const { place, own, few, U } = this,
      care = U.uCare.value,
      g = few.geometry,
      { aSeat, aOwn } = g.attributes;
    let n = most + 1;
    for (let r = reach; n > most; r *= 0.9) {
      n = 0;
      care.set(eye.x, eye.y, eye.z, r);
      for (let i = 0; i < place.length && n <= most; i += 4) {
        const dx = place[i] - eye.x,
          dy = place[i + 1] - eye.y,
          dz = place[i + 2] - eye.z;
        if (dx * dx + dy * dy + dz * dz >= r * r) continue;
        if (n < most)
          for (let j = 0; j < 4; j++) {
            aSeat.array[n * 4 + j] = place[i + j];
            aOwn.array[n * 4 + j] = own[i + j];
          }
        n++;
      }
    }
    g.instanceCount = n;
    aSeat.needsUpdate = aOwn.needsUpdate = true;
  }
  update(dt, seen) {
    const { U, ctx } = this,
      folk = U.uFolk.value,
      round = U.uRound.value;
    // when it is as full as it is to be, the last ones sit down: nobody stays half there, a hat on the seat and two small legs under it
    const soft = this.level === this.goal ? 0.0005 : SOFT;
    U.uSoft.value += clamp(soft - U.uSoft.value, -dt * 0.08, dt * min(0.08, this.pace)); // no faster than the hall fills, or those who sit would shrink
    if (this.level !== this.goal) {
      const by = this.pace * dt;
      this.level = this.level < this.goal ? min(this.goal, this.level + by) : max(this.goal, this.level - by);
    }
    if ((this.keep -= dt) < 0) this.loud = max(0, this.loud - dt * 0.42);
    folk.x = this.level;
    folk.y += (this.loud - folk.y) * min(1, dt * (this.loud > folk.y ? 7 : 2.5));
    folk.z += (this.red - folk.z) * min(1, dt * 1.6);
    folk.w += Math.sign(this.up - folk.w) * min(Math.abs(this.up - folk.w), dt * 1.3);
    round.w = ctx.calm ? 0.55 : 1;
    const q = this.running;
    if (q) {
      q.t += dt;
      round.x = -0.45 + (q.t / q.long) * (TAU + 0.9);
      round.y = q.from;
      round.z = q.dye ? 1 : 0;
      if (q.t >= q.long) {
        this.running = null;
        if (q.dye) this.red = folk.z = 1;
        round.x = -99;
        round.z = 0;
        q.done(true);
      }
    }
    const show = seen && this.level > 0.002,
      eye = ctx.camera.position;
    this.many.visible = show;
    if (!show) {
      this.few.visible = false;
      this.was.y = 99;
      return;
    }
    // a small machine draws fewer of them with care
    const reach = 2.2 * smoothstep(5.6, 4.4, eye.distanceTo(this.many.geometry.boundingSphere.center)),
      most = Math.round(NEAR * clamp(ctx.quality?.s?.lodBias ?? 1, 0.45, 1));
    if (reach < 0.2) {
      this.few.visible = false;
      U.uCare.value.w = 0;
      this.was.y = 99;
    } else {
      if (eye.distanceToSquared(this.was) > 0.006) {
        this.was.copy(eye);
        this.#choose(eye, reach, most);
      }
      this.few.visible = this.few.geometry.instanceCount > 0;
    }
  }
  dispose() {
    for (const m of [this.many, this.few]) {
      m.removeFromParent();
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
