import { TAU, noise3, rng } from '../../core/random.js';
import { READ, SHOW, fitText } from '../../core/ink.js';
import { css } from '../../core/palette.js';
import { bale, bar, barrel, block, cap, heap, icicles, part, planks, post, rope } from './lib/parts.js';
import { bead, lantern, lights, sign, written } from './lib/lights.js';
import { bunting, pennant } from './lib/canvas.js';

// What the infield is built of. +z is the front, where the visitor looks in from; the chutes stand at the back with the announcer over them.
//
//   fence, chutes, booth, stand, gateway, yard      the parts of the one still mesh        ink(ctx)     what is written on them
//   chuteGate(k)                                    the middle gate, hinged at its left post: a thing that moves
//   hand(k)                                          the hand of the dial          Who is there: rodeo-people.js
//   board(k, I)                                     what comes up behind the sign when somebody has to hold on
const { sin, cos, PI, abs, atan2, hypot } = Math;
export const OVAL = { a: 0.92, b: 0.86 },
  CHUTE = { z: -0.8, back: -1.24, wide: 0.23, high: 0.3 }, //    three of them, the middle one at x = 0
  BOOTH = { floor: 0.5, roof: 0.9, z: -1.31, w: 0.62, d: 0.3 },
  DIAL = { at: [0, 0.575, -1.142], r: 0.062 },
  BARREL = [-0.36, 0.1],
  STAND = { x: -1.02, z: 0.2, long: 0.8, step: 0.115, rise: 0.082, rows: 3 },
  GATE = 1.767, //                                               the way in, as an angle: 0 is the front, a quarter turn is the right
  POLES = [-0.785, 0.785]; //                                    the lights stand here, on the fence
const N = 16,
  WOOD = { kind: 'wood', color: 'cedarwood', grain: 'x' };
/** A place on the fence. */
export const edge = (t, out = 0) => [sin(t) * (OVAL.a + out), cos(t) * (OVAL.b + out)];
/** A post. From the desk it is a stick with three sides. */
const pole = (k, x, z, y0, y1, r, o) =>
  k.d ? post(k, x, z, y0, y1, r, o) : bar(k, [x, y0, z], [x, y1, z], r * 1.15, { sides: 3, kind: 'wood', ...o });
/** Is it inside? Less than 1 is, and by how much. */
export const inside = (x, z) => hypot(x / OVAL.a, z / OVAL.b);

export function ink(ctx) {
  const words = ctx.ink.region('rodeo:words', 640, 256, (c, { w, h }) => {
    c.save();
    c.beginPath();
    c.rect(0, 0, w, h / 2);
    c.clip();
    written('EIGHT SECONDS', { color: 'canvas', ground: 'riverBlue', fill: 0.93 })(c, { w, h: h / 2 });
    c.restore();
    c.save();
    c.translate(0, h / 2);
    written('RODEO', { color: 'oxblood', ground: 'canvas', fill: 0.9 })(c, { w: w * 0.55, h: h / 2 });
    c.restore();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const x = w * (0.55 + 0.15 * (i + 0.5));
      c.fillStyle = css('canvas');
      c.fillRect(x - w * 0.07, h * 0.5, w * 0.14, h * 0.5);
      c.fillStyle = css('leatherDark');
      fitText(c, `${i + 1}`, w * 0.12, h * 0.48, SHOW);
      c.fillText(`${i + 1}`, x, h * 0.765);
    }
  });
  const clock = ctx.ink.region('rodeo:clock', 192, 192, (c, { w }) => {
    const r = w / 2;
    c.translate(r, r);
    c.fillStyle = css('felt');
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fill();
    c.strokeStyle = c.fillStyle = css('ink');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `700 ${r * 0.34}px ${READ}`;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU,
        big = i % 5 === 0;
      c.lineWidth = big ? 5 : 2;
      c.beginPath();
      c.moveTo(sin(a) * r * 0.94, -cos(a) * r * 0.94);
      c.lineTo(sin(a) * r * (big ? 0.82 : 0.88), -cos(a) * r * (big ? 0.82 : 0.88));
      c.stroke();
      if (big) c.fillText(`${i / 5 || 8}`, sin(a) * r * 0.62, -cos(a) * r * 0.62 + 2);
    }
    // the last stretch
    c.strokeStyle = css('ember');
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, 0, r * 0.945, -PI / 2 - TAU / 8, -PI / 2);
    c.stroke();
  });
  const hold = ctx.ink.region('rodeo:hold', 448, 192, (c, { w, h }) => {
    ['PRESS AND HOLD', 'HOLD ON'].forEach((t, i) => {
      c.save();
      c.translate(0, (i * h) / 2);
      c.beginPath();
      c.rect(0, 0, w, h / 2);
      c.clip();
      written(t, { color: 'leatherDark', ground: 'amber', fill: 0.9 })(c, { w, h: h / 2 });
      c.restore();
    });
  });
  return {
    press: part(hold, 0, 0, 1, 0.5),
    hold: part(hold, 0, 0.5, 1, 0.5),
    title: part(words, 0, 0, 1, 0.5),
    rodeo: part(words, 0, 0.5, 0.55, 0.5),
    number: (i) => part(words, 0.55 + 0.15 * i + 0.005, 0.5, 0.14, 0.5),
    clock,
  };
}

