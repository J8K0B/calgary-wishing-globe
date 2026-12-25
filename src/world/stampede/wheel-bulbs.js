import { BufferAttribute, BufferGeometry, CanvasTexture, LinearFilter, Mesh, NoColorSpace, Sphere, Vector3 } from 'three';
import { TAU, clamp, noise3, rng } from '../../core/random.js';
import { LAYER } from '../../core/layers.js';
import { WHEEL } from './wheel.js';

// The lights of the big wheel: some eight hundred bulbs in a net between its two rims, in one call.
//
// Each bulb is a square that always faces the camera and is shaded as a ball of glass, so it is round from the desk and at the nose, for two triangles. The net
// turns with the wheel. What burns is decided for each bulb anew in every frame, in the vertex shader: a slow pattern that lives on the wheel and turns with it,
// or letters, which stand upright while the wheel turns behind them. By day the glass is milky, and only letters show, in red.
//
//   const b = new Bulbs(ctx, h)     b.write(text | null, seconds)     b.update(dt, t, angle)     b.dispose()
const PATTERNS = 7;
const { hub: HUB, r: R, n: N, gap: GAP } = WHEEL;

/** Where they sit: rings of bulbs on wires, and one row on the front and the back rim. [radius, angle, z, size, order 0..1 from the middle to the rim] */
export const RINGS = Array.from({ length: 12 }, (_, j) => 0.2 + j * 0.0835);
function places() {
  const out = [];
  RINGS.forEach((q, j) => {
    const n = N * Math.max(1, Math.round((q * TAU) / 0.084 / N));
    for (let i = 0; i < n; i++) out.push([q, ((i + (j % 2) * 0.5) / n) * TAU, 0, 0.0122]);
  });
  for (const z of [-1, 1]) for (let i = 0; i < 72; i++) out.push([R + 0.0165, ((i + 0.5) / 72) * TAU, z * GAP, 0.0145]);
  return out;
}

