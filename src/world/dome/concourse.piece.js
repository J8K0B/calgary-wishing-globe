// The concourse: the hall that runs round the foot of the building behind glass. From the desk it is a string of light on the snow; close by there are
// counters, posters, queues and people who have come early. Lit by its own lamp (dome.system.js: ctx.dome.glow).
import { css } from '../../core/palette.js';
import { SHOW, fitText } from '../../core/ink.js';
import { rng, smoothstep } from '../../core/random.js';
import { COLUMNS, GLASS, TAU, bayAt } from './outline.js';
import { HOME, ring } from './dome.piece.js';
import { guest } from './guests.js';

const { sin, cos, abs, PI } = Math;
const BACK = 3.16, //  the wall between the hall and the bowl
  { y0: LOW, y1: HIGH, r: FRONT } = GLASS,
  HALF = PI / COLUMNS;

/** What is sold, and in which colours. */
const STALLS = [
  ['HOT DOGS', 'signal', 'felt'],
  ['COFFEE', 'leather', 'canvas'],
  ['POPCORN', 'amber', 'felt'],
  ['MINI DONUTS', 'turquoise', 'felt'],
  ['TOQUES', 'crimson', 'amber'],
  ['PEROGIES', 'pineLight', 'canvas'],
];
const POSTERS = {
  skate(c, w, h) {
    c.fillStyle = css('riverBlue');
    c.fillRect(0, 0, w, h);
    c.strokeStyle = css('felt');
    c.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.ellipse(w * 0.5, h * 0.62, w * (0.16 + i * 0.09), h * (0.05 + i * 0.03), 0.2, 0, TAU);
      c.stroke();
    }
    c.fillStyle = css('signal');
    c.fillRect(w * 0.46, h * 0.28, w * 0.08, h * 0.32);
    c.beginPath();
    c.arc(w * 0.5, h * 0.22, w * 0.07, 0, TAU);
    c.fill();
    c.fillStyle = css('felt');
    c.textAlign = 'center';
    fitText(c, 'SKATE', w * 0.8, h * 0.17, SHOW);
    c.fillText('SKATE', w / 2, h * 0.94);
  },
  rodeo(c, w, h) {
    c.fillStyle = css('amber');
    c.fillRect(0, 0, w, h);
    c.fillStyle = css('crimson');
    c.beginPath();
    c.arc(w / 2, h * 0.42, w * 0.34, 0, TAU);
    c.fill();
    c.fillStyle = css('felt');
    // a hat, big enough for the whole town
    c.beginPath();
    c.ellipse(w / 2, h * 0.47, w * 0.34, h * 0.05, 0, 0, TAU);
    c.fill();
    c.fillRect(w * 0.34, h * 0.3, w * 0.32, h * 0.17);
    c.fillStyle = css('leatherDark');
    c.fillRect(w * 0.34, h * 0.42, w * 0.32, h * 0.03);
    c.textAlign = 'center';
    fitText(c, 'HOWDY', w * 0.8, h * 0.18, SHOW);
    c.fillText('HOWDY', w / 2, h * 0.9);
  },
  game(c, w, h) {
    c.fillStyle = css('signal');
    c.fillRect(0, 0, w, h);
    c.strokeStyle = css('felt');
    c.lineWidth = w * 0.07;
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(w * 0.24, h * 0.16);
    c.lineTo(w * 0.52, h * 0.62);
    c.lineTo(w * 0.82, h * 0.62);
    c.stroke();
    c.fillStyle = css('ink');
    c.beginPath();
    c.ellipse(w * 0.72, h * 0.52, w * 0.11, h * 0.035, 0, 0, TAU);
    c.fill();
    c.fillStyle = css('amber');
    c.textAlign = 'center';
    fitText(c, 'GAME DAY', w * 0.84, h * 0.17, SHOW);
    c.fillText('GAME DAY', w / 2, h * 0.9);
  },
};

const spot = (a, r, y = LOW) => [sin(a) * r, y, cos(a) * r];

function far(k) {
  // one band of light, brighter here than there, with somebody walking past now and then
  k.sheet(
    (u, v) => {
      const a = u * TAU;
      return spot(a, FRONT - 0.02, LOW + (HIGH - LOW) * v);
    },
    64,
    2,
    {
      exact: true,
      kind: 'window',
      color: 'lantern',
      snow: 0,
      phase: 0.3,
      shade: (x, y, z) => {
        const a = Math.atan2(x, z),
          door = smoothstep(0.24, 0.08, abs(a));
        return (0.5 + 0.34 * sin(a * 37.7) * sin(a * 23.1 + 1) + 0.55 * door) * (y < LOW + 0.1 ? 0.45 : 1) * (y > HIGH - 0.02 ? 1.25 : 1);
      },
    },
  );
}

