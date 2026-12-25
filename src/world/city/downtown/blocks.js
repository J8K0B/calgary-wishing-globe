// What stood here before the glass, and what lies between the towers: City Hall with its clock, brick blocks with a tank on the roof,
// a house with a rink on top, and the glass bridges one crosses downtown by without a coat. Fronts (+z) look at the Dome.
import { mixColor } from '../../../core/kit.js';
import { HAND, SHOW } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU } from '../../../core/random.js';
import { lookOf } from '../../people/looks.js';
import { small } from '../tower/shape.js';
import { arched, block, dial, hip, rect, spire } from '../lib/block.js';

const { sin, cos, PI, hypot, atan2 } = Math;
const SAND = mixColor('sandstone', 'canvasDark', 0.25),
  stone = (color, o) => ({ kind: 'concrete', color, aux: 1, ...o }),
  lit = (o) => ({ kind: 'window', color: 'window', snow: 0, ...o }),
  dark = (o) => ({ kind: 'lacquer', color: 'slate', rough: 0.15, snow: 0, ...o });

/** A window: a pane, and near by a cross and a sill. Some have nobody at home. */
function pane(k, x, y, z, w, h, { ry = 0, on = true, sill = 'limestone', round = false } = {}) {
  const { d } = k;
  k.at([x, y, z], [0, ry, 0], () => {
    if (round && d === 2) k.extrude(arched(w, h, 8), 0.006, { ...(on ? lit() : dark()) });
    else k.quad(w, h, { at: [0, h / 2, 0.0025], ...(on ? lit() : dark()) });
    if (d < 2) return;
    k.box(w + 0.02, 0.011, 0.016, { at: [0, -0.005, 0.004], bevel: 0.002, ...stone(sill) });
    k.box(0.004, h, 0.005, { at: [0, h / 2, 0.005], kind: 'paint', color: 'canvas', snow: 0 });
    k.box(w, 0.004, 0.005, { at: [0, h * 0.52, 0.005], kind: 'paint', color: 'canvas', snow: 0.4 });
  });
}

/** Somebody who looks out of a window: as much of them as one sees from the street. */
function bust(k, seed, mood) {
  const look = lookOf(seed, 'plain', { hat: '' }),
    top = { kind: 'cloth', color: look.topColor, snow: 0 };
  k.lathe([[0.0225, 0], [0.0245, 0.014], [0.021, 0.032], [0.008, 0.042], [0.0055, 0.05]], { scale: [1, 1, 0.34], seg: 16, crease: 3, ...top }); // prettier-ignore
  k.ball(0.0135, { at: [0, 0.0595, 0], scale: [0.88, 1.06, 0.42], sub: 3, kind: 'skin', color: look.skin, snow: 0 });
  k.ball(0.0148, { at: [0, 0.0645, -0.0012], scale: [0.92, 0.86, 0.42], sub: 3, kind: 'cloth', color: look.hair, snow: 0 });
  if (mood < 0.25) {
    // waves
    k.tube([[0.02, 0.033, 0.003], [0.033, 0.044, 0.004], [0.031, 0.07, 0.004]], 0.0052, { seg: 6, steps: 8, ...top }); // prettier-ignore
    k.ball(0.0062, { at: [0.0305, 0.0755, 0.004], sub: 2, kind: 'skin', color: look.skin, snow: 0 });
  } else if (mood < 0.45) k.cyl(0.0045, 0.0042, 0.012, { at: [0.012, 0.028, 0.0095], seg: 10, kind: 'skin', color: 'signal', snow: 0 }); // holds a mug
}

// ---- City Hall ------------------------------------------------------------------------------------------------------------------
/** The face of the clock. What it shows is painted by downtown.piece.js, every minute. */
export const CLOCK = 'cityhall-clock';
export function paintClock(c, w, hours) {
  const m = w / 2,
    hand = (a, l, b) => {
      c.beginPath();
      c.lineWidth = b;
      c.moveTo(m - Math.sin(a) * l * 0.2, m + Math.cos(a) * l * 0.2);
      c.lineTo(m + Math.sin(a) * l, m - Math.cos(a) * l);
      c.stroke();
    };
  c.strokeStyle = c.fillStyle = css('ink');
  c.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU,
      r = i % 3 ? 0.79 : 0.72;
    c.beginPath();
    c.lineWidth = w * (i % 3 ? 0.024 : 0.046);
    c.moveTo(m + Math.sin(a) * m * r, m - Math.cos(a) * m * r);
    c.lineTo(m + Math.sin(a) * m * 0.88, m - Math.cos(a) * m * 0.88);
    c.stroke();
  }
  hand(((hours % 12) / 12) * TAU, m * 0.46, w * 0.062);
  hand((hours % 1) * TAU, m * 0.7, w * 0.04);
  c.beginPath();
  c.arc(m, m, w * 0.045, 0, TAU);
  c.fill();
}