const VERT = /* glsl */ `
in vec2 aCorner; in vec3 aBulb;                       // the corner of the square; seed, size, which side of the rim (-1, 1, or 0 for the net)
uniform float uTurn, uPixels, uMix, uWrite, uSwap, uBeat; uniform vec2 uKinds; uniform sampler2D tGlyph;
out vec2 vCorner; flat out vec3 vRt, vUp, vTo; flat out vec4 vLit; flat out vec3 vGlass;
const vec3 WARM = vec3(1., .56, .20), PALE = vec3(1., .78, .46), RED = vec3(1., .09, .045), TEAL = vec3(.05, .80, .62), BLUE = vec3(.13, .36, 1.), PINK = vec3(1., .20, .42);
/** Colour and strength of the bulb at angle a and radius r (0..1) of the turning wheel, in pattern k. s: a number of its own. */
vec4 shine(int k, float a, float r, float s, float t){
  float g = a/6.28318;
  if (k == 0) { // rings that wander outward
    float f = fract(r*1.6 - t*.045), e = smoothstep(.0,.16,f)*smoothstep(.62,.40,f); return vec4(mix(RED, WARM, step(.5, fract(r*.8 - t*.0225))), .07 + .93*e); }
  if (k == 1) { // a flower with six petals that opens and closes
    float w = .52 + .30*sin(t*.11), p = w*(.62 + .38*cos(a*6.)), e = smoothstep(p + .07, p - .05, r); return vec4(mix(BLUE, mix(PALE, PINK, smoothstep(.1,.6,r)), e), mix(.16, 1., e)); }
  if (k == 2) { // three arms of a spiral
    float f = fract(g*3. + r*1.15 - t*.035); return vec4(mix(TEAL, PALE, step(.5, f)), .10 + .90*smoothstep(.0,.10,f)*smoothstep(.5,.36,f) + .42*step(.5,f)*smoothstep(.5,.6,f)*smoothstep(1.,.9,f)); }
  if (k == 3) { // a star with five points, as on the hub
    float q = abs(fract(g*5. - .25) - .5)*2., p = mix(.36, .96, pow(q, 1.35)), e = smoothstep(p + .05, p - .06, r); return vec4(mix(BLUE, PALE, e), mix(.12, 1., e)); }
  if (k == 4) { // every bulb for itself
    float u = .5 + .5*sin(t*(.35 + .5*s) + s*91.); return vec4(s < .22 ? RED : s < .36 ? TEAL : WARM, .06 + .94*u*u*u); }
  if (k == 5) { // twelve slices, like a candy
    float e = step(.5, fract(g*6.)); return vec4(mix(RED, PALE, e), .62 + .38*sin(t*.23 + e*3.)); }
  float f = fract(g*12. + .5) - .5, e = smoothstep(.17, .03, abs(f)*(.35 + r)); // the spokes, and light that runs up them
  return vec4(mix(WARM, PALE, r), .05 + .95*e*(.35 + .65*smoothstep(.45, 1., .5 + .5*sin(r*5. - t*.5))));
}
`;
const WORLD = /* glsl */ `
{ // this square stands in for a ball of glass
  float a = position.y + uTurn, r = position.x;
  vec2 up2 = vec2(cos(a), sin(a))*r;
  vec3 c = (modelMatrix * vec4(up2.x, ${HUB.toFixed(3)} + up2.y, position.z, 1.)).xyz, to = cameraPosition - c, axis = normalize((modelMatrix * vec4(0., 0., 1., 0.)).xyz);
  float far = length(to), px = far*2./(projectionMatrix[1][1]*uPixels); to /= far;
  float side = sign(dot(to, axis)), rr = clamp(r/${(R + 0.0165).toFixed(4)}, 0., 1.), rim = abs(aBulb.z), l = 0.;
  if (uWrite > .001 && rim < .5) { vec2 g = texture(tGlyph, vec2(up2.x*side, up2.y)/${(2 * R).toFixed(3)} + .5).rg; l = smoothstep(.18, .55, mix(g.r, g.g, uSwap))*uWrite; }
  float own = aBulb.y, size = max(own*(1. + 1.5*l), px*1.15); // what is part of a letter swells until its neighbours nearly touch, or one would see dots and no strokes
  vRt = normalize(cross(vec3(0., 1., 0.), to)); vUp = cross(to, vRt); vTo = to; vCorner = aCorner;
  wp = c + (vRt*aCorner.x + vUp*aCorner.y)*size; wn = to;
  vec4 A = shine(int(uKinds.x), position.y, rr, aBulb.x, uTime), B = shine(int(uKinds.y), position.y, rr, aBulb.x, uTime), P = mix(A, B, uMix);
  if (rim > .5) P = vec4(PALE, .55 + .45*smoothstep(.3, .7, .5 + .5*sin(position.y*12. - uTime*.7))); // the rim always burns: it is the ring one sees from the desk
  float dark = smoothstep(.6, .95, uLamp); // red reads best against snow by day, gold against the night, and what lies between the two reads against nothing
  vec3 hue = mix(P.rgb, mix(vec3(1., .035, .02), vec3(1., .80, .44), dark), l);
  float on = mix(P.a*uLamp, max(l*mix(.4, 1.4, dark), rim*P.a*uLamp*.4), uWrite);
  on *= mix(1., .45, uBeat);
  vLit = vec4(hue, on*mix(1., .62, smoothstep(own, own*3., size)));
  vGlass = mix(mix(vec3(.82,.78,.70), hue, mix(.22, .97, l*(1. - dark))), vec3(.10,.13,.20), .8*uWrite*(1. - l)); // by day the sun outshines them, so there the glass itself turns red. What is not part of the word steps back
}
`;
const FRAG = /* glsl */ `
in vec2 vCorner; flat in vec3 vRt, vUp, vTo; flat in vec4 vLit; flat in vec3 vGlass;
`;
const SURFACE = /* glsl */ `
float d2 = dot(vCorner, vCorner); if (d2 > 1.) discard;
float nz = sqrt(1. - d2); n = normalize(vRt*vCorner.x + vUp*vCorner.y + vTo*nz);
s.snowable = 0.; s.rough = .16; s.sss = .4;
s.albedo = mix(vGlass*(.72 + .28*nz), vLit.rgb*.25, clamp(vLit.a, 0., 1.));
s.emissive = (vLit.rgb*(1.2 + 3.*nz*nz) + mix(vLit.rgb, vec3(1.,.86,.62), .45)*pow(nz, 6.)*1.1)*vLit.a;
`;

