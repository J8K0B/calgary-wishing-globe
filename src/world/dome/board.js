// The board over the middle: four sides of small lamps that can write anything, in any script. Its lamps show one by one at the nose and melt into letters
// from the seats.
import { CanvasTexture, Group, LinearFilter, LinearMipmapLinearFilter, Mesh, SRGBColorSpace } from 'three';
import { Kit } from '../../core/kit.js';
import { READ, SHOW, fitText } from '../../core/ink.js';
import { BOARD } from './shape.js';

const W = 208,
  H = 120, // lamps
  WIDE = 0.545,
  TALL = (WIDE * H) / W;
const HIGH = BOARD.high - BOARD.low;

const PARS = /* glsl */ `
uniform sampler2D tBoard; uniform float uOn; in vec2 vB;
`;
const SURFACE = /* glsl */ `
vec2 lamp = vB*vec2(${W}., ${H}.), in1 = fract(lamp) - .5; float px = max(length(dFdx(lamp)), length(dFdy(lamp)));
vec3 c = texture(tBoard, vB).rgb; float a = 1. - smoothstep(.22, .75, px);
vec3 at = mix(c, texelFetch(tBoard, ivec2(clamp(lamp, vec2(0.), vec2(${W - 1}., ${H - 1}.))), 0).rgb, a);
float dot1 = mix(.62, smoothstep(.46, .30, length(in1))*1.25, a);
s.albedo = vec3(.012 + .02*dot1*a); s.rough = .45; s.snowable = 0.;
s.emissive += at*dot1*uOn*4.6;
`;

/** Lines of text on black, as large as they fit. */
function paint(c, lines) {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  if (!lines?.length) return;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const list = lines.slice(0, 3).map(String),
    n = list.length,
    part = n === 1 ? [0.78] : n === 2 ? [0.5, 0.4] : [0.36, 0.34, 0.26];
  let y = H * 0.5 - (part.reduce((a, b) => a + b, 0) * H * 0.98) / 2;
  list.forEach((s, i) => {
    const h = part[i] * H;
    c.fillStyle = ['#ffe9c4', '#ffb04f', '#ff5a3c'][i];
    fitText(c, s, W * 0.93, h * 0.86, h > 34 ? SHOW : READ, h > 34 ? 400 : 600);
    c.fillText(s, W / 2, y + h * 0.53);
    y += h * 0.98;
  });
}

export function makeBoard(ctx, group) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    c = canvas.getContext('2d', { willReadFrequently: false }),
    tex = new CanvasTexture(canvas),
    uOn = { value: 0 };
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 8;
  const move = new Group();
  move.name = 'board';
  group.add(move);

  const mat = ctx.mat.make({
    name: 'board',
    vertexPars: 'in vec2 aB; out vec2 vB;',
    vertexWorld: 'vB = aB;',
    fragPars: PARS,
    surface: SURFACE,
    uniforms: { tBoard: { value: tex }, uOn },
    depth: false,
  });
  // the four screens, leaning out a little toward the seats below
  const screens = new Kit({ detail: 2, name: 'board-screens' }),
    y = (BOARD.low + BOARD.high) / 2 + 0.012,
    lean = -0.09;
  const b = [];
  for (let i = 0; i < 4; i++)
    screens.at([0, y, 0], [0, (i * Math.PI) / 2, 0], () =>
      screens.at([0, 0, BOARD.half - 0.006], [lean * -1, 0, 0], () => {
        screens.sheet((u, v) => [(u - 0.5) * WIDE, (v - 0.5) * TALL, 0], 1, 1, { exact: true });
        b.push(0, 0, 1, 0, 0, 1, 1, 1);
      }),
    );
  const g = screens.build();
  g.setAttribute('aB', new g.attributes.position.constructor(new Float32Array(b), 2));
  const face = new Mesh(g, mat);
  face.name = 'board:screens';
  move.add(face);

  const k = new Kit({ detail: 2, name: 'board-frame' }),
    iron = { kind: 'metal', color: 'iron', snow: 0, rough: 0.55 },
    dark = { kind: 'paint', color: 'ink', snow: 0 };
  k.box(0.5, HIGH - 0.03, 0.5, { at: [0, y, 0], ...dark, bevel: 0.01 });
  for (const [h, w, t] of [
    [BOARD.high - 0.012, 0.6, 0.026],
    [BOARD.low + 0.012, 0.57, 0.03],
  ])
    k.box(w, t, w, { at: [0, h, 0], kind: 'paint', color: 'signal', snow: 0, bevel: 0.006 });
  for (let i = 0; i < 4; i++)
    k.at([0, 0, 0], [0, (i * Math.PI) / 2 + Math.PI / 4, 0], () =>
      k.box(0.03, HIGH - 0.02, 0.02, { at: [0, y, 0.395], ...iron, bevel: 0.004 }),
    );
  // a ring of lamps under it, and the winches it hangs on
  k.cyl(0.2, 0.2, 0.05, { at: [0, BOARD.low - 0.03, 0], seg: 32, kind: 'paint', color: 'crimson', snow: 0, bevel: 0.006 });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    k.ball(0.011, { at: [Math.sin(a) * 0.2, BOARD.low - 0.03, Math.cos(a) * 0.2], sub: 1, kind: 'flame', color: 'lantern', snow: 0 });
  }
  for (const [x, z] of [
    [0.2, 0.2],
    [-0.2, 0.2],
    [0.2, -0.2],
    [-0.2, -0.2],
  ]) {
    k.box(0.05, 0.035, 0.05, { at: [x, BOARD.high + 0.016, z], ...iron, bevel: 0.004 });
    k.cyl(0.0035, 0.0035, 0.75, { at: [x, BOARD.high + 0.03, z], base: true, seg: 6, open: true, kind: 'metal', color: 'steel', snow: 0 });
  }
  const frame = new Mesh(k.build(), ctx.mat.kit);
  frame.name = 'board:frame';
  frame.receiveShadow = true;
  move.add(frame);

  let shown = null, // what is written there now, as one string
    brief = null, //   a message for a while
    until = 0,
    stays = null, //   what a show has put up
    time = 0,
    glow = 0;
  return {
    move,
    /** lines for so many seconds; Infinity: until something else is said */
    say(lines, seconds) {
      const words = lines?.length ? [lines].flat().map(String) : null;
      if (!words) brief = stays = null;
      else {
        ctx.ink.loadGlyphs(words.join(' '), ['Sancreek', 'Zilla Slab']).then((late) => {
          if (late && shown === words.join('|')) shown = null;
        });
        if (seconds === Infinity) {
          stays = words;
          brief = null;
        } else {
          brief = words;
          until = time + seconds;
        }
      }
    },
    /** idle: what it says when nobody has asked for anything; seen: is anybody looking? */
    update(dt, t, idle, seen) {
      time = t;
      if (brief && t > until) brief = null;
      const lines = brief ?? stays ?? idle,
        key = lines.join('|');
      if (key === shown) glow = Math.min(1, glow + dt / 0.35);
      else if ((glow = seen ? Math.max(0, glow - dt / 0.22) : 0) <= 0) {
        shown = key;
        paint(c, lines);
        tex.needsUpdate = true;
      }
      uOn.value = glow;
      face.visible = frame.visible = seen;
    },
    get words() {
      return shown;
    },
    dispose() {
      tex.dispose();
      mat.dispose();
      g.dispose();
      frame.geometry.dispose();
      move.removeFromParent();
    },
  };
}