export function cityHall(k, ctx) {
  const { d } = k,
    W = 0.74,
    D = 0.36,
    H = 0.5,
    S = stone(SAND),
    trim = stone(mixColor('sandstone', 'canvas', 0.5)),
    red = { kind: 'lacquer', color: 'barn', snow: 0.9 };
  if (d) k.box(W + 0.03, 0.09, D + 0.03, { at: [0, -0.04, 0], base: true, bevel: 0.006, ...stone('limestone') });
  k.box(W, H + 0.03, D, { at: [0, -0.03, 0], base: true, bevel: 0.006, ...S });
  if (d) {
    k.box(W + 0.018, 0.014, D + 0.018, { at: [0, 0.262, 0], bevel: 0.003, ...trim });
    k.box(W + 0.045, 0.026, D + 0.045, { at: [0, H, 0], bevel: 0.006, ...trim });
  }
  hip(k, W + 0.06, D + 0.06, H + 0.012, 0.17, red);
  // two gables look out of the roof
  for (const s of [-1, 1])
    k.extrude([[-0.075, 0], [0.075, 0], [0.075, 0.07], [0, 0.15], [-0.075, 0.07]], 0.12, { at: [s * 0.27, H, D / 2 - 0.052], bevel: 0.004, ...S }); // prettier-ignore
  const r = k.rng;
  for (const s of [-1, 1]) {
    for (const x of [0.15, 0.235, 0.32]) {
      pane(k, s * x, 0.09, D / 2, 0.052, 0.13, { on: r() < 0.8 });
      pane(k, s * x, 0.3, D / 2, 0.052, 0.155, { on: r() < 0.75, round: true });
      if (d) for (const y of [0.09, 0.3]) pane(k, s * x, y, -D / 2, 0.052, 0.13, { ry: PI, on: r() < 0.6 });
    }
    if (d) for (const z of [-0.09, 0.01, 0.11]) for (const y of [0.09, 0.3]) pane(k, (s * W) / 2, y, z, 0.052, 0.13, { ry: (s * PI) / 2, on: r() < 0.7 }); // prettier-ignore
    if (d) pane(k, s * 0.27, H + 0.035, D / 2 + 0.008, 0.04, 0.062, { on: true, round: true });
  }
  // the tower, and the hall under it
  const z = D / 2 - 0.045,
    T = 0.19;
  k.box(T, 1.06, T, { at: [0, -0.03, z], base: true, bevel: 0.006, ...S });
  const door = arched(0.09, 0.17, d === 2 ? 10 : 5);
  k.extrude(door, 0.006, { at: [0, 0.035, z + T / 2 + 0.001], ...lit() });
  if (d) {
    for (const y of [0.262, 0.52, 0.8]) k.box(T + 0.018, 0.014, T + 0.018, { at: [0, y, z], bevel: 0.003, ...trim });
    for (let i = 0; i < 2; i++) k.box(0.15 - i * 0.02, 0.018, 0.075 - 0.025 * i, { at: [0, 0.009 + i * 0.018, z + T / 2 + 0.03 - 0.0125 * i], ...stone('limestone') }); // prettier-ignore
    pane(k, 0, 0.31, z + T / 2, 0.075, 0.16, { round: true });
    for (const s of [-1, 1]) pane(k, s * 0.034, 0.58, z + T / 2, 0.032, 0.17, { round: true });
    for (const s of [-1, 1]) pane(k, (s * T) / 2, 0.58, z, 0.05, 0.17, { ry: (s * PI) / 2, round: true, on: s > 0 });
  }
  // the clock looks four ways
  const y0 = 1.03,
    F = 0.215,
    ink = ctx.ink.region(CLOCK, 128, 128, (c, { w }) => paintClock(c, w, ctx.clock?.hours() ?? 10.15));
  k.box(F, 0.21, F, { at: [0, y0, z], base: true, bevel: 0.006, ...S });
  if (d) for (const y of [y0 + 0.004, y0 + 0.206]) k.box(F + 0.03, 0.02, F + 0.03, { at: [0, y, z], bevel: 0.005, ...trim });
  for (let i = 0; i < (d ? 4 : 1); i++)
    k.at([0, y0 + 0.106, z], [0, (i * PI) / 2, 0], () => {
      dial(k, 0.079, [12, 20, 36][d], { at: [0, 0, F / 2 + 0.003], ...lit({ color: 'canvas' }), ink });
      if (d) k.tube(Array.from({ length: d === 2 ? 28 : 14 }, (_, j, a = (j / (d === 2 ? 28 : 14)) * TAU) => [cos(a) * 0.082, sin(a) * 0.082, F / 2 + 0.003]), 0.0065, { closed: true, straight: true, seg: 8, ...trim }); // prettier-ignore
    });
  // open arches for the bell, and a red cap
  const y1 = y0 + 0.216;
  if (d) {
    for (const [x, q] of rect(0.15, 0.15)) k.box(0.034, 0.13, 0.034, { at: [x, y1, z + q], base: true, bevel: 0.003, ...S });
    k.box(0.12, 0.13, 0.12, { at: [0, y1, z], base: true, ...lit({ color: 'amber', aux: 0.5 }) });
    if (d === 2) k.lathe([[0, 0.05], [0.012, 0.048], [0.02, 0.03], [0.026, 0.006], [0.031, 0]].reverse(), { at: [0, y1 + 0.05, z + 0.072], seg: 16, crease: 0.9, kind: 'metal', color: 'bronze', snow: 0 }); // prettier-ignore
    k.box(0.215, 0.018, 0.215, { at: [0, y1 + 0.135, z], bevel: 0.004, ...trim });
  } else k.box(0.17, 0.13, 0.17, { at: [0, y1, z], base: true, ...S });
  k.at([0, 0, z], () => spire(k, rect(0.225, 0.225), y1 + 0.142, y1 + 0.4, red));
  k.ball(0.0115, { at: [0, y1 + 0.405, z], sub: 2, kind: 'metal', color: 'goldLeaf', snow: 0 });
  if (!d) return;
  // the flag of the country
  k.cyl(0.0035, 0.002, 0.26, { at: [0.27, H + 0.17, 0], base: true, seg: 6, kind: 'metal', color: 'silver', snow: 0 });
  k.sheet(
    (u, v) => [0.273 + 0.115 * u, H + 0.35 + 0.062 * v - 0.012 * u * u, 0.009 * sin(u * 5)],
    d === 2 ? 12 : 4,
    1,
    { exact: true, two: true, kind: 'cloth', color: 'canvas', tint: (x) => (x < 0.3 || x > 0.36 ? 'signal' : 'canvas'), snow: 0, wind: (x) => Math.max(0, (x - 0.273) / 0.115) * 0.35 }, // prettier-ignore
  );
}