export function fence(k, ground) {
  const at = (i) => edge((i / N) * TAU),
    open = new Set([4, 7, 8]); // the way in, and the chutes
  for (let i = 0; i < N; i++) {
    if (i === 8) continue; // behind the middle chute there is no post
    const [x, z] = at(i),
      y = ground(x, z);
    pole(k, x, z, y - 0.02, y + 0.222, 0.0125, { round: true, color: 'weathered' });
    if (k.d === 2) heap(k, x, z, 0.05, 0.05, 0.02, ground, { tris: [10, 3] });
  }
  for (let i = 0; i < N; i++) {
    if (open.has(i)) continue;
    const [ax, az] = at(i),
      [bx, bz] = at((i + 1) % N),
      ay = ground(ax, az),
      by = ground(bx, bz),
      turn = atan2(-(bz - az), bx - ax);
    for (const [y, c] of [
      [0.062, 'cedarwood'],
      [0.127, 'board'],
      [0.192, 'cedarwood'],
    ]) {
      if (!k.d && c === 'board') continue;
      const jig = (noise3(i * 3.3, y * 20) - 0.5) * 0.008;
      if (!k.d) bar(k, [ax, ay + y, az], [bx, by + y, bz], 0.0115, { ...WOOD, color: c });
      else block(k, hypot(bx - ax, bz - az) + 0.02, 0.021, 0.011, { at: [(ax + bx) / 2, (ay + by) / 2 + y + jig, (az + bz) / 2], rot: [0, turn, atan2(by - ay, hypot(bx - ax, bz - az)) + jig * 0.6], ...WOOD, color: c, bevel: 0.003, wob: 0.0012 }); // prettier-ignore
    }
    if (k.d === 2 && noise3(i * 1.7, 5) > 0.42) cap(k, [(ax + bx) / 2, (ay + by) / 2 + 0.202, (az + bz) / 2], hypot(bx - ax, bz - az) * 0.42, 0.007, 0.011, { rot: [0, turn, 0], tris: [12, 3] }); // prettier-ignore
  }
  // flags along the front, low enough not to be in the way
  if (k.d) for (const i of [14, 15, 0, 1]) { const [ax, az] = at(i), [bx, bz] = at((i + 1) % N); bunting(k, [ax, ground(ax, az) + 0.186, az + 0.012], [bx, ground(bx, bz) + 0.186, bz + 0.012], { n: 5, sag: 0.018, size: 0.036, colors: ['amber', 'canvas', 'turquoise', 'canvas'] }); } // prettier-ignore
}