/** An alphabet for bulbs, five wide and seven high: a sign, then its rows from the top as numbers to the base of 32. The star stands for a heart. */
const LETTERS = Object.fromEntries(
  (
    '0ehhhhhe 14c4444e 2eh1248v 3eh161he 426aiv22 5vgu11he 668guhhe 7v124888 8ehhehhe 9ehhf12c Aehhvhhh Buhhuhhu Cehggghe ' +
    'Duhhhhhu Evgguggv Fvgguggg Gehgnhhf Hhhhvhhh Ie44444e J72222ic Khikokih Lggggggv Mhrllhhh Nhpljhhh Oehhhhhe Puhhuggg ' +
    'Qehhhlid Ruhhukih Sfgge11u Tv444444 Uhhhhhhe Vhhhhha4 Whhhllla Xhha4ahh Yhhha444 Zv1248gv !4444404 ?eh12404 +044v440 ' +
    '-000v000 *0avve40'
  )
    .split(' ')
    .map((q) => [q[0], [...q.slice(1)].map((r) => parseInt(r, 32))]),
);
/** The page of text on the net. The new one goes into the green channel, what was there moves over to the red one. */
const S = 96,
  UNIT = S / (2 * R);
function glyphs() {
  const canvas = Object.assign(document.createElement('canvas'), { width: S, height: S }),
    c = canvas.getContext('2d', { willReadFrequently: true }),
    page = document.createElement('canvas');
  page.width = page.height = S;
  const p = page.getContext('2d', { willReadFrequently: true }),
    data = c.createImageData(S, S),
    t = new CanvasTexture(canvas);
  t.colorSpace = NoColorSpace;
  t.minFilter = t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  return {
    texture: t,
    draw(lines) {
      p.fillStyle = '#000';
      p.fillRect(0, 0, S, S);
      p.fillStyle = p.strokeStyle = '#fff';
      const wide = Math.max(...lines.map((l) => l.length)) * 6 - 1,
        high = lines.length * 8 - 1,
        cell = (1.03 * UNIT) / Math.hypot(wide / 2, high / 2), // the corners of the text reach the outermost ring
        fat = cell * 0.62;
      lines.forEach((text, l) =>
        [...text].forEach((ch, i) =>
          (LETTERS[ch] ?? LETTERS['?']).forEach((row, j) => {
            for (let b = 0; b < 5; b++)
              if (row & (16 >> b)) {
                p.beginPath();
                p.arc(
                  S / 2 + (i * 6 + b + 0.5 - (text.length * 6 - 1) / 2) * cell,
                  S / 2 + (l * 8 + j + 0.5 - high / 2) * cell,
                  fat,
                  0,
                  TAU,
                );
                p.fill();
              }
          }),
        ),
      );
      const now = p.getImageData(0, 0, S, S).data,
        d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        d[i] = d[i + 1];
        d[i + 1] = now[i];
        d[i + 3] = 255;
      }
      c.putImageData(data, 0, 0);
      t.needsUpdate = true;
    },
  };
}

/** What fits on the wheel at once: up to three characters in a row, four in two rows, longer words two by two. */
export function pagesOf(text) {
  const t = String(text).trim().toUpperCase();
  if (t.length <= 3) return [[t]];
  if (t.length === 4) return [[t.slice(0, 2), t.slice(2)]];
  return t
    .split(/\s+/)
    .flatMap((w) => (w.length <= 3 ? [w] : w.match(/.{1,2}/g)))
    .map((q) => [q]);
}

