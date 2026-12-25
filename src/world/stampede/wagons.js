import { clamp, lerp } from '../../core/random.js';
import { SHOW, READ, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { bar, block, cap, hoop, part, post as pole, wagonWheel } from './lib/parts.js';
import { bunting } from './lib/canvas.js';
import { bulb } from './lib/lights.js';
import { onBone } from './lib/puppets.js';
import { TEAMS } from './barns.js';

// The chuckwagons: a light box on high wheels, a canvas top in the colours of the team, a rack behind for the stove. Everything here is one thing that moves by itself,
// modelled round its own origin (lib/puppets.js); wagons.system.js puts them together.
//
//   PART          the bones of a wagon, in their order         W            its measures
//   build(k, i, first, I)   wagon number i, its bones from `first` on      drum(k, i)   one of the barrels they turn round
//   post(k, I)    the winning post: a banner over the road. Its origin is the ground in the middle; +x points away from the Dome, +z toward those who come racing
//   ink(ctx)      the names on the canvas, and the words on the banner
const { sin, cos, PI, floor, min, max, abs } = Math;
export const PART = { box: 0, top: 1, pole: 2, wheels: 3, stove: 7, rein: 8, all: 12 };
/** The origin of the box lies on the ground under the rear axle; the front is +z. */
export const W = {
  base: 0.25, //                        from axle to axle
  rear: 0.079, //                       the wheels, how large
  fore: 0.068,
  wide: 0.103, //                       half way from wheel to wheel
  floor: 0.122,
  seat: [0, 0.212, 0.262],
  rack: [0, 0.135, -0.163], //          where the stove rides
  tail: 0.175, //                       how far it reaches behind the rear axle
};
const Z0 = -0.128,
  Z1 = 0.205,
  LINES = ['Always in out of the west', 'Hot off the griddle', 'Save us a plate'];

export function ink(ctx) {
  const tops = ctx.ink.region('wagons:tops', 640, 576, (c, { w, h }) => {
    TEAMS.forEach((t, i) => {
      const H = h / 3,
        y = i * H;
      c.save();
      c.beginPath();
      c.rect(0, y, w, H);
      c.clip();
      c.fillStyle = css(t.color);
      c.fillRect(0, y, w, H);
      // a pale band below, where the canvas is tied down
      c.fillStyle = css(t.trim);
      c.fillRect(0, y + H * 0.86, w, H * 0.07);
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillStyle = css(t.id === 'flapjack' ? 'ink' : 'canvas');
      fitText(c, t.name, w * 0.86, H * 0.56, SHOW);
      c.fillText(t.name, w / 2, y + H * 0.64);
      fitText(c, LINES[i], w * 0.7, H * 0.13, READ, 600);
      c.fillText(LINES[i], w / 2, y + H * 0.8);
      c.restore();
    });
  });
  const banner = ctx.ink.region('wagons:banner', 640, 128, (c, { w, h }) => {
    c.fillStyle = css('canvas');
    c.fillRect(0, 0, w, h);
    c.fillStyle = css('turquoise');
    for (const y of [0, h * 0.88]) c.fillRect(0, y, w, h * 0.12);
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = css('leatherDark');
    fitText(c, 'THE HALF-MILE', w * 0.72, h * 0.62, SHOW);
    c.fillText('THE HALF-MILE', w / 2, h * 0.7);
    // a wheel at either end
    for (const x of [w * 0.075, w * 0.925]) {
      c.lineWidth = 5;
      c.strokeStyle = css('leatherDark');
      c.beginPath();
      c.arc(x, h / 2, h * 0.25, 0, PI * 2);
      for (let i = 0; i < 4; i++) {
        c.moveTo(x - cos((i * PI) / 4) * h * 0.25, h / 2 - sin((i * PI) / 4) * h * 0.25);
        c.lineTo(x + cos((i * PI) / 4) * h * 0.25, h / 2 + sin((i * PI) / 4) * h * 0.25);
      }
      c.stroke();
    }
  });
  return { top: (i) => part(tops, 0, (i + 0.004) / 3, 1, 0.992 / 3), banner };
}

const BOW = [[-0.074, 0.168], [-0.088, 0.232], [-0.0835, 0.308], [-0.0525, 0.374], [0, 0.398], [0.0525, 0.374], [0.0835, 0.308], [0.088, 0.232], [0.074, 0.168]]; // prettier-ignore
/** A place on the canvas. t: from the right edge over the top to the left one; z: along the wagon, 0 behind .. 1 in front. */
function onTop(t, z) {
  const n = BOW.length - 1,
    x = clamp(t) * n,
    i = min(n - 1, floor(x)),
    f = x - i,
    p = [-1, 0, 1, 2].map((j) => BOW[max(0, min(n, i + j))]),
    [px, py] = [0, 1].map((a) => p[1][a] + 0.5 * f * (p[2][a] - p[0][a] + f * (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a] + f * (3 * (p[1][a] - p[2][a]) + p[3][a] - p[0][a])))), // prettier-ignore
    // it sags between the bows, and opens toward both ends like a sail
    e = abs(((((z * 3) % 1) + 1) % 1) - 0.5) * 2,
    hang = 0.0075 * (1 - e * e),
    up = clamp((py - 0.168) / 0.23),
    open = (z - 0.5) * 2;
  return [px * (1 - hang * 6), py - hang * up, lerp(Z0, Z1, z) + open * abs(open) * 0.034 * up];
}