function shell(k) {
  const { d } = k,
    n = d === 2 ? 128 : 64,
    lit = { kind: 'tent', snow: 0, phase: 0.5 };
  ring(k, n, [[FRONT - 0.01, LOW - 0.002], [BACK, LOW - 0.002]], { ...lit, color: 'sandstone', aux: 0.45 }); // prettier-ignore
  // the wall: red below, cream above, a line of light under the ceiling
  const wall = (y0, y1, o) => k.sheet((u, v) => spot(u * TAU, BACK, y0 + (y1 - y0) * v), n, 1, { exact: true, ...lit, ...o });
  wall(LOW, LOW + 0.13, { color: 'crimson', aux: 0.2 });
  wall(LOW + 0.13, LOW + 0.14, { color: 'brass', aux: 0.2 });
  wall(LOW + 0.14, HIGH - 0.03, { color: 'canvas', aux: 0.12 });
  wall(HIGH - 0.03, HIGH, { kind: 'window', color: 'window' });
  ring(k, n, [[BACK, HIGH - 0.001], [FRONT, HIGH - 0.001]], { ...lit, color: 'plaster', aux: 0.35 }); // prettier-ignore
}

/** Bay b of the hall: a counter, a poster or a way up to the seats. */
function inside(k, b, ctx) {
  const { d } = k,
    a = bayAt(b),
    lit = { kind: 'tent', snow: 0, phase: 0.5 };
  // a lamp in the ceiling of every bay
  k.at(spot(a, 3.5, HIGH - 0.004), [PI / 2, 0, 0], () =>
    k.at([0, 0, 0], [0, 0, -a], () => k.quad(0.05, 0.42, { kind: 'window', color: 'window', snow: 0 })),
  );
  if (b === 0) return;
  k.at(spot(a, BACK, LOW), [0, a, 0], () => {
    if (b % 2) {
      // one of the ways to the seats: a dark opening with warm light at the top of the stairs, and its number
      if (b % 4 === 1) {
        k.quad(0.2, 0.3, { at: [0, 0.15, 0.003], ...lit, color: 'leatherDark', aux: 0.3, shade: (x, y) => 0.35 + 3.4 * (y + 0.15) });
        for (const s of [-1, 1]) k.box(0.022, 0.32, 0.03, { at: [s * 0.111, 0.16, 0.01], ...lit, color: 'signal', aux: 0.2, bevel: 0 });
        k.box(0.244, 0.055, 0.03, { at: [0, 0.342, 0.01], ...lit, color: 'signal', aux: 0.2, bevel: 0 });
        // the workshop builds the finest detail, and there a region of the atlas must have been asked for before
        const n = String(((b - 1) / 4) * 3 + 201),
          r = ctx?.ink?.region(`dome:way:${n}`, 64, 28, (c, { w, h }) => {
            c.fillStyle = css('felt');
            c.textAlign = 'center';
            c.textBaseline = 'middle';
            fitText(c, n, w, h, SHOW);
            c.fillText(n, w / 2, h * 0.55);
          });
        if (d === 2) {
          k.quad(0.1, 0.044, { at: [0, 0.342, 0.0258], ...lit, color: 'signal', aux: 0.2, ink: r });
          for (let i = 0; i < 4; i++)
            k.box(0.19, 0.03, 0.03, { at: [0, 0.015 + i * 0.03, 0.02 - i * 0.004], ...lit, color: 'concreteDark', aux: 0.4, bevel: 0 });
        }
      } else {
        const names = Object.keys(POSTERS),
          name = names[((b - 3) / 4) % names.length];
        const r = ctx?.ink?.region(`dome:poster:${name}`, 96, 136, (c, { w, h }) => POSTERS[name](c, w, h));
        for (const x of [-0.13, 0.13]) {
          k.quad(0.17, 0.24, { at: [x, 0.26, 0.004], ...lit, color: x < 0 ? 'signal' : 'amber', aux: 0, ink: r });
          if (d === 2) k.box(0.186, 0.256, 0.006, { at: [x, 0.26, 0], kind: 'metal', color: 'iron', snow: 0, bevel: 0.002 });
        }
        if (d === 2) {
          // a bench below them
          k.box(0.42, 0.014, 0.07, { at: [0, 0.095, 0.05], kind: 'wood', color: 'cedarwood', snow: 0, bevel: 0.004 });
          for (const x of [-0.17, 0.17])
            k.box(0.014, 0.09, 0.06, { at: [x, 0.045, 0.05], kind: 'metal', color: 'iron', snow: 0, bevel: 0 });
        }
      }
      return;
    }
    // a counter
    const [name, c0, c1] = STALLS[(b / 2 + (b > 16 ? 2 : 0)) % STALLS.length],
      r = ctx?.ink?.region(`dome:stall:${name}`, 176, 40, (c, { w, h }) => {
        c.fillStyle = css('ink');
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, name, w * 0.92, h * 0.8, SHOW);
        c.fillText(name, w / 2, h * 0.55);
      });
    k.box(0.46, 0.125, 0.07, { at: [0, 0.0625, 0.13], ...lit, color: c0, aux: 0.25, bevel: d === 2 ? 0.004 : 0 });
    k.box(0.48, 0.012, 0.085, { at: [0, 0.131, 0.13], ...lit, color: 'canvas', aux: 0.1, bevel: d === 2 ? 0.004 : 0 });
    k.quad(0.44, 0.1, { at: [0, 0.345, 0.004], kind: 'window', color: 'window', snow: 0, ink: r, phase: 0.2 });
    // its awning, striped
    const n = 10;
    for (let i = 0; i < n; i++)
      k.sheet((u, v) => [(-0.5 + (i + u) / n) * 0.48, 0.262 + 0.032 * v, 0.17 - 0.17 * v], 1, 1, {
        exact: true,
        two: d === 2,
        ...lit,
        color: i % 2 ? c1 : c0,
        aux: 0.1,
      });
    if (d === 2) {
      k.box(0.03, 0.05, 0.03, { at: [-0.17, 0.162, 0.13], kind: 'metal', color: 'steel', snow: 0, bevel: 0.004 });
      for (let i = 0; i < 5; i++)
        k.cyl(0.0085, 0.011, 0.026, {
          at: [0.05 + i * 0.03, 0.15, 0.14 - (i % 2) * 0.02],
          seg: 8,
          ...lit,
          color: i % 2 ? c1 : 'felt',
          aux: 0.1,
        });
    }
    guest(k, {
      at: [0.06 - 0.12 * (b % 4 === 0), -0.01, 0.055],
      scale: 0.86,
      seed: 300 + b,
      as: 'chef',
      hat: 'cap',
      hatColor: c0,
      topColor: c1,
      aux: 0.45,
      bust: true,
    });
  });
}