export class Bulbs {
  constructor(ctx, h) {
    this.ctx = ctx;
    const list = places(),
      r = rng('wheel:bulbs'),
      n = list.length,
      pos = new Float32Array(n * 12),
      nor = new Float32Array(n * 12),
      corner = new Float32Array(n * 8),
      bulb = new Float32Array(n * 12),
      index = new Uint16Array(n * 6);
    list.forEach(([q, a, z, size], i) => {
      const seed = r();
      for (let j = 0; j < 4; j++) {
        const o = i * 4 + j;
        pos.set([q, a, z], o * 3);
        nor.set([0, 0, 1], o * 3);
        corner.set([j === 0 || j === 3 ? -1 : 1, j < 2 ? -1 : 1], o * 2);
        bulb.set([seed, size, Math.sign(z)], o * 3);
      }
      index.set(
        [0, 1, 2, 0, 2, 3].map((q) => q + i * 4),
        i * 6,
      );
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('normal', new BufferAttribute(nor, 3));
    g.setAttribute('aCorner', new BufferAttribute(corner, 2));
    g.setAttribute('aBulb', new BufferAttribute(bulb, 3));
    g.setIndex(new BufferAttribute(index, 1));
    g.boundingSphere = new Sphere(new Vector3(0, HUB, 0), R + 0.1);
    this.page = glyphs();
    this.U = {
      uTurn: { value: 0 },
      uPixels: { value: 900 },
      uMix: { value: 0 },
      uKinds: { value: { x: 0, y: 1 } },
      uWrite: { value: 0 },
      uSwap: { value: 1 },
      uBeat: { value: 0 },
      tGlyph: { value: this.page.texture },
    };
    this.material = ctx.mat.make({ name: 'wheel-bulbs', vertexPars: VERT, vertexWorld: WORLD, fragPars: FRAG, surface: SURFACE, uniforms: this.U, depth: false }); // prettier-ignore
    const m = (this.mesh = new Mesh(g, this.material));
    m.name = 'wheel:bulbs';
    m.matrixAutoUpdate = false;
    m.matrix.copy(h.matrix);
    m.layers.enable(LAYER.REFLECT);
    ctx.scene.add(m);
    m.updateMatrixWorld(true);
    this.text = { on: 0, left: 0, pages: [], i: 0, next: 0, each: 1 };
    this.clock = 0;
    this.order = rng('wheel:patterns');
    this.hush = 0;
  }
  /** Letters for so many seconds, or until write(null). */
  write(text, seconds = 6) {
    const w = this.text;
    if (text == null || text === '') {
      w.left = 0;
      return;
    }
    w.pages = pagesOf(text);
    w.each = Math.max(0.9, seconds / w.pages.length);
    w.left = seconds;
    w.i = 0;
    w.next = w.each;
    this.#turn(w.pages[0]);
  }
  #turn(page) {
    this.page.draw(page);
    this.U.uSwap.value = 0;
  }
  update(dt, t, angle) {
    const { U, text: w, ctx } = this,
      calm = ctx.calm ? 0.5 : 1;
    U.uTurn.value = angle;
    U.uPixels.value = ctx.engine.cssH * ctx.engine.dpr;
    // a pattern stays for twenty seconds or so and melts into the next one, and which one that is depends on the time that has passed: no order comes round again
    this.clock += dt * calm;
    const long = 26,
      e = Math.floor(this.clock / long),
      kind = (i) => Math.floor(noise3(i * 7.31, 3.7) * PATTERNS * 1.9 + i * 3) % PATTERNS;
    U.uKinds.value.x = kind(e);
    U.uKinds.value.y = kind(e + 1);
    U.uMix.value = clamp((this.clock / long - e - 0.66) / 0.34) ** 2 * (3 - 2 * clamp((this.clock / long - e - 0.66) / 0.34));
    // letters
    if (w.left > 0) {
      w.left -= dt;
      w.next -= dt;
      if (w.next <= 0 && w.i < w.pages.length - 1) {
        w.i++;
        w.next = w.each;
        this.#turn(w.pages[w.i]);
      }
    }
    U.uSwap.value = Math.min(1, U.uSwap.value + dt / 0.28);
    w.on = clamp(w.on + (w.left > 0 ? dt / 0.35 : -dt / 0.9));
    U.uWrite.value = w.on;
    U.uBeat.value = this.hush;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.page.texture.dispose();
  }
}