export function build(k, i, first, I) {
  const t = TEAMS[i],
    on = (p) => ({ bone: first + p }),
    box = on(PART.box),
    paint = { kind: 'paint', color: t.trim, snow: 0.15, ...box },
    iron = { kind: 'metal', color: 'iron', snow: 0, ...box },
    wood = { kind: 'wood', color: 'cedarwood', snow: 0, ...box };
  // ---- the box
  const y = W.floor,
    len = 0.45,
    mid = 0.095;
  block(k, 0.14, 0.012, len, { at: [0, y, mid], ...wood, grain: 'z', bevel: 0.002 });
  for (const s of [-1, 1]) {
    block(k, 0.008, 0.056, len - 0.03, { at: [s * 0.071, y + 0.03, mid], rot: [0, 0, -s * 0.1], ...paint, grain: 'z', bevel: 0.002 });
    if (!k.d) continue;
    block(k, 0.01, 0.007, len - 0.02, { at: [s * 0.0745, y + 0.06, mid], ...paint, color: t.color, bevel: 0.0015 });
    for (const z of [-0.1, 0.02, 0.14, 0.26])
      block(k, 0.007, 0.062, 0.012, { at: [s * 0.077, y + 0.028, z], rot: [0, 0, -s * 0.1], ...wood, bevel: 0.0015 });
  }
  block(k, 0.145, 0.056, 0.008, { at: [0, y + 0.03, -0.122], ...paint, bevel: 0.002 });
  // axles, the seat with its iron rail, a board for the feet
  bar(k, [-W.wide, W.rear, 0], [W.wide, W.rear, 0], 0.0062, wood);
  block(k, 0.02, 0.045, 0.02, { at: [0, y - 0.025, 0], ...wood, bevel: 0.002 });
  block(k, 0.02, 0.05, 0.02, { at: [0, y - 0.022, W.base], ...wood, bevel: 0.002 });
  const [, sy, sz] = W.seat;
  block(k, 0.132, 0.011, 0.062, { at: [0, sy - 0.006, sz], kind: 'leather', color: 'leather', snow: 0, bevel: 0.003, ...box });
  for (const s of [-1, 1]) block(k, 0.01, sy - y - 0.01, 0.03, { at: [s * 0.052, (sy + y) / 2, sz], ...wood, bevel: 0.002 });
  block(k, 0.13, 0.008, 0.05, { at: [0, y + 0.022, 0.342], rot: [-0.62, 0, 0], ...wood, bevel: 0.002 });
  // the rack behind
  block(k, 0.12, 0.008, 0.095, { at: [0, W.rack[1] - 0.006, W.rack[2] - 0.002], ...wood, grain: 'x', bevel: 0.002 });
  if (k.d) {
    k.tube([[-0.066, sy, sz + 0.01], [-0.066, sy + 0.028, sz - 0.03], [0.066, sy + 0.028, sz - 0.03], [0.066, sy, sz + 0.01]], 0.0028, { steps: 12, seg: 6, ...iron }); // prettier-ignore
    for (const s of [-1, 1]) k.tube([[s * 0.057, y - 0.01, -0.125], [s * 0.057, y + 0.004, -0.21], [s * 0.057, y + 0.04, -0.21]], 0.0032, { steps: 6, seg: 6, ...iron }); // prettier-ignore
    bar(k, [-0.057, y + 0.04, -0.21], [0.057, y + 0.04, -0.21], 0.003, iron);
    // a lantern for the way home, a coil of rope
    k.cyl(0.007, 0.007, 0.018, { at: [0.081, y + 0.05, 0.3], seg: 9, kind: 'window', color: 'window', snow: 0, ...box });
    for (const q of [-0.012, 0.012]) k.cyl(0.0085, 0.0075, 0.005, { at: [0.081, y + 0.05 + q, 0.3], seg: 9, ...iron });
    k.at([-0.081, y + 0.026, 0.08], [0, PI / 2, 0], () =>
      hoop(k, 0.018, 0.0038, { around: [8, 14, 26], sides: [3, 4, 6], kind: 'straw', color: 'straw', snow: 0, ...box }),
    );
  }
  // ---- the canvas: a bone of its own, for it lags behind the box in every bend
  const top = { ...on(PART.top), kind: 'tent', two: true, exact: true, snow: 0 },
    n = [3, 8, 18][k.d],
    m = [3, 5, 9][k.d],
    blow = (x, yy, z) => clamp((0.24 - yy) * 5) * 0.16 + clamp(-z * 6 - 0.35) * 0.12;
  // both sides with the name, the ridge in white between them
  k.sheet((u, v) => onTop(1 - v * 0.41, 1 - u), n, m, { ...top, color: t.color, ink: I.top(i), aux: 0.3, wind: blow });
  k.sheet((u, v) => onTop(v * 0.41, u), n, m, { ...top, color: t.color, ink: I.top(i), aux: 0.3, wind: blow });
  k.sheet((u, v) => onTop(0.41 + 0.18 * (1 - u), 1 - v), [1, 3, 5][k.d], n, { ...top, color: 'canvas', aux: 0.2, snow: 0.3 });
  if (k.d) {
    for (let j = 0; j <= 3; j++)
      k.tube(
        Array.from({ length: 11 }, (_, q) => {
          const p = onTop(q / 10, j / 3);
          return [p[0] * 0.965, p[1] - 0.004, p[2]];
        }),
        0.0034,
        { steps: [6, 10, 20][k.d], seg: 5.5, caps: false, kind: 'wood', color: 'board', snow: 0, ...on(PART.top) },
      );
    // the back end is drawn together with a cord
    k.sheet(
      (u, v) => {
        const p = onTop(u, 0),
          q = 1 - v * 0.55;
        return [p[0] * q, 0.285 + (p[1] - 0.285) * q, p[2] + 0.012 * v + 0.004 * v * sin(u * 50)];
      },
      [6, 14, 40][k.d],
      [1, 1, 4][k.d],
      { ...top, color: 'canvasDark', aux: 0.45 },
    );
  }
  // ---- the pole between the horses with its swingletrees. Its origin is the front axle, on the ground
  const pole = { ...wood, ...on(PART.pole) };
  bar(k, [-W.wide, W.fore, 0], [W.wide, W.fore, 0], 0.006, pole);
  bar(k, [0, W.fore + 0.012, -0.01], [0, 0.185, 0.72], 0.0058, pole);
  if (k.d) for (const [z, yy] of [[0.075, 0.107], [0.5, 0.166]]) bar(k, [-0.1, yy, z], [0.1, yy, z], 0.0045, pole); // prettier-ignore
  // ---- wheels, their axles along x
  for (let q = 0; q < 4; q++)
    onBone(k, first + PART.wheels + q, () =>
      k.at(null, [0, ((q % 2 ? -1 : 1) * PI) / 2, 0], () =>
        wagonWheel(k, q < 2 ? W.rear : W.fore, { n: 10, wide: 0.014, color: t.color === 'amber' ? 'canvas' : 'amber' }),
      ),
    );
  // ---- the stove
  const stove = { kind: 'metal', color: 'ink', rough: 0.6, snow: 0.2, ...on(PART.stove) };
  k.cyl(0.03, 0.03, 0.05, { at: [0, 0.034, 0], seg: [16, 11, 18][k.d], bevel: 0.004, ...stove });
  if (k.d) {
    k.cyl(0.032, 0.032, 0.005, { at: [0, 0.059, 0], seg: 16, ...stove });
    k.cyl(0.0085, 0.0085, 0.03, { at: [0, 0.075, -0.012], seg: 9, ...stove });
    k.box(0.02, 0.017, 0.004, { at: [0, 0.034, 0.03], bevel: 0.001, ...stove, color: 'iron' });
    for (const a of [0.6, 2.7, 4.7]) k.cyl(0.003, 0.004, 0.012, { at: [sin(a) * 0.022, 0.005, cos(a) * 0.022], seg: 7, ...stove });
  }
  // ---- the reins: four lines one unit long along +z, stretched to where they have to go
  if (k.d) for (let q = 0; q < 4; q++) k.cyl(0.0017, 0.0017, 1, { at: [0, 0, 0.5], rot: [PI / 2, 0, 0], seg: [3, 5.5, 5][k.d], open: true, kind: 'leather', color: 'leatherDark', snow: 0, ...on(PART.rein + q) }); // prettier-ignore
}

