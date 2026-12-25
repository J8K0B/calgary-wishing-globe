// Musicians: what they play, and how. Measures of the street (a grown person is 0.42 tall). Instruments hang on a joint, so they belong into `carry`; what stands on
// the ground (a kit of drums, a piano, a microphone) is drawn into the still things.
//
//   { ...look, carry: guitar({ kind: 'electric', color: 'signal' }) }   move: strum       t: beats, o: { chord: 0..1, hard: 0..1, sit: height of the stool }
//   guitar({...}).chest(k, { strap: false })                                               one that stands about
//   { carry: fiddle() }   move: bow            { carry: sticks() }   move: drum        { }   move: croon (a microphone on its stand) or belt (in the hand, with mic())
//
// All of them take beats for seconds: the same number that goes into h.own.uBeat.
import { MOVES } from '../../../people/moves.js';
import { arm, crouch, leg, reach } from './moves.js';

const { sin, cos, max, abs, PI, floor } = Math,
  TAU = PI * 2;
const mixed = (a, b, t) => a + (b - a) * t;

// ---- guitars ---------------------------------------------------------------------------------------
const BODY = [-0.012, 0.226, 0.058], // the middle of the body, before the belt
  LEAN = 0.42, //                       how steeply the neck climbs
  NECK = [cos(LEAN), sin(LEAN)];
/** The outline of a body: waist, two bouts. w: how long, h: how wide. */
const shape = (w, h, cut) =>
  Array.from({ length: 22 }, (_, i) => {
    const a = (i / 22) * TAU,
      x = cos(a),
      y = sin(a),
      waist = 1 - 0.2 * Math.exp(-((x - 0.12) ** 2) * 9) - 0.12 * max(0, x),
      horn = cut && x > 0.25 ? 1 + 0.18 * abs(y) : 1;
    return [x * w * 0.5 * (cut && x > 0.5 ? 0.86 : 1), y * h * 0.5 * waist * horn];
  });