function front(k) {
  const { d } = k,
    iron = { kind: 'metal', color: 'iron', snow: 0, rough: 0.5, bevel: 0 };
  for (let i = 0; i < COLUMNS * 2; i++) {
    const a = ((i + 0.5) / (COLUMNS * 2)) * TAU;
    if (abs(((a + PI) % TAU) - PI) < HALF * 0.9) continue; // the doors
    k.at(spot(a, FRONT, LOW), [0, a, 0], () => {
      k.box(0.012, HIGH - LOW, 0.022, { base: true, ...iron });
    });
  }
  const bar = (y, h) =>
    k.sheet(
      (u, v) => {
        const a = HALF + (TAU - 2 * HALF) * u;
        return spot(a, FRONT + 0.006, y + h * v);
      },
      d === 2 ? 128 : 64,
      1,
      { exact: true, two: true, ...iron, bevel: undefined },
    );
  bar(LOW, 0.02);
  if (d === 2) bar(LOW + 0.36, 0.009);
}

/** Who is here. Queues, couples, somebody running late. */
function people(k) {
  const { d } = k,
    r = rng('concourse'),
    n = d === 2 ? 44 : 20;
  for (let i = 0; i < n; i++) {
    let a = ((i + 0.35 + 0.5 * r()) / n) * TAU;
    const q = 3.36 + 0.3 * r();
    if (abs(((a + PI) % TAU) - PI) < 0.07) a += 0.12;
    const queue = r() < 0.55,
      small = r() < 0.16,
      h = queue ? a + PI + (r() - 0.5) * 0.5 : a + (r() < 0.5 ? 1 : -1) * (PI / 2 + (r() - 0.5) * 0.5);
    guest(k, { at: spot(a, q), h, scale: small ? 0.6 : 0.86, seed: 40 + i, as: r() < 0.5 ? 'fan' : 'winter', aux: 0.62 });
    if (small) guest(k, { at: spot(a + 0.035, q + 0.03), h, scale: 0.88, seed: 140 + i, as: 'winter', aux: 0.62 });
  }
}

export default {
  id: 'concourse',
  anchor: HOME,
  lod: [2.2, 9.5],
  shadow: false,
  static(k, ctx) {
    if (!k.d) return far(k);
    shell(k);
    for (let b = 0; b < COLUMNS; b++) inside(k, b, ctx);
    front(k);
    people(k);
  },
};