/** A barrel in the colours of its team. */
export function drum(k, i, bone) {
  const { color } = TEAMS[i],
    o = { seg: [18, 13, 22][k.d], open: true, kind: 'paint', rough: 0.5, bone, snow: 0 };
  for (const [a, b, c] of [[0, 0.27, color], [0.27, 0.5, 'canvas'], [0.5, 0.77, color], [0.77, 1, 'canvas']]) k.cyl(0.043, 0.043, (b - a) * 0.115, { at: [0, ((a + b) / 2) * 0.115, 0], ...o, color: c }); // prettier-ignore
  k.cyl(0.043, 0.0425, 0.004, { at: [0, 0.114, 0], ...o, open: false, color: 'canvas', snow: 0.8 });
  if (k.d) for (const y of [0.031, 0.0575, 0.0885]) k.cyl(0.0448, 0.0448, 0.0045, { at: [0, y, 0], ...o, color: 'silver', kind: 'metal' });
}

/** Half of the way between the two posts, and how high the banner hangs. */
export const POST = { half: 0.76, low: 0.785, high: 0.955 };
export function post(k, I) {
  const { half, low, high } = POST;
  for (const s of [-1, 1]) {
    // striped like a barber's pole, but in the colours of the road
    const n = [3, 7, 7][k.d];
    for (let i = 0; i < n; i++) k.cyl(0.0165, 0.0165, 1.03 / n + 0.0005, { at: [s * half, -0.02 + ((i + 0.5) * 1.03) / n, 0], seg: [16, 13, 18][k.d], open: true, kind: 'paint', color: i % 2 ? 'canvas' : 'turquoise', snow: 0.25 }); // prettier-ignore
    // a globe of milk glass on a collar of brass: the finish is lit
    if (k.d) k.cyl(0.02, 0.023, 0.014, { at: [s * half, 1.012, 0], seg: 12, kind: 'metal', color: 'brass', snow: 0.2 });
    k.ball(0.031, { at: [s * half, 1.044, 0], sub: [1, 1, 3][k.d], kind: 'neon', color: 'lantern', snow: 0.2 });
    if (k.d) cap(k, [s * half, 1.071, 0], 0.017, 0.017, 0.012);
  }
  // the cloth hangs from a line and swells a little; words on both sides
  const cloth = {
      two: false,
      exact: true,
      kind: 'cloth',
      color: 'canvas',
      ink: I.banner,
      snow: 0,
      aux: 0.2,
      wind: (x, y) => 0.16 * clamp((high - y) / (high - low)),
    },
    n = [2, 14, 36][k.d];
  const at = (u, v, s) => {
    const x = (u - 0.5) * 2 * (half - 0.05),
      sag = 0.018 * (1 - (2 * u - 1) ** 2);
    return [s * x, low + (high - low) * v - sag, 0.012 * sin(u * PI * 3) * (1 - v) + s * 0.0012];
  };
  for (const s of [1, -1]) k.sheet((u, v) => at(u, v, s), n, [1, 2, 5][k.d], cloth);
  for (let i = 1; i < 14; i++) bulb(k, [(i / 7 - 1) * (half - 0.02), high + 0.006, 0.004], 0.0068); // seen as far as the desk
  if (!k.d) return;
  bar(k, [-half, high + 0.004, 0], [half, high + 0.004, 0], 0.0028, { kind: 'metal', color: 'iron', snow: 0.3 });
  bunting(k, [-half, 1.0, 0], [half, 1.0, 0], { n: 18, sag: 0.03, size: 0.036, colors: ['amber', 'turquoise', 'canvas', 'pineLight'] });
  for (const s of [-1, 1]) pole(k, s * half, 0, -0.03, 0.07, 0.026, { round: true, color: 'board' });
}