const FRET = 0.112;
export function guitar({ kind = 'acoustic', color = 'board', dark = 'walnut' } = {}) {
  const loud = kind !== 'acoustic',
    bass = kind === 'bass',
    w = loud ? 0.092 : 0.104,
    h = loud ? 0.066 : 0.078,
    d = loud ? 0.012 : 0.024,
    long = bass ? 0.15 : 0.128;
  return {
    chest(k, b) {
      const n = k.d,
        wood = { kind: loud ? 'skin' : 'wood', color, rough: loud ? 0.25 : 0.4, snow: 0, ...b },
        at = (x, z) => [BODY[0] + NECK[0] * x, BODY[1] + NECK[1] * x, BODY[2] + z];
      if (!n) {
        k.box(w, h * 0.9, d, { at: at(0, 0), rot: [0, 0, LEAN], ...wood });
        k.box(long, 0.012, 0.008, { at: at(w / 2 + long / 2 - 0.01, 0.002), rot: [0, 0, LEAN], ...wood, color: dark });
        return;
      }
      k.extrude(shape(w, h, loud), d, { at: at(0, 0), rot: [0, 0, LEAN], bevel: n === 2 ? 0.0024 : 0, smooth: true, ...wood });
      const metal = { kind: 'metal', color: 'silver', snow: 0, ...b };
      if (loud) for (const x of [-0.012, 0.006]) k.box(0.007, 0.022, 0.003, { at: at(x, d / 2 + 0.001), rot: [0, 0, LEAN], ...metal });
      else
        k.cyl(0.0125, 0.0125, 0.0012, {
          at: at(0.014, d / 2 + 0.0004),
          rot: [PI / 2, 0, 0],
          seg: 16,
          kind: 'wood',
          color: 'ink',
          snow: 0,
          ...b,
        });
      k.box(0.008, 0.026, 0.003, { at: at(-0.03, d / 2 + 0.001), rot: [0, 0, LEAN], ...wood, color: dark });
      const neck = { kind: 'wood', color: dark, snow: 0, ...b };
      k.box(long, 0.0098, 0.0062, { at: at(w * 0.4 + long / 2 - 0.004, d / 2 - 0.002), rot: [0, 0, LEAN], ...neck });
      k.box(0.028, 0.0165, 0.0056, { at: at(w * 0.4 + long + 0.008, d / 2 - 0.003), rot: [0, 0, LEAN], ...wood });
      if (n === 2) {
        for (const s of [-1, 1])
          for (let i = 0; i < 3; i++) {
            const [x, y, z] = at(w * 0.4 + long + i * 0.008, d / 2 - 0.003);
            k.ball(0.0026, { at: [x - NECK[1] * s * 0.0105, y + NECK[0] * s * 0.0105, z], sub: 1, ...metal });
          }
        k.box(long + 0.05, 0.0042, 0.0006, { at: at(w * 0.4 + long / 2 - 0.028, d / 2 + 0.0024), rot: [0, 0, LEAN], ...metal });
      }
      if (b.strap === false) return;
      // the strap, over the left shoulder
      k.tube([[BODY[0] - NECK[0] * w * 0.5, BODY[1] - NECK[1] * w * 0.5, 0.05], [-0.012, 0.27, 0.0455], [0.024, 0.325, 0.02], [0.034, 0.325, -0.014], [0.014, 0.276, -0.044], [-0.032, 0.226, -0.036]], 0.0042, { steps: 14, seg: 5, kind: 'leather', color: 'ink', snow: 0, ...b }); // prettier-ignore
    },
  };
}
/** Beats, not seconds. o.chord moves the left hand, o.hard is how much of the body plays. */
export function strum(b, t = 0, o = {}) {
  const { hard = 0.7, seed = 0, chord, sit = 0 } = o,
    a = (t + 0.06 * sin(seed * 40)) * PI,
    c = chord ?? 0.5 + 0.5 * sin(floor(t / 4) * 2.4 + seed * 9),
    u = sin(a * 2),
    n = 0.5 - 0.5 * cos(a * 2);
  if (sit) MOVES.sit(b, t * 0.5, { seed, h: sit });
  else {
    b.hips.x = 0.008 * sin(a) * hard;
    b.hips.rz = 0.05 * sin(a) * hard;
    leg(b, 'L', 0.16, 0.14 + 0.18 * n * hard, 0.12);
    leg(b, 'R', -0.06, 0.08, 0.12);
    b.hips.y = -0.004 - 0.005 * n * hard;
    b.hips.ry = -0.2;
  }
  b.chest.rx = 0.06 + 0.1 * n * hard;
  b.chest.ry = 0.08 * sin(a * 0.5) * hard;
  b.head.rx = 0.12 + 0.2 * n * hard;
  b.head.ry = 0.3 * sin(t * 0.21 + seed * 9);
  const f = mixed(FRET - 0.028, FRET + 0.028, c);
  reach(b, 'L', BODY[0] + NECK[0] * f + 0.004, BODY[1] + NECK[1] * f - 0.006, BODY[2] + 0.004, { chest: true, out: 1, down: 1, back: 0.1 });
  reach(b, 'R', BODY[0] - 0.004 + 0.004 * u, BODY[1] + 0.004 + 0.021 * u * (0.5 + 0.5 * hard), BODY[2] + 0.023, {
    chest: true,
    out: 1,
    down: 0.7,
    back: 0.2,
  });
}