// ---- brick ----------------------------------------------------------------------------------------------------------------------
/** A tank on four legs, as every old roof has one. */
function tank(k, x, y, z) {
  const { d } = k;
  k.at([x, y, z], [0, 0.4, 0], () => {
    if (d) {
      for (const [a, b] of rect(0.085, 0.085)) k.cyl(0.0045, 0.0045, 0.075, { at: [a, 0, b], base: true, seg: 6, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
      k.box(0.12, 0.008, 0.12, { at: [0, 0.078, 0], kind: 'wood', color: 'weathered' });
    }
    k.cyl(0.062, 0.058, 0.115, {
      at: [0, 0.08, 0],
      base: true,
      seg: d === 2 ? 22 : 18,
      open: true,
      kind: 'wood',
      color: 'cedarwood',
      grain: 'y',
      snow: 0,
    });
    if (d) for (const h of [0.1, 0.14, 0.178]) k.cyl(0.063, 0.0625, 0.005, { at: [0, h, 0], seg: d === 2 ? 22 : 14, open: true, kind: 'metal', color: 'iron', snow: 0 }); // prettier-ignore
    k.lathe([[0.074, 0.192], [0.03, 0.236], [0, 0.25]], { seg: d === 2 ? 22 : 18, crease: 3, kind: 'metal', color: 'slate', snow: 1 }); // prettier-ignore
  });
}

export function brick(
  k,
  ctx,
  { w = 0.42, t = 0.36, floors = 3, color = 'brick', awning = 'turquoise', sign = '', words = '', people = 900 } = {},
) {
  const { d } = k,
    F = 0.2,
    G = 0.24, // the shop on the ground floor
    H = G + F * floors,
    // courses of brick: the flutes of the concrete, lying down and very fine
    B = { kind: 'concrete', color, aux: 0.45, grain: 'z', gs: 3.4, snow: 0.8 },
    trim = stone('sandstone'),
    r = k.rng;
  k.box(w, H + 0.03, t, { at: [0, -0.03, 0], base: true, bevel: 0.004, ...B });
  if (d) {
    k.box(w + 0.05, 0.035, t + 0.05, { at: [0, H - 0.01, 0], bevel: 0.006, ...trim });
    k.box(w + 0.016, 0.02, t + 0.016, { at: [0, G - 0.006, 0], bevel: 0.003, ...trim });
    if (d === 2) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.box(0.014, 0.022, 0.018, { at: [-w / 2 + 0.03 + (i * (w - 0.06)) / 8, H - 0.036, s * (t / 2 + 0.012)], ...trim }); // prettier-ignore
  }
  // windows
  const n = Math.max(2, Math.round(w / 0.135)),
    m = Math.max(2, Math.round(t / 0.15));
  for (let f = 0; f < floors; f++) {
    const y = G + 0.045 + f * F;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * (w - 0.03),
        on = r() < 0.72;
      pane(k, x, y, t / 2, 0.066, 0.115, { on, sill: 'sandstone' });
      if (d) pane(k, x, y, -t / 2, 0.066, 0.115, { ry: PI, on: r() < 0.6, sill: 'sandstone' });
      // who is at home stands at the window, or waters a plant
      if (d === 2 && on && r() < 0.6) k.at([x + r.range(-0.012, 0.012), y, t / 2 + 0.0035], () => bust(k, people + f * 7 + i, r()));
    }
    // the words on the wall were there before the windows
    if (d) for (let i = 0; i < m; i++) for (const s of words && f === floors - 1 ? [1] : [-1, 1]) pane(k, (s * w) / 2, y, ((i + 0.5) / m - 0.5) * (t - 0.05), 0.06, 0.115, { ry: (s * PI) / 2, on: r() < 0.6, sill: 'sandstone' }); // prettier-ignore
  }
  // the shop: glass from side to side, a door, an awning with snow on it
  k.quad(w - 0.06, 0.13, { at: [0, 0.1, t / 2 + 0.003], ...lit() });
  if (d) {
    k.box(w - 0.04, 0.034, 0.012, { at: [0, 0.018, t / 2 + 0.004], kind: 'wood', color: 'walnut', snow: 0.3 });
    for (const x of [-w / 2 + 0.03, -0.045, 0.045, w / 2 - 0.03])
      k.box(0.009, 0.15, 0.012, { at: [x, 0.09, t / 2 + 0.005], kind: 'lacquer', color: awning, snow: 0 });
    const bands = Math.round(w / 0.05),
      A = (u, v) => [(u - 0.5) * (w - 0.02), 0.195 - 0.05 * v - 0.012 * v * v, t / 2 + 0.006 + 0.09 * v];
    k.sheet((u, v) => A(u, 1 - v), bands, 1, { exact: true, two: true, kind: 'cloth', color: awning, tint: (x) => (Math.floor((x / (w - 0.02) + 0.5) * bands * 0.999) % 2 ? 'canvas' : awning), snow: 0.55 }); // prettier-ignore
    k.box(w - 0.02, 0.018, 0.003, { at: [0, 0.1245, t / 2 + 0.096], kind: 'cloth', color: awning, snow: 0 });
  }
  if (d && sign) {
    const ink = ctx.ink.region(`sign-${sign}`, 192, 30, (c, { w: W, h }) => {
      c.fillStyle = css('canvas');
      c.font = `${h * 0.74}px ${SHOW}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(sign, W / 2, h * 0.55, W * 0.94);
    });
    k.box(w * 0.74, 0.044, 0.012, { at: [0, 0.219, t / 2 + 0.008], bevel: 0.003, kind: 'lacquer', color: 'ink', ink, snow: 0.6 });
  }
  if (d && words) {
    // painted on the wall long ago
    const ink = ctx.ink.region(`wall-${words}`, 160, 128, (c, { w: W, h }) => {
      c.globalAlpha = 0.62;
      c.fillStyle = css('canvas');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      words.split('|').forEach((s, i, all) => {
        c.font = `${(h * 0.8) / all.length}px ${i % 2 ? HAND : SHOW}`;
        c.fillText(s, W / 2, (h * (i + 0.55)) / all.length, W * 0.94);
      });
    });
    k.at([-w / 2 - 0.0016, H - 0.13, -0.02], [0, -PI / 2, 0], () => k.quad(0.24, 0.19, { ...B, ink, snow: 0 }));
  }
  // the roof
  if (d)
    for (const s of [-1, 1]) {
      k.box(w, 0.034, 0.016, { at: [0, H + 0.03, s * (t / 2 - 0.008)], ...B });
      k.box(0.016, 0.034, t, { at: [s * (w / 2 - 0.008), H + 0.03, 0], ...B });
    }
  k.box(w - 0.02, 0.02, t - 0.02, { at: [0, H + 0.012, 0], kind: 'snow', color: 'snow', aux: 0.06 });
  tank(k, -w * 0.2, H + 0.015, -t * 0.12);
  if (!d) return;
  k.box(0.05, 0.085, 0.05, { at: [w * 0.32, H, -t * 0.28], base: true, bevel: 0.003, ...B });
  if (d < 2) return;
  k.cyl(0.013, 0.013, 0.03, { at: [w * 0.32, H + 0.085, -t * 0.28], base: true, seg: 10, kind: 'metal', color: 'iron', snow: 0.4 });
  // the way out at the back, for those who smoke or look at the stars
  k.at([w / 2 + 0.001, 0, -0.03], [0, PI / 2, 0], () => {
    const iron = { kind: 'metal', color: 'iron', snow: 0.5 };
    for (let f = 0; f < floors; f++) {
      const y = G + 0.03 + f * F;
      k.box(0.2, 0.005, 0.052, { at: [0, y, 0.028], ...iron });
      k.tube([[-0.1, y + 0.05, 0.054], [0.1, y + 0.05, 0.054]], 0.0022, { straight: true, seg: 5, ...iron }); // prettier-ignore
      for (const x of [-0.1, -0.033, 0.033, 0.1])
        k.cyl(0.0018, 0.0018, 0.05, { at: [x, y, 0.054], base: true, seg: 5, open: true, ...iron });
      if (f) for (const z of [0.036, 0.05]) k.tube([[-0.085, y - F, z], [0.085, y, z]], 0.0026, { straight: true, seg: 5, ...iron }); // prettier-ignore
      if (f) for (let i = 1; i < 9; i++) k.box(0.013, 0.002, 0.018, { at: [-0.085 + 0.0189 * i, y - F + (F * i) / 9, 0.043], ...iron });
    }
  });
}

// ---- a rink on the roof ---------------------------------------------------------------------------------------------------------
export const RINK = { w: 0.66, d: 0.42, h: 0.66, a: 0.225, b: 0.125 };
/** A hall of glass with a tree in it, offices, and on top of it all the best ice downtown. */
export function rinkHouse(k) {
  const { d } = k,
    { w, d: t, h: H, a, b } = RINK,
    G = 0.27,
    white = { kind: 'lacquer', color: 'canvas', snow: 0.5 };
  block(
    k,
    rect(w - 0.06, t - 0.04),
    G,
    H - 0.02,
    { kind: 'tower', color: mixColor('glass', 'denim', 0.35), snow: 0, aux: 0.1, phase: 0, lot: 31 },
    null,
  );
  k.box(w, 0.03, t, { at: [0, H, 0], bevel: 0.005, ...stone('concrete') });
  if (d) for (const y of [G, G + 0.15, G + 0.3]) k.box(w - 0.02, 0.016, t, { at: [0, y, 0], bevel: 0.003, ...stone('concrete') });
  if (d < 2)
    k.box(w - 0.06, G + 0.03, t - 0.06, {
      at: [0, -0.03, 0],
      base: true,
      kind: 'tower',
      color: 'glass',
      grain: 'z',
      gs: 0.5,
      aux: 0,
      snow: 0,
      phase: 0,
    });
  else {
    // the lobby is open to the eye: a back wall that shines, a floor, a desk, and the tree
    const z0 = -t / 2 + 0.03,
      z1 = t / 2 - 0.03,
      x1 = w / 2 - 0.03;
    k.box(2 * x1, G + 0.02, 0.01, { at: [0, G / 2 - 0.01, z0 + 0.1], ...lit() });
    k.box(2 * x1, G + 0.03, 0.1, { at: [0, G / 2 - 0.015, z0 + 0.05], ...stone('concrete') });
    k.box(2 * x1, 0.01, t - 0.06, { at: [0, 0.006, 0], kind: 'stone', color: 'canvasDark', snow: 0 });
    for (let i = 0; i <= 8; i++) k.box(0.006, G, 0.01, { at: [-x1 + (2 * x1 * i) / 8, G / 2, z1], kind: 'metal', color: 'steel', snow: 0 });
    for (const s of [-1, 1]) for (let i = 0; i <= 3; i++) k.box(0.01, G, 0.006, { at: [s * x1, G / 2, z0 + 0.1 + ((z1 - z0 - 0.1) * i) / 3], kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
    k.box(2 * x1, 0.006, 0.01, { at: [0, 0.2, z1], kind: 'metal', color: 'steel', snow: 0 });
    // the tree
    k.at([-0.13, 0.011, 0.04], () => {
      k.cyl(0.017, 0.014, 0.022, { base: true, seg: 12, kind: 'wood', color: 'walnut', snow: 0 });
      for (let i = 0; i < 5; i++) {
        const r = 0.062 - 0.0105 * i;
        k.cyl(r, r * 0.42, 0.05, { at: [0, 0.042 + 0.034 * i, 0], seg: 16, kind: 'leaf', color: 'pine', snow: 0, wob: 0.003 });
        for (let j = 0; j < 7 - i; j++) {
          const q = ((j + i * 0.4) / (7 - i)) * TAU;
          k.ball(0.0045, { at: [sin(q) * r * 0.93, 0.026 + 0.034 * i, cos(q) * r * 0.93], sub: 1, kind: 'neon', color: ['amber', 'neonRed', 'lantern', 'turquoise'][(i + j) % 4] }); // prettier-ignore
        }
      }
      k.ball(0.0085, { at: [0, 0.226, 0], sub: 1, kind: 'neon', color: 'amber' });
      for (const [x, q, c] of [[0.05, 0.03, 'signal'], [0.02, 0.058, 'turquoise'], [-0.045, 0.04, 'canvas']]) k.box(0.022, 0.018, 0.02, { at: [x, 0, q], base: true, rot: [0, x * 9, 0], bevel: 0.002, kind: 'paper', color: c, snow: 0 }); // prettier-ignore
    });
    k.box(0.13, 0.055, 0.035, { at: [0.12, 0.011, -0.03], base: true, bevel: 0.004, kind: 'wood', color: 'walnut', snow: 0 });
    small(k, { at: [0.12, 0.011, -0.065], scale: 0.42, seed: 941, as: 'plain', hat: '', move: 'stand', t: 2 });
    small(k, { at: [-0.045, 0.011, 0.075], h: -1.1, scale: 0.42, seed: 942, as: 'winter', move: 'stand', t: 1 });
    small(k, { at: [-0.055, 0.011, 0.035], h: -1.3, scale: 0.28, seed: 943, as: 'winter', move: 'cheer', t: 0.3 });
    small(k, { at: [0.2, 0.011, 0.09], h: 2.6, scale: 0.42, seed: 944, as: 'western', move: 'wave', t: 0.2 });
  }
  // the ice, with boards round it
  const n = [16, 24, 48][d],
    oval = (q, y) => (i) => {
      // a rounded rectangle, near enough
      const u = (i / n) * TAU,
        c = cos(u),
        s = sin(u),
        f = 1 / Math.pow(Math.abs(c) ** 4 + Math.abs(s) ** 4, 0.25);
      return [c * f * (a + q), y, s * f * (b + q)];
    },
    rim = (q, y) => Array.from({ length: n }, (_, i) => oval(q, y)(i));
  k.sheet((u, v) => { const p = oval(0.01, H + 0.019)(-u * n); return [p[0] * v, p[1], p[2] * v]; }, n, 1, { exact: true, kind: 'ice', color: 'ice', snow: 0 }); // prettier-ignore
  if (d) {
    k.sheet((u, v) => oval(0.014, H + 0.014 + 0.046 * v)(-u * n), n, 1, {
      exact: true,
      two: true,
      kind: 'lacquer',
      color: 'canvas',
      snow: 0,
    });
    k.tube(rim(0.014, H + 0.06), 0.0042, { closed: true, straight: true, seg: 6, kind: 'lacquer', color: 'signal', snow: 0.5 });
    // lights on strings from four posts
    const posts = rect(w - 0.05, t - 0.05).map(([x, z]) => [x, z]);
    for (const [x, z] of posts)
      k.cyl(0.0045, 0.0035, 0.2, { at: [x, H + 0.01, z], base: true, seg: 6, kind: 'metal', color: 'steel', snow: 0.4 });
    const runs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]]; // prettier-ignore
    for (const [p, q] of runs) {
      const A = posts[p],
        Z = posts[q],
        at = (f) => [A[0] + (Z[0] - A[0]) * f, H + 0.205 - 0.17 * f * (1 - f), A[1] + (Z[1] - A[1]) * f],
        m = Math.round(hypot(Z[0] - A[0], Z[1] - A[1]) / 0.075);
      k.tube(Array.from({ length: 7 }, (_, i) => at(i / 6)), 0.0014, { straight: true, seg: 5, kind: 'leather', color: 'ink', snow: 0 }); // prettier-ignore
      for (let i = 1; i < m; i++) k.ball(0.0068, { at: at(i / m), sub: d === 2 ? 2 : 1, kind: 'neon', color: 'lantern' });
    }
    k.box(0.09, 0.09, 0.075, {
      at: [w / 2 - 0.055, H + 0.015, -0.03],
      base: true,
      bevel: 0.004,
      kind: 'wood',
      color: 'cedarwood',
      snow: 0.4,
    });
    k.box(0.11, 0.012, 0.1, { at: [w / 2 - 0.055, H + 0.112, -0.03], rot: [0, 0, 0.12], ...white, snow: 1 });
    k.box(0.004, 0.04, 0.05, { at: [w / 2 - 0.101, H + 0.07, -0.03], ...lit() });
  }
}

// ---- without a coat -------------------------------------------------------------------------------------------------------------
/** A glass bridge from a to b, [x, z] each, and people in shirts inside while it snows outside. */
export function plus15(k, a, b, y = 0.3, seed = 1) {
  const { d } = k,
    l = hypot(b[0] - a[0], b[1] - a[1]),
    w = 0.1,
    h = 0.115,
    r = (n) => (((seed * 0.618 + n * 0.377) % 1) + 1) % 1;
  k.at([(a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2], [0, -atan2(b[1] - a[1], b[0] - a[0]), 0], () => {
    const steel = { kind: 'lacquer', color: 'canvas', snow: 0.9 };
    if (d < 2) k.box(l, h, w, { at: [0, h / 2, 0], kind: 'tower', color: 'glass', grain: 'z', aux: 0, snow: 0, gs: 0.66, phase: 0 });
    else {
      const m = Math.max(2, Math.round(l / 0.055));
      for (let i = 0; i <= m; i++)
        for (const s of [-1, 1]) k.box(0.004, h, 0.004, { at: [-l / 2 + (l * i) / m, h / 2, (s * w) / 2], ...steel, snow: 0 });
      k.box(l, 0.004, w - 0.01, { at: [0, h - 0.006, 0], ...lit() });
      k.box(l, 0.006, w - 0.004, { at: [0, 0.006, 0], kind: 'wood', color: 'cedarwood', snow: 0 });
      for (const s of [-1, 1]) k.tube([[-l / 2, 0.036, (s * w) / 2], [l / 2, 0.036, (s * w) / 2]], 0.0018, { straight: true, seg: 5, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
      for (let i = 0; i < Math.max(1, Math.round(l / 0.12)); i++) {
        const s = r(i + 2) < 0.5 ? 1 : -1;
        small(k, {
          at: [(r(i + 5) - 0.5) * l * 0.8, 0.009, s * 0.018],
          h: (s * PI) / 2,
          scale: 0.215,
          seed: 960 + seed * 5 + i,
          as: 'plain',
          hat: '',
          move: 'walk',
          t: r(i + 9),
        });
      }
    }
    k.box(l + 0.01, 0.014, w + 0.014, { at: [0, h + 0.004, 0], bevel: 0.003, ...steel });
    k.box(l + 0.01, 0.014, w + 0.014, { at: [0, -0.004, 0], bevel: 0.003, ...steel, snow: 0 });
  });
}