/** A board on a stick with something else on its back. The origin is in the middle of it. */
export function board(k, I) {
  const w = 0.46,
    h = 0.099;
  block(k, w + 0.014, h + 0.014, 0.01, { kind: 'paint', color: 'leatherDark', bevel: 0.003, snow: 0 });
  for (const [ink, a] of [[I.press, 0], [I.hold, PI]]) k.at([0, 0, 0], [0, a, 0], () => k.quad(w, h, { at: [0, 0, 0.0058], kind: 'paint', color: 'amber', ink, snow: 0, glow: 0.05 })); // prettier-ignore
  bar(k, [0, -h / 2, 0], [0, -h / 2 - 0.1, 0], 0.008, { ...WOOD, color: 'board' });
}

/** Bars and a number board. Its hinges are at the origin, it reaches to +x, and it opens toward +z. */
export function chuteGate(k, number) {
  const w = CHUTE.wide - 0.022,
    h = CHUTE.high - 0.03;
  for (const y of k.d ? [0.03, 0.095, 0.16, 0.225, h] : [0.08, h - 0.03])
    block(k, w, k.d ? 0.017 : 0.045, 0.012, { at: [w / 2, y, 0], ...WOOD, color: 'board', bevel: 0.003 });
  if (k.d)
    for (const x of [0.012, w - 0.012])
      block(k, 0.02, h + 0.02, 0.014, { at: [x, h / 2 + 0.012, 0.002], ...WOOD, color: 'cedarwood', grain: 'y', bevel: 0.003 });
  if (k.d) bar(k, [0.02, 0.04, 0.009], [w - 0.02, h - 0.02, 0.009], 0.005, { ...WOOD, color: 'cedarwood' });
  const board = { at: [w / 2, 0.165, 0.014], kind: 'paint', color: 'canvas', ink: number, snow: 0 };
  if (k.d) block(k, 0.066, 0.075, 0.006, { ...board, bevel: 0.0015 });
  else k.quad(0.075, 0.085, board);
  if (k.d) {
    k.tube([[w - 0.02, 0.24, 0.012], [w + 0.012, 0.24, 0.016]], 0.0042, { straight: true, seg: 6, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    for (const y of [0.06, 0.24]) k.cyl(0.006, 0.006, 0.03, { at: [0.002, y, 0], seg: 8, kind: 'metal', color: 'iron', snow: 0 });
  }
}

export function chutes(k, I, ground, { gate = true } = {}) {
  const { z, back, wide, high } = CHUTE,
    y0 = ground(0, z - 0.2),
    X = [-1.5, -0.5, 0.5, 1.5].map((q) => q * wide),
    long = z - back;
  k.at([0, y0, 0], null, () => {
    for (const x of X) {
      for (const [zz, h] of [[z, high + 0.03], [(z + back) / 2, high], [back, high + 0.17]]) if (k.d || zz !== (z + back) / 2) pole(k, x, zz, -0.03, h, 0.0115, { color: 'cedarwood' }); // prettier-ignore
      for (const y of k.d ? [0.04, 0.1, 0.16, 0.22, 0.28] : [0.17])
        block(k, 0.011, k.d ? 0.02 : 0.16, long, { at: [x, y, (z + back) / 2], ...WOOD, color: 'board', grain: 'z', bevel: 0.003 });
    }
    for (const y of k.d ? [0.05, 0.12, 0.19, 0.26] : [0.16])
      block(k, wide * 3, k.d ? 0.024 : 0.2, 0.011, { at: [0, y, back], ...WOOD, color: 'weathered', bevel: 0.003 });
    for (const i of [0, 1, 2]) if (i !== 1 || gate) k.at([X[i] + 0.012, 0, z + 0.004], null, () => chuteGate(k, I.number(i)));
    // straw in the stalls
    k.box(wide * 3 - 0.02, 0.006, long - 0.02, { at: [0, 0.006, (z + back) / 2], bevel: 0, kind: 'hay', color: 'strawDark', snow: 0.2 });
    // the catwalk behind, and a ladder up to it
    const D = 0.17;
    block(k, wide * 3 + 0.06, 0.014, D, { at: [0, high - 0.02, back - D / 2], ...WOOD, color: 'weathered', bevel: 0.003 });
    for (const x of [X[0] - 0.02, X[3] + 0.02]) post(k, x, back - D + 0.01, -0.03, high + 0.16, 0.0095, { color: 'cedarwood' });
    if (k.d) {
      for (const y of [0.07, 0.14]) block(k, wide * 3 + 0.06, 0.014, 0.009, { at: [0, high + y, back - D + 0.01], ...WOOD, bevel: 0.002 });
      const lx = X[3] + 0.035;
      for (const s of [-1, 1]) bar(k, [lx + s * 0.03, -0.01, back + 0.06], [lx + s * 0.03, high + 0.05, back - 0.02], 0.0055, { ...WOOD });
      for (let i = 0; i < 5; i++) bar(k, [lx - 0.03, 0.045 + i * 0.056, back + 0.047 - i * 0.0126], [lx + 0.03, 0.045 + i * 0.056, back + 0.047 - i * 0.0126], 0.0042, { ...WOOD }); // prettier-ignore
    }
    cap(k, [-0.26, high - 0.012, back - 0.09], 0.075, 0.07, 0.014);
  });
}

export function booth(k, I, ground) {
  const { floor, roof, z, w, d } = BOOTH,
    y0 = ground(0, CHUTE.z - 0.2),
    x = w / 2 - 0.014,
    f = z + d / 2,
    paint = { kind: 'paint', color: 'turquoise', grain: 'x' };
  k.at([0, y0, 0], null, () => {
    for (const s of [-1, 1]) for (const zz of [f - 0.014, z - d / 2 + 0.014]) pole(k, s * x, zz, zz > z ? 0.28 : -0.03, roof, 0.0125, { color: 'canvas', kind: 'paint' }); // prettier-ignore
    block(k, w + 0.03, 0.016, d + 0.03, { at: [0, floor, z], ...WOOD, color: 'weathered', bevel: 0.003 });
    // walls to the elbow in front and at the sides, up to the roof behind
    planks(k, {
      at: [0, floor + 0.075, f - 0.006],
      w: w - 0.02,
      h: 0.135,
      t: 0.01,
      n: 4,
      along: 'x',
      color: 'turquoise',
      other: 'riverBlue',
      kind: 'paint',
      seed: 2,
    });
    for (const s of [-1, 1]) planks(k, { at: [s * (w / 2 - 0.006), floor + 0.075, z], rot: [0, PI / 2, 0], w: d - 0.02, h: 0.135, t: 0.01, n: 4, along: 'x', color: 'turquoise', other: 'riverBlue', kind: 'paint', seed: 4 }); // prettier-ignore
    planks(k, {
      at: [0, (floor + roof) / 2, z - d / 2 + 0.006],
      w: w - 0.02,
      h: roof - floor,
      t: 0.01,
      n: 7,
      color: 'cedarwood',
      other: 'board',
      seed: 6,
    });
    block(k, w + 0.02, 0.012, 0.045, { at: [0, floor + 0.15, f + 0.004], ...WOOD, color: 'board', bevel: 0.003 });
    // the dial
    if (k.d)
      k.at([DIAL.at[0], DIAL.at[1], DIAL.at[2]], [PI / 2, 0, 0], () => {
        k.cyl(DIAL.r + 0.007, DIAL.r + 0.007, 0.014, { seg: 30, bevel: 0.003, kind: 'metal', color: 'brass', rough: 0.35, snow: 0 });
      });
    k.at([DIAL.at[0], DIAL.at[1], DIAL.at[2] + 0.0082], null, () =>
      k.quad(DIAL.r * 2, DIAL.r * 2, { kind: 'paint', color: 'brass', metal: 0, ink: I.clock, snow: 0, glow: 0.05 }),
    );
    // roof, with its snow and icicles, and the sign that everybody remembers
    k.at([0, roof + 0.012, z], [-0.1, 0, 0], () => {
      block(k, w + 0.1, 0.016, d + 0.12, { ...WOOD, color: 'weathered', bevel: 0.004 });
      cap(k, [0, 0.008, -0.01], w / 2 + 0.045, d / 2 + 0.05, 0.034, { round: 7 });
    });
    icicles(k, [-w / 2, roof - 0.012, f + 0.045], [w / 2, roof - 0.012, f + 0.045], 13, 0.034, 8);
    sign(k, {
      at: [0, roof + 0.105, f + 0.02],
      rot: [-0.04, 0, 0],
      w: 0.56,
      h: 0.112,
      ink: I.title,
      color: 'riverBlue',
      frame: 'canvas',
      lit: 0.043,
      bulbR: 0.0078,
    });
    for (const s of [-1, 1]) {
      if (k.d) bar(k, [s * 0.2, roof + 0.03, f - 0.04], [s * 0.2, roof + 0.13, f + 0.008], 0.0045, { color: 'iron' });
      pole(k, s * (w / 2 + 0.01), z - d / 2 + 0.03, roof - 0.05, roof + 0.4, 0.0055, { round: true, color: 'canvas', kind: 'paint' });
      pennant(k, [s * (w / 2 + 0.01), roof + 0.37, z - d / 2 + 0.03], {
        rot: [0, 0.35, 0],
        long: 0.2,
        h: 0.07,
        color: s < 0 ? 'amber' : 'turquoise',
      });
    }
    if (k.d) {
      // his microphone, his coffee
      k.tube([[0.035, floor + 0.156, f - 0.01], [0.035, floor + 0.2, f - 0.012], [0.028, floor + 0.222, f - 0.026]], 0.0022, { seg: 5, steps: 6, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
      k.ball(0.0085, { at: [0.027, floor + 0.228, f - 0.029], sub: 2, kind: 'metal', color: 'silver', snow: 0 });
      k.cyl(0.009, 0.0105, 0.022, { at: [-0.075, floor + 0.167, f + 0.004], seg: 12, kind: 'lacquer', color: 'canvas', snow: 0 });
      bunting(k, [-w / 2, floor + 0.146, f + 0.03], [-0.1, floor + 0.146, f + 0.03], {
        n: 4,
        sag: 0.012,
        size: 0.04,
        colors: ['amber', 'canvas'],
      });
      bunting(k, [0.1, floor + 0.146, f + 0.03], [w / 2, floor + 0.146, f + 0.03], {
        n: 4,
        sag: 0.012,
        size: 0.04,
        colors: ['canvas', 'amber'],
      });
      lantern(k, [-w / 2 + 0.05, roof - 0.085, f - 0.02], 0.062);
    }
  });
}

export function stand(k, ground) {
  const { x, z, long, step, rise, rows } = STAND,
    y0 = ground(x - 0.15, z);
  k.at([x, y0, z], null, () => {
    for (let i = 0; i < rows; i++) {
      const X = -step * (i + 0.5),
        y = 0.075 + rise * i;
      block(k, step * 0.72, 0.015, long, { at: [X, y, 0], ...WOOD, color: i % 2 ? 'board' : 'cedarwood', grain: 'z', bevel: 0.003 });
      if (k.d)
        block(k, 0.01, rise * 0.8, long - 0.02, {
          at: [X - step * 0.4, y - 0.03, 0],
          ...WOOD,
          color: 'weathered',
          grain: 'z',
          bevel: 0.002,
        });
    }
    const top = 0.075 + rise * (rows - 1),
      X = -step * rows - 0.012;
    for (const s of [-1, 0, 1]) {
      const zz = s * (long / 2 - 0.02);
      post(k, X, zz, -0.04, top + 0.21, 0.011, { color: 'walnut' });
      if (k.d) bar(k, [-0.01, -0.01, zz], [X, top - 0.01, zz], 0.009, { ...WOOD, color: 'walnut' });
    }
    for (const y of [0.1, 0.19]) block(k, 0.01, 0.022, long, { at: [X, top + y, 0], ...WOOD, color: 'board', grain: 'z', bevel: 0.003 });
    if (k.d)
      bunting(k, [X + 0.012, top + 0.2, -long / 2], [X + 0.012, top + 0.2, long / 2], {
        n: 9,
        sag: 0.02,
        size: 0.045,
        colors: ['turquoise', 'canvas', 'amber', 'canvas'],
      });
    cap(k, [-step * 0.5, 0.082, long / 2 - 0.11], step * 0.3, 0.1, 0.014);
    if (k.d) cap(k, [-step * 1.5, 0.082 + rise, -long / 2 + 0.07], step * 0.3, 0.065, 0.014);
    cap(k, [-step * 2.5, 0.082 + rise * 2, 0.07], step * 0.3, 0.07, 0.016);
    // wool blankets over their knees: whoever sits together shares one
    for (const [row, a, b, color, stripe] of [
      [0, -0.33, -0.08, 'turquoise', 'canvas'],
      [1, -0.04, 0.2, 'amber', 'riverBlue'],
      [1, -0.28, -0.16, 'riverBlue', 'canvas'],
      [2, -0.16, -0.04, 'wine', 'canvas'],
      [2, 0.18, 0.3, 'canvas', 'pineLight'],
    ]) {
      // prettier-ignore
      const y = 0.075 + rise * row,
        px = -step * (row + 0.5);
      const drape = (v0, v1, c) =>
        k.sheet(
          (u, w) => {
            const v = v0 + (v1 - v0) * (1 - w),
              s = v * 0.17,
              flat = Math.min(s, 0.092),
              down = s - flat,
              q = u * 2 - 1;
            return [
              px + 0.026 + flat + 0.012 * sin(down * 20),
              y + 0.052 - down + 0.004 * cos(q * 7 + row) - 0.02 * abs(q) ** 5,
              (a + b) / 2 - (q * (b - a)) / 2,
            ];
          },
          [2, 4, 10][k.d],
          [1, 2, 4][k.d],
          { kind: 'cloth', color: c, two: true, exact: true, snow: 0.1, phase: 0.3 }, // prettier-ignore
        );
      if (!k.d) drape(0, 1, color);
      else for (const [p, q, c] of [[0, 0.62, color], [0.62, 0.7, stripe], [0.7, 0.8, color], [0.8, 0.88, stripe], [0.88, 1, color]]) drape(p, q, c); // prettier-ignore
    }
  });
}

/** The way in from the walk: two posts and a board over the heads of the horses. It faces outward. */
export function gateway(k, I, ground) {
  const [x, z] = edge(GATE),
    turn = atan2(sin(GATE) * OVAL.b, cos(GATE) * OVAL.a),
    y = ground(x, z),
    w = 0.17,
    high = 0.56;
  k.at([x, y, z], [0, turn, 0], () => {
    for (const s of [-1, 1]) {
      pole(k, s * w, 0, -0.03, high, 0.016, { round: true, color: 'cedarwood', wob: 0.002 });
      cap(k, [s * w, high, 0], 0.016, 0.016, 0.014);
      if (k.d) heap(k, s * w, 0, 0.07, 0.06, 0.026, () => 0);
      if (k.d) lantern(k, [s * (w - 0.052), high - 0.2, 0.012], 0.06);
    }
    k.cyl(0.014, 0.013, w * 2 + 0.14, {
      at: [0, high - 0.035, 0],
      rot: [0, 0, PI / 2],
      seg: 11,
      bevel: 0.003,
      kind: 'wood',
      color: 'cedarwood',
      grain: 'y',
    });
    k.at([0, high - 0.115, 0.004], null, () => {
      for (const s of [1, -1])
        k.at([0, 0, 0], [0, s > 0 ? 0 : PI, 0], () =>
          sign(k, { at: [0, 0, 0.006], w: 0.24, h: 0.087, t: 0.01, ink: I.rodeo, color: 'canvas', frame: 'oxblood', lit: 0 }),
        );
      if (k.d) for (const s of [-1, 1]) bar(k, [s * 0.09, 0.045, 0], [s * 0.09, 0.075, 0], 0.002, {});
    });
    // both wings of the gate stand open
    if (k.d) for (const s of [-1, 1]) k.at([s * (w - 0.012), 0, -0.01], [0, s * 1.75, 0], () => { for (const yy of [0.05, 0.11, 0.17]) block(k, 0.14, 0.014, 0.009, { at: [-s * 0.074, yy, 0], ...WOOD, color: 'board', bevel: 0.002 }); for (const xx of [0.006, 0.142]) block(k, 0.013, 0.16, 0.011, { at: [-s * xx, 0.115, 0], ...WOOD, grain: 'y', bevel: 0.002 }); }); // prettier-ignore
  });
}

export function yard(k, ground) {
  const put = (x, z) => [x, ground(x, z) - 0.003, z];
  // straw where hooves have been, thrown rather than swept. The ground itself is yellow here already (land/ground)
  if (k.d === 2) {
    const r = rng('rodeo:straw');
    for (let i = 0; i < 420; i++) {
      const a = r() * TAU,
        q = Math.sqrt(r()) * 0.84,
        thick = noise3(sin(a) * q * 2.4 + 3, cos(a) * q * 2.4, 5);
      if (thick < 0.5) continue;
      const x = sin(a) * q * OVAL.a,
        z = cos(a) * q * OVAL.b;
      if (z < CHUTE.z + 0.03) continue;
      k.cyl(0.0012, 0.0008, r.range(0.022, 0.05), { at: [x, ground(x, z) + 0.004, z], rot: [PI / 2 + r.range(-0.16, 0.16), r() * TAU, 0], seg: 3, open: true, kind: 'straw', color: r() < 0.5 ? 'strawDark' : 'straw', snow: 0 }); // prettier-ignore
    }
  }
  bale(k, put(0.5, -0.66), [0, -0.5, 0], 0.2, 0.09, 0.11, 2);
  bale(k, put(0.62, -0.57), [0, 0.6, 0], 0.2, 0.09, 0.11, 7);
  k.at([0.55, ground(0.55, -0.63) + 0.088, -0.625], [0, 0.05, 0], () => bale(k, [0, 0, 0], null, 0.2, 0.09, 0.11, 4));
  bale(k, put(-0.53, -0.63), [0, 0.45, 0], 0.2, 0.09, 0.11, 9);
  if (k.d) barrel(k, put(-0.41, -0.9), 0.05, 0.13, { color: 'walnut', seed: 2 });
  if (k.d) rope(k, [[-0.41 + 0.052, 0.1 + ground(-0.41, -0.9), -0.88], [-0.36, 0.05 + ground(-0.36, -0.86), -0.86], [-0.33, 0.012 + ground(-0.33, -0.83), -0.82]], 0.004); // prettier-ignore
  // the clown's barrel: open above, painted by himself
  const [bx, bz] = BARREL;
  k.at(put(bx, bz), [0.03, 0.4, 0.02], () => {
    const R = (t) => 0.066 * (0.88 + 0.5 * t * (1 - t)),
      bands = [[0, 0.2, 'riverBlue'], [0.2, 0.36, 'canvas'], [0.36, 0.64, 'ember'], [0.64, 0.8, 'canvas'], [0.8, 1, 'riverBlue']]; // prettier-ignore
    for (const [a, b, c] of bands)
      k.cyl(R(a), R(b), (b - a) * 0.155, {
        at: [0, ((a + b) / 2) * 0.155, 0],
        seg: 20,
        open: true,
        kind: 'paint',
        color: c,
        snow: 0.2,
        rough: 0.5,
      });
    if (k.d) k.lathe([[R(1), 0.155], [R(1) - 0.004, 0.158], [R(1) - 0.009, 0.154], [R(1) - 0.012, 0.1], [0, 0.1]], { seg: 20, kind: 'paint', color: 'walnut', snow: 0 }); // prettier-ignore
    if (k.d) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.at([sin(a) * (R(0.5) + 0.0006), 0.0775, cos(a) * (R(0.5) + 0.0006)], [0, a, 0], () => k.extrude(Array.from({ length: 10 }, (_, j) => { const e = (j / 10) * TAU, r = j % 2 ? 0.0062 : 0.0145; return [-sin(e) * r, cos(e) * r]; }), 0.0018, { kind: 'paint', color: 'canvas', snow: 0 })); } // prettier-ignore
  });
  // two poles with the evening lights, strung to the booth
  const y1 = ground(0, CHUTE.z - 0.2) + BOOTH.roof;
  for (const t of POLES) {
    const [x, z] = edge(t, 0.015),
      y = ground(x, z),
      s = Math.sign(x);
    pole(k, x, z, y - 0.03, y + 0.86, 0.0115, { round: true, color: 'weathered' });
    k.at([x, y + 0.85, z], [0, atan2(-x, -z), 0], () => {
      if (k.d) block(k, 0.12, 0.012, 0.012, { ...WOOD, color: 'weathered', bevel: 0.002 });
      for (const e of [-1, 1])
        k.at([e * 0.043, -0.014, 0.014], [-0.55, 0, 0], () => {
          if (!k.d) return void bead(k, [0, 0, 0], 0.026);
          k.lathe([[0.029, -0.011], [0.0255, 0.001], [0.0115, 0.013], [0.0085, 0.02], [0.0001, 0.022]], { seg: 14, kind: 'metal', color: 'pine', snow: 0.5 }); // prettier-ignore
          k.ball(0.0145, { at: [0, -0.006, 0], sub: 1, kind: 'neon', color: 'lantern', snow: 0 });
        });
    });
    lights(k, [x, y + 0.83, z], [s * 0.3, y1 - 0.01, BOOTH.z + 0.18], { n: k.d ? 12 : 5, sag: 0.1, r: 0.0095, colors: ['lantern'] });
  }
}
export const CLOWN = {
  seed: 7,
  as: 'western',
  hat: 'cowboy',
  hatColor: 'pineLight',
  top: 'shirt',
  topColor: 'amber',
  scarf: 'riverBlue',
  locks: 'curls',
  beard: '',
  glasses: false,
};
/** What makes a clown of him: a nose, a painted smile, and braces that hold up more trousers than there are. */
export const CLOWNERY = {
  head(k, b) {
    k.ball(0.0104, { at: [0, 0.3685, 0.0372], sub: k.d === 2 ? 3 : 1, kind: 'lacquer', color: 'signal', snow: 0, ...b });
    k.ball(0.0165, {
      at: [0, 0.3562, 0.0215],
      scale: [1.1, 0.62, 0.72],
      sub: k.d === 2 ? 3 : 1,
      kind: 'skin',
      color: 'felt',
      snow: 0,
      ...b,
    });
    if (k.d < 2) return;
    k.tube([-1, -0.5, 0, 0.5, 1].map((u) => [u * 0.0118, 0.3548 + 0.005 * u * u, 0.0338 - 0.0045 * u * u]), 0.0018, { seg: 6, steps: 10, kind: 'skin', color: 'oxblood', snow: 0, ...b }); // prettier-ignore
    for (const s of [-1, 1])
      k.ball(0.0062, { at: [s * 0.0127, 0.3795, 0.0282], scale: [0.95, 1.5, 0.5], sub: 2, kind: 'skin', color: 'felt', snow: 0, ...b });
  },
  chest(k, b) {
    for (const s of [-1, 1])
      k.tube([[s * 0.026, 0.19, 0.0395], [s * 0.0255, 0.24, 0.0385], [s * 0.0245, 0.29, 0.0375], [s * 0.023, 0.322, 0.021], [s * 0.021, 0.326, -0.012], [s * 0.018, 0.29, -0.0385], [s * 0.012, 0.2, -0.0395]], 0.0044, { seg: 6, steps: k.d === 2 ? 22 : 10, kind: 'cloth', color: 'riverBlue', snow: 0, ...b }); // prettier-ignore
  },
};
export const hand = (k) => {
  // the hand of the dial. Its hub is the origin, it points up
  k.extrude([[-0.0045, -0.012], [0.0045, -0.012], [0.0024, 0.045], [0, 0.052], [-0.0024, 0.045]], 0.0022, { at: [0, 0, 0.0035], kind: 'metal', color: 'ember', rough: 0.4, snow: 0 }); // prettier-ignore
  k.cyl(0.0055, 0.0055, 0.005, { at: [0, 0, 0.0035], rot: [PI / 2, 0, 0], seg: 12, kind: 'metal', color: 'iron', snow: 0 });
};