// ---- a fiddle --------------------------------------------------------------------------------------
export function fiddle({ color = 'cedarwood' } = {}) {
  return {
    chest(k, b) {
      const wood = { kind: 'wood', color, rough: 0.35, snow: 0, ...b };
      k.at([0.03, 0.327, 0.052], [0.1, 0.62, 0.05], () => {
        k.at([0, 0, 0], [-PI / 2, 0, 0], () => k.extrude(shape(0.046, 0.03, false).map(([x, y]) => [y, -x]), 0.009, { smooth: true, bevel: k.d === 2 ? 0.0015 : 0, ...wood })); // prettier-ignore
        k.box(0.005, 0.0045, 0.046, { at: [0, 0.004, 0.04], ...wood, color: 'ink' });
        if (k.d) k.ball(0.004, { at: [0, 0.004, 0.064], sub: 1, ...wood });
      });
    },
    foreR(k, b) {
      // the bow lies across the strings
      k.tube([[-0.066, 0.178, 0.006], [0.036, 0.156, 0.024]], 0.0019, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'walnut', snow: 0, ...b }); // prettier-ignore
    },
  };
}
export function bow(b, t = 0, o = {}) {
  const { hard = 0.7, seed = 0 } = o,
    a = t * PI,
    s = sin(a * 2);
  b.hips.x = 0.009 * sin(a) * hard;
  leg(b, 'L', 0.1, 0.1 + 0.16 * max(0, sin(a)) * hard, 0.09);
  leg(b, 'R', 0, 0.1 + 0.16 * max(0, -sin(a)) * hard, 0.09);
  b.hips.y = -0.004;
  b.chest.rx = 0.05 + 0.05 * sin(a) * hard;
  b.chest.rz = -0.05 * sin(a * 0.5) * hard;
  b.head.rz = 0.26;
  b.head.ry = 0.4;
  b.head.rx = 0.1;
  reach(b, 'L', 0.066, 0.326, 0.1, { chest: true, out: 0.6, down: 1, back: -0.2 });
  arm(b, 'R', 0.62 + 0.16 * s, 0.95 + 0.12 * s, 1.35 - 0.42 * s, -0.25 + seed * 0);
}

// ---- a voice ---------------------------------------------------------------------------------------
/** The microphone in the right hand. */
export const mic = () => ({
  foreR(k, b) {
    k.cyl(0.0044, 0.0062, 0.032, {
      at: [-0.066, 0.182, 0.016],
      rot: [PI / 2 - 0.35, 0, 0],
      seg: 9,
      kind: 'metal',
      color: 'iron',
      snow: 0,
      ...b,
    });
    k.ball(0.0082, { at: [-0.066, 0.176, 0.035], sub: 1, kind: 'metal', color: 'silver', rough: 0.5, snow: 0, ...b });
  },
});
/** One hand at the microphone, the other in the air, and the whole body sings. */
export function belt(b, t = 0, o = {}) {
  const { hard = 0.8, seed = 0 } = o,
    a = t * PI,
    long = 0.5 + 0.5 * sin(t * 0.39 + seed * 5), // a held note
    n = 0.5 - 0.5 * cos(a * 2);
  b.hips.x = 0.012 * sin(a) * hard;
  b.hips.rz = 0.07 * sin(a) * hard;
  leg(b, 'L', 0.12 + 0.1 * long, 0.1 + 0.2 * max(0, sin(a)) * hard, 0.12);
  leg(b, 'R', -0.08, 0.1 + 0.2 * max(0, -sin(a)) * hard, 0.12);
  b.hips.y = -0.005 - 0.004 * n;
  b.chest.rx = mixed(0.14, -0.2, long);
  b.chest.ry = 0.25 * sin(t * 0.27);
  b.head.rx = mixed(0.05, -0.3, long);
  b.head.ry = 0.3 * sin(t * 0.31 + 1);
  reach(b, 'R', -0.012, 0.333, 0.088, { out: 1, down: 0.8, back: 0 });
  arm(b, 'L', mixed(0.5, 2.1, long), 0.55 + 0.3 * sin(a * 0.5), 0.35 + 0.25 * n);
}
/** Quietly, at a microphone on its stand. */
export function croon(b, t = 0, o = {}) {
  MOVES.stand(b, t, o);
  b.chest.rx = 0.08 + 0.03 * sin(t * 1.1);
  b.head.rx = -0.05 + 0.06 * sin(t * 0.8);
  b.head.rz = 0.1 * sin(t * 0.6);
}

// ---- drums -----------------------------------------------------------------------------------------
/** In the frame of the drummer, who sits at 0, 0 on a stool 0.1 high and looks along +z. */
const SNARE = [0.03, 0.118, 0.115],
  HAT = [0.105, 0.15, 0.1],
  TOM = [-0.035, 0.158, 0.155],
  FLOOR_TOM = [-0.115, 0.112, 0.085],
  RIDE = [-0.125, 0.2, 0.14],
  CRASH = [0.11, 0.225, 0.165];
export function drums(k, { color = 'signal', ink = null } = {}) {
  const shell = { kind: 'skin', color, rough: 0.28, snow: 0 },
    skin = { kind: 'skin', color: 'felt', rough: 0.6, snow: 0 },
    chrome = { kind: 'metal', color: 'silver', snow: 0 },
    brass = { kind: 'metal', color: 'goldLeaf', rough: 0.25, snow: 0 };
  const drum = (x, y, z, r, h, rot = [0, 0, 0]) => {
    k.at([x, y, z], rot, () => {
      k.cyl(r, r, h, { at: [0, -h / 2, 0], seg: 20, open: true, ...shell });
      k.cyl(r * 1.02, r * 1.02, 0.004, { at: [0, 0, 0], seg: 20, ...skin });
      if (k.d) k.cyl(r * 1.05, r * 1.05, 0.0055, { at: [0, -0.0035, 0], seg: 20, open: true, ...chrome });
    });
  };
  const leg3 = (x, y, z, r) => {
    if (k.d) for (let i = 0; i < 3; i++) k.tube([[x, y, z], [x + sin((i / 3) * TAU) * r, 0, z + cos((i / 3) * TAU) * r]], 0.0024, { straight: true, steps: 1, seg: 5, caps: false, ...chrome }); // prettier-ignore
  };
  // the big one lies on its side and shows its face
  k.at([0, 0.068, 0.2], [PI / 2, 0, 0], () => {
    k.cyl(0.066, 0.066, 0.075, { seg: 26, open: true, ...shell });
    k.cyl(0.0655, 0.0655, 0.003, { at: [0, 0.037, 0], seg: 26, ...skin });
    if (k.d) for (const y of [-0.035, 0.035]) k.cyl(0.0695, 0.0695, 0.006, { at: [0, y, 0], seg: 26, open: true, ...shell, color: 'ink' });
  });
  if (ink) k.quad(0.09, 0.09, { at: [0, 0.068, 0.2398], ...skin, ink });
  drum(...SNARE, 0.036, 0.022);
  drum(...TOM, 0.032, 0.036, [0.3, 0, 0]);
  drum(0.045, 0.162, 0.17, 0.029, 0.034, [0.3, 0, 0]);
  drum(...FLOOR_TOM, 0.042, 0.06);
  leg3(SNARE[0], SNARE[1] - 0.02, SNARE[2], 0.035);
  leg3(FLOOR_TOM[0], 0.06, FLOOR_TOM[2], 0.05);
  const plate = (x, y, z, r, tip = 0.12) => {
    k.lathe([[r, 0], [r * 0.3, 0.004], [r * 0.16, 0.009], [0, 0.0095]], { at: [x, y, z], rot: [tip, 0, x > 0 ? 0.1 : -0.1], seg: 22, two: true, ...brass }); // prettier-ignore
    k.cyl(0.0024, 0.0024, y, { at: [x, y / 2, z], seg: 5, ...chrome });
    leg3(x, 0.03, z, 0.035);
  };
  plate(HAT[0], HAT[1], HAT[2], 0.034, 0);
  if (k.d) k.lathe([[0, 0], [0.034, 0.004]], { at: [HAT[0], HAT[1] - 0.007, HAT[2]], seg: 22, ...brass }); // prettier-ignore
  plate(...RIDE, 0.05);
  plate(...CRASH, 0.044);
  k.cyl(0.03, 0.03, 0.012, { at: [0, 0.094, 0], seg: 14, kind: 'leather', color: 'ink', snow: 0 });
  leg3(0, 0.09, 0, 0.035);
}
export const sticks = () => ({
  foreL: (k, b) => k.tube([[0.066, 0.18, 0.004], [0.052, 0.166, 0.078]], 0.0022, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'board', snow: 0, ...b }), // prettier-ignore
  foreR: (k, b) => k.tube([[-0.066, 0.18, 0.004], [-0.052, 0.166, 0.078]], 0.0022, { straight: true, steps: 1, seg: 5, kind: 'wood', color: 'board', snow: 0, ...b }), // prettier-ignore
});
/** Hat, snare, hat, tom: the right hand keeps the eighths, the left one the back beat, and every eighth bar it goes round. */
export function drum(b, t = 0, o = {}) {
  const { hard = 0.8, seed = 0 } = o,
    fill = t % 32 > 30;
  MOVES.sit(b, t * 0.4, { seed, h: 0.1 });
  leg(b, 'L', 1.25, 1.1, 0.34);
  leg(b, 'R', 1.2 + 0.08 * max(0, cos(t * PI)), 1.05, 0.3);
  const beat = (x) => abs(cos(x * PI)) ** 5, //         1 when the stick is down
    e = fill ? t * 4 : t * 2,
    r = 1 - beat(e),
    l = 1 - beat(fill ? e + 0.5 : t / 2 + 0.5),
    round = fill ? floor((t % 2) * 2) : 0,
    A = fill ? [SNARE, TOM, TOM, FLOOR_TOM][round] : floor(t / 16) % 2 ? RIDE : HAT,
    B = fill ? [SNARE, TOM, FLOOR_TOM, FLOOR_TOM][round] : SNARE;
  b.chest.rx = 0.14 + 0.07 * (1 - r) * hard;
  b.chest.ry = 0.12 * sin(t * PI * 0.5) - (A === RIDE ? 0.15 : 0);
  b.head.rx = 0.1 + 0.16 * (0.5 - 0.5 * cos(t * TAU)) * hard;
  b.head.ry = 0.3 * sin(t * 0.17);
  // the tip of the stick is where the drum is: the hand stays some way behind it
  const go = (side, [x, y, z], up) =>
    reach(b, side, x * 0.72, y + 0.045 + 0.05 * up * (0.5 + hard), z - 0.055, { out: 1, down: 0.7, back: 0.2 });
  go('R', A, r);
  go('L', B, l);
}

// ---- what stands there -----------------------------------------------------------------------------
/** A microphone on a stand, at mouth height or lower. */
export function stand(k, { h = 0.335, boom = 0, guitar: low = false } = {}) {
  const iron = { kind: 'metal', color: 'iron', snow: 0 };
  k.cyl(0.032, 0.034, 0.006, { at: [0, 0.003, 0], seg: 16, ...iron });
  k.cyl(0.0028, 0.0028, h, { at: [0, h / 2, 0], seg: 6, ...iron });
  if (boom) k.tube([[0, h, 0], [0, h + 0.015, -boom]], 0.0026, { straight: true, steps: 1, seg: 5, ...iron }); // prettier-ignore
  k.ball(0.0085, { at: [0, h + 0.012 + (boom ? 0.006 : 0), -boom - 0.004], sub: 1, kind: 'metal', color: 'silver', rough: 0.5, snow: 0 });
  if (low) k.ball(0.007, { at: [0, 0.2, -0.04], sub: 1, kind: 'metal', color: 'silver', rough: 0.5, snow: 0 });
}
/** An amplifier with its cloth front. */
export function amp(k, { w = 0.15, h = 0.13, color = 'ink', cloth = 'canvasDark' } = {}) {
  k.box(w, h, 0.075, { at: [0, h / 2, 0], bevel: 0.006, kind: 'leather', color, snow: 0 });
  k.box(w * 0.88, h * 0.66, 0.004, { at: [0, h * 0.42, 0.037], kind: 'cloth', color: cloth, snow: 0 });
  if (!k.d) return;
  k.box(w * 0.88, h * 0.16, 0.004, { at: [0, h * 0.86, 0.037], kind: 'metal', color: 'silver', snow: 0 });
  for (let i = 0; i < 5; i++)
    k.cyl(0.004, 0.004, 0.004, {
      at: [(i - 2) * w * 0.15, h * 0.86, 0.041],
      rot: [PI / 2, 0, 0],
      seg: 7,
      kind: 'skin',
      color: 'ink',
      snow: 0,
    });
  k.ball(0.003, { at: [w * 0.38, h * 0.86, 0.041], sub: 1, kind: 'neon', color: 'neonRed', snow: 0 });
}
/** An upright piano; whoever plays it sits at 0, 0 and looks along +z. */
export function piano(k, { color = 'walnut', open = true } = {}) {
  const wood = { kind: 'lacquer', color, rough: 0.35, snow: 0 };
  k.at([0, 0, 0.17], null, () => {
    k.box(0.42, 0.3, 0.09, { at: [0, 0.15, 0.03], bevel: 0.006, ...wood });
    k.box(0.44, 0.014, 0.115, { at: [0, 0.306, 0.025], bevel: 0.004, ...wood });
    k.box(0.42, 0.024, 0.07, { at: [0, 0.158, -0.045], bevel: 0.004, ...wood });
    k.box(0.36, 0.006, 0.042, { at: [0, 0.1725, -0.052], kind: 'skin', color: 'felt', rough: 0.3, snow: 0, bevel: 0 });
    for (const s of [-1, 1]) {
      k.box(0.026, 0.05, 0.075, { at: [s * 0.196, 0.18, -0.045], bevel: 0.006, ...wood });
      k.box(0.024, 0.15, 0.03, { at: [s * 0.19, 0.075, -0.055], bevel: 0.006, ...wood });
    }
    if (!k.d) return;
    for (let i = 0; i < 25; i++) if (![2, 6].includes(i % 7)) k.box(0.0066, 0.006, 0.025, { at: [-0.166 + i * 0.0138, 0.177, -0.043], kind: 'skin', color: 'ink', snow: 0, bevel: 0 }); // prettier-ignore
    if (k.d === 2) for (let i = 1; i < 26; i++) k.box(0.0008, 0.0066, 0.042, { at: [-0.18 + i * 0.0138, 0.1724, -0.052], kind: 'skin', color: 'slate', snow: 0, bevel: 0 }); // prettier-ignore
    if (open) k.box(0.13, 0.085, 0.004, { at: [0, 0.226, -0.022], rot: [0.18, 0, 0], kind: 'paper', color: 'paper', snow: 0 });
    for (const s of [-1, 1])
      k.cyl(0.0055, 0.0055, 0.006, { at: [s * 0.022, 0.012, -0.022], rot: [PI / 2, 0, 0], seg: 8, kind: 'metal', color: 'brass', snow: 0 });
  });
}
/** Both hands walk over the keys. */
export function play(b, t = 0, o = {}) {
  const { h = 0.105, hard = 0.5, seed = 0 } = o,
    a = t * PI;
  MOVES.sit(b, t * 0.5, { seed, h });
  b.chest.rx = 0.14 + 0.05 * sin(a * 0.25) * (0.4 + hard);
  b.chest.rz = 0.05 * sin(a * 0.25 + 1);
  b.head.rx = 0.16 + 0.1 * sin(a * 0.5) * hard;
  b.head.ry = 0.25 * sin(t * 0.13);
  const x = 0.075 + 0.03 * sin(t * 0.37),
    y = 0.196;
  reach(b, 'L', x + 0.012 * sin(a), y + 0.008 * max(0, sin(a * 2)), 0.115, { out: 0.9, down: 1, back: 0.4 });
  reach(b, 'R', -0.05 - 0.05 * sin(t * 0.29 + 2) + 0.012 * cos(a), y + 0.008 * max(0, -sin(a * 2)), 0.115, {
    out: 0.9,
    down: 1,
    back: 0.4,
  });
}
export { crouch };
