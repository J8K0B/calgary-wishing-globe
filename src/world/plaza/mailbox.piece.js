// The mailbox on the front bank, where the letters and postcards are kept. Tin, painted by hand one winter, on a post that the frost has moved a little every year
// since. The flag is up when something is in it, the leather tag says whose it is, and all the way at the back somebody rents a corner who has never paid in
// anything but company. Whoever touches it opens the door, and `mailbox` goes out on the bus: the page shows what is inside.
//
//   ctx.stage.pieces.get('mailbox').api.flag(on)      up or down; null: by itself, as ctx.post has it
import { Group } from 'three';
import { Clay } from '../../core/clay.js';
import { SHOW, fitText } from '../../core/ink.js';
import { mixColor } from '../../core/kit.js';
import { css } from '../../core/palette.js';
import { clamp, damp, lerp, noise3, smoothstep as ss } from '../../core/random.js';
import { drift } from '../land/bank/heap.js';

const { PI, abs, cos, max, sin } = Math;
const TILT = [-0.035, -0.5, 0.062], //  how the post stands by now. It is turned so that one sees the door and the flag at once
  TOP = 0.272, //                       of the post
  ON = { at: [0, TOP + 0.012, 0.016], rot: [0.035, 0.05, -0.03] }, // and the box on it is not quite straight either
  R = 0.052, //                         of its round top
  S = 0.054, //                         the height of its straight sides
  L = 0.196, //                         its length
  EDGE = L / 2;
const TIN = { kind: 'lacquer', color: mixColor('turquoise', 'denim', 0.2), rough: 0.46, snow: 0.55 },
  LID = { ...TIN, snow: 0 }, // open, it lies flat, and it has not been open long enough to be snowed on
  BARE = { kind: 'metal', color: 'steel', rough: 0.5, metal: 0.7, snow: 0.3 },
  RED = { kind: 'lacquer', color: 'signal', rough: 0.4, snow: 0.35 },
  POST = { kind: 'wood', grain: 'y', color: mixColor('weathered', 'walnut', 0.28), snow: 0.4 },
  HIDE = { kind: 'leather', color: mixColor('leather', 'rawhide', 0.3), snow: 0 };
const DOWN = -1.62, //                  the flag lies back along the side
  HINGE = [0, 0.0035, EDGE + 0.0042],
  PIVOT = [R + 0.0052, 0.034, EDGE - 0.042];

/** The outline of the box, from its left foot up over the top to the right one. u 0..1; out: so much larger */
const arch = (u, out = 0) => {
  const r = R + out,
    way = 2 * S + PI * r,
    s = u * way;
  if (s < S) return [-r, s];
  if (s > way - S) return [r, way - s];
  const a = (s - S) / r;
  return [-cos(a) * r, S + sin(a) * r];
};
const outline = (n, out = 0, foot = 0) => {
  const P = Array.from({ length: n + 1 }, (_, i) => arch(1 - i / n, out));
  P[0][1] = P[n][1] = -foot;
  return P; // counter-clockwise, seen from the front
};
const along = (n, z, out) => Array.from({ length: n + 1 }, (_, i) => [...arch(i / n, out), z]);

/** The door, its hinge at the origin. */
function door(k, rose) {
  const y = -HINGE[1],
    n = [8, 14, 30][k.d];
  k.extrude(
    outline(n, 0.0032, 0.001).map(([a, b]) => [a, b + y]),
    0.0034,
    { ...LID, bevel: k.d === 2 ? 0.0011 : 0, smooth: true },
  );
  if (!k.d) return;
  // it reaches a little way over the box
  k.sheet(
    (u, v) => {
      const [a, b] = arch(u, 0.0036);
      return [a, b + y, 0.001 - 0.013 * v];
    },
    n,
    1,
    { ...LID, exact: true, thick: 0.0016 },
  );
  // pressed into it: a ring, to make thin tin stiff
  if (k.d === 2) {
    k.tube(
      Array.from({ length: 25 }, (_, i) => {
        const [a, b] = arch(i / 24, -0.0085);
        return [a, b + y + 0.0035 + (i === 0 || i === 24 ? 0.004 : 0), 0.0014];
      }),
      0.0017,
      { ...LID, closed: true, seg: 7, steps: 60 },
    );
    for (const x of [-0.032, 0.032])
      k.cyl(0.0032, 0.0032, 0.015, { ...BARE, snow: 0, rot: [0, 0, PI / 2], at: [x, 0.0005, 0.0005], seg: 10, bevel: 0.0006 });
  }
  // the handle: a tongue that snaps over a catch
  k.box(0.017, 0.017, 0.0024, { ...BARE, snow: 0, at: [0, S + R + 0.0085 + y, 0.0008], rot: [0.12, 0, 0], bevel: 0.0008 });
  k.cyl(0.0042, 0.0034, 0.007, { ...BARE, snow: 0, rot: [PI / 2, 0, 0], at: [0, S + R + 0.0115 + y, 0.0045], seg: 14, bevel: 0.0012 });
  if (rose) {
    // painted on the field inside the ring
    const P = outline(n, -0.0085, 0).map(([a, b]) => [a, b + (b < 0.001 ? 0.0065 : 0)]),
      raw = { p: [0, S * 0.9 + y, 0.0022], n: [0, 0, 1], g: [0, S * 0.9], t: [0.5, (S * 0.9) / (S + R)], i: [] };
    P.forEach(([a, b], i) => {
      raw.p.push(a, b + y, 0.0022);
      raw.n.push(0, 0, 1);
      raw.g.push(a, b);
      raw.t.push(0.5 + a / (2 * R), b / (S + R));
      raw.i.push(0, i + 1, ((i + 1) % P.length) + 1);
    });
    k.emit(raw, { ...LID, ink: rose });
  }
}
/** The flag, pointing up from its bolt. It is on the right side of the box, as the law of all mailboxes has it. */
function flag(k) {
  const len = 0.062;
  k.box(0.0024, len, 0.0074, { ...RED, at: [0.0012, len / 2 - 0.003, 0], bevel: 0.0008 });
  // the plate, with a rolled edge
  const plate = [
    [-0.0037, len - 0.034],
    [0.0052, len - 0.034],
    [0.0335, len - 0.03],
    [0.0375, len - 0.0135],
    [0.0335, len + 0.002],
    [-0.0037, len + 0.002],
  ];
  k.at([0.0012, 0, 0], [0, PI / 2, 0], () => k.extrude(plate, 0.0026, { ...RED, bevel: 0.0009 }));
  k.cyl(0.0062, 0.0056, 0.0034, { ...BARE, rot: [0, 0, -PI / 2], at: [0.0032, 0, 0], seg: 16, bevel: 0.0008 });
  k.ball(0.0029, { ...BARE, at: [0.0052, 0, 0], scale: [0.6, 1, 1], sub: 2 });
}

/** The tenant. Deer mouse: brown above, white below, all ears. */
function mouse(k) {
  const fur = mixColor('coyote', 'walnut', 0.2),
    pale = 'coyotePale',
    c = new Clay({ blend: 0.006, color: fur });
  c.ball([0, 0.0118, -0.006], 0.0128, { scale: [0.92, 0.92, 1.12] });
  c.ball([0, 0.0088, -0.001], 0.0105, { scale: [0.9, 0.78, 1.05], color: pale });
  c.ball([0, 0.0212, 0.0062], 0.0082, { scale: [0.95, 0.9, 1] });
  c.ball([0, 0.0192, 0.0128], 0.0044, { scale: [0.86, 0.8, 1.2] });
  c.ball([0, 0.0166, 0.0092], 0.0048, { color: pale });
  for (const s of [1, -1]) c.ball([s * 0.0052, 0.0086, 0.0098], 0.0025, { color: pale, blend: 0.002 });
  k.clay(c, { kind: 'fur', snow: 0, cell: 0.0019 });
  for (const s of [1, -1]) {
    k.ball(0.0062, {
      kind: 'skin',
      color: mixColor('skin', 'coyote', 0.35),
      scale: [1, 1.08, 0.24],
      at: [s * 0.0068, 0.0298, 0.0028],
      rot: [-0.18, s * 0.45, -s * 0.32],
      sub: 2,
      snow: 0,
    });
    k.ball(0.00175, { kind: 'skin', color: 'black', rough: 0.05, at: [s * 0.0048, 0.0218, 0.0118], sub: 2, snow: 0 });
    for (let i = -1; i < 2; i++)
      k.tube(
        [
          [s * 0.0024, 0.0186, 0.0156],
          [s * 0.0088, 0.0188 + i * 0.0014, 0.0176],
          [s * 0.0142, 0.0176 + i * 0.003, 0.0166],
        ],
        0.00016,
        { kind: 'paint', color: 'inkSoft', seg: 3, steps: 3 },
      );
  }
  k.ball(0.0012, { kind: 'skin', color: mixColor('skin', 'wine', 0.4), at: [0, 0.0199, 0.0178], sub: 1, snow: 0 });
  k.tube(
    [
      [0.004, 0.006, -0.018],
      [0.016, 0.0032, -0.016],
      [0.023, 0.0022, -0.002],
      [0.019, 0.002, 0.0125],
      [0.012, 0.0022, 0.0175],
    ],
    (t) => lerp(0.0013, 0.0005, t),
    { kind: 'skin', color: mixColor('skin', 'coyote', 0.5), seg: 6, steps: 16, snow: 0 },
  );
}

/** The box without its door. */
function box(k, picture) {
  const { d } = k,
    n = [8, 16, 34][d];
  k.sheet(
    (u, v) => {
      const [x, y] = arch(u);
      return [x, y, EDGE - L * v];
    },
    n,
    [1, 1, 3][d],
    { ...TIN, exact: true, grain: 'v', thick: d ? 0.0026 : 0 },
  );
  k.extrude(outline(n, 0.0024, 0.0005), 0.0032, { ...TIN, at: [0, 0, -EDGE - 0.0006], bevel: d === 2 ? 0.0011 : 0, smooth: true });
  k.box(R * 2 + 0.004, 0.0034, L, { ...TIN, snow: 0, at: [0, 0.0006, 0], bevel: d === 2 ? 0.001 : 0 });
  if (!d) return;
  // two ribs, and the rolled edge the door closes on
  for (const z of [-0.052, 0.046]) k.tube(along(n, z, 0.0004), 0.0023, { ...TIN, seg: 6, steps: n * 2.2 });
  k.tube(along(n, EDGE - 0.0002, 0.0002), 0.0021, { ...(d === 2 ? BARE : TIN), seg: 6, steps: n * 2.2 });
  k.box(0.012, 0.008, 0.0024, { ...BARE, at: [0, S + R + 0.0038, EDGE - 0.01], rot: [-0.5, 0, 0], bevel: 0.0007 }); // the catch
  k.cyl(0.0078, 0.0078, 0.0026, { ...BARE, rot: [0, 0, -PI / 2], at: [PIVOT[0] - 0.0018, PIVOT[1], PIVOT[2]], seg: 16, bevel: 0.0006 });
  if (picture) k.quad(0.098, 0.052, { ...TIN, ink: picture, at: [R + 0.0032, 0.0275, -0.003], rot: [0, PI / 2, 0] }); // from rib to rib
  if (d < 2) return;
  for (const z of [-0.082, 0.078])
    for (const s of [1, -1]) k.ball(0.0021, { ...BARE, at: [s * (R + 0.0008), 0.0082, z], scale: [0.5, 1, 1], sub: 1 });
  // a corner with a view: torn paper, dry grass
  k.at([0.006, 0.0025, -0.034], [0, 0.1, 0], () => {
    const g = k.rng;
    for (let i = 0; i < 54; i++) {
      const a = g() * PI * 2,
        r = 0.024 + 0.012 * g(),
        w = 0.6 + g() * 0.9;
      k.tube(
        [
          [sin(a) * r, 0.0015 + 0.009 * g(), cos(a) * r * 0.8],
          [sin(a + w / 2) * r * 1.06, 0.004 + 0.009 * g(), cos(a + w / 2) * r * 0.86],
          [sin(a + w) * r, 0.0015 + 0.008 * g(), cos(a + w) * r * 0.8],
        ],
        0.0007 + 0.0007 * g(),
        { kind: 'straw', color: g() < 0.24 ? 'paper' : g() < 0.5 ? 'hay' : 'straw', seg: 4, steps: 4, snow: 0 },
      );
    }
    k.at([0, 0.003, 0.002], [0, 0.14, 0], () => mouse(k));
  });
}
/** What fell last night still lies on it: as deep as a hand, and further forward than it ought to. */
function cap(k) {
  const n = [4, 9, 26][k.d],
    m = [3, 7, 18][k.d],
    wide = 1.24,
    deep = (u, v) => {
      const a = (u * 2 - 1) * wide,
        e = max(0, 1 - abs(v * 2 - 1) ** 5) ** 0.5,
        h = max(0, 1 - abs(u * 2 - 1) ** 2.6) ** 0.6;
      return { a, e, h: 0.031 * h * e * (0.78 + 0.5 * noise3(a * 1.7, v * 4.2, 3)) - 0.0024 * (1 - h * e) };
    };
  k.sheet(
    (u, v) => {
      const q = deep(u, v),
        z = lerp(EDGE + 0.004, -EDGE - 0.007, v) + 0.004 * (noise3(u * 5, v * 2, 8) - 0.5);
      return [sin(q.a) * (R + 0.0015 + 0.003 * q.h * 30), S + cos(q.a) * (R + 0.001) + q.h, z];
    },
    m,
    n,
    {
      kind: 'snow',
      color: 'snow',
      exact: true,
      aux: (x, y) => clamp((y - S - cos(Math.asin(clamp(x / (R + 0.004), -1, 1))) * R + 0.004) / 0.25),
    },
  );
}

const tag = (c, w, h, name) => {
  const ink = css('leatherDark');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = c.strokeStyle = ink;
  if (!name) {
    // nobody has said their name yet
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(w * 0.24, h * 0.62);
    c.lineTo(w * 0.76, h * 0.62);
    c.stroke();
    return;
  }
  fitText(c, name, w * 0.86, h * 0.74, SHOW);
  c.fillText(name, w / 2, h * 0.54);
};
/** A wild rose, by somebody who had one brush. */
const rose = (c, W, H) => {
  const w = W * 0.64;
  c.translate(W / 2, H * 0.5);
  c.lineCap = 'round';
  // two leaves and a stem
  c.strokeStyle = c.fillStyle = '#e9e2c8';
  c.lineWidth = w * 0.022;
  c.beginPath();
  c.moveTo(-w * 0.06, w * 0.18);
  c.quadraticCurveTo(-w * 0.02, w * 0.36, w * 0.09, w * 0.46);
  c.stroke();
  for (const [x, y, a] of [
    [-w * 0.12, w * 0.36, 2.6],
    [w * 0.17, w * 0.33, -0.5],
  ]) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.beginPath();
    c.ellipse(0, 0, w * 0.115, w * 0.045, 0, 0, 7);
    c.fill();
    c.restore();
  }
  c.translate(0, -w * 0.09);
  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate((i / 5) * PI * 2 + 0.2);
    c.fillStyle = i % 2 ? '#e98aa0' : '#ef9bad';
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-w * 0.2, -w * 0.1, -w * 0.17, -w * 0.33, -w * 0.02, -w * 0.275);
    c.bezierCurveTo(w * 0.15, -w * 0.34, w * 0.21, -w * 0.1, 0, 0);
    c.fill();
    c.strokeStyle = '#f7d3d6';
    c.lineWidth = w * 0.011;
    c.beginPath();
    c.moveTo(0, -w * 0.09);
    c.lineTo(w * 0.01, -w * 0.21);
    c.stroke();
    c.restore();
  }
  c.fillStyle = css('amber');
  c.beginPath();
  c.arc(0, 0, w * 0.055, 0, 7);
  c.fill();
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * PI * 2;
    c.beginPath();
    c.arc(cos(a) * w * 0.088, sin(a) * w * 0.088, w * 0.012, 0, 7);
    c.fill();
  }
};
/** The view from here, by the same hand: mountains, a sun, and a roof that sags where it should. */
const view = (c, w, H) => {
  const cream = '#efe6cf',
    h = w * 0.36,
    foot = h * 0.86;
  c.translate(0, H * 0.5 - h * 0.42);
  c.lineJoin = c.lineCap = 'round';
  c.fillStyle = css('amber');
  c.beginPath();
  c.arc(w * 0.7, h * 0.3, h * 0.135, 0, 7);
  c.fill();
  c.strokeStyle = cream;
  c.lineWidth = h * 0.045;
  c.beginPath();
  [
    [0.03, 0.7],
    [0.1, 0.42],
    [0.145, 0.55],
    [0.215, 0.2],
    [0.275, 0.45],
    [0.31, 0.36],
    [0.38, 0.62],
  ].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * w, y * h));
  c.stroke();
  c.beginPath();
  [
    [0.78, 0.6],
    [0.84, 0.34],
    [0.875, 0.46],
    [0.92, 0.26],
    [0.975, 0.66],
  ].forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](x * w, y * h));
  c.stroke();
  c.fillStyle = cream;
  c.beginPath();
  c.moveTo(w * 0.375, h * 0.5);
  c.quadraticCurveTo(w * 0.57, h * 0.86, w * 0.775, h * 0.46);
  c.lineTo(w * 0.735, foot);
  c.lineTo(w * 0.415, foot);
  c.fill();
  c.strokeStyle = css('signal');
  c.lineWidth = h * 0.065;
  c.beginPath();
  c.moveTo(w * 0.375, h * 0.5);
  c.quadraticCurveTo(w * 0.57, h * 0.86, w * 0.775, h * 0.46);
  c.stroke();
  c.strokeStyle = cream;
  c.lineWidth = h * 0.03;
  c.beginPath();
  c.moveTo(w * 0.03, foot);
  c.lineTo(w * 0.97, foot);
  c.stroke();
};

const inks = (ctx) => ({
  side: ctx.ink.region('mailbox-side', 384, 204, (c, { w, h }) => view(c, w, h)),
  door: ctx.ink.region('mailbox-door', 256, 256, (c, { w, h }) => rose(c, w, h)),
});
const nameOf = (ctx) => ctx.owner?.firstName || ctx.visitor?.firstName || '';

export default {
  id: 'mailbox',
  anchor: 'mailbox',
  lod: [1.9, 9],
  static(k, ctx) {
    const { d } = k,
      fine = d === 2,
      ink = d ? inks(ctx) : {};
    k.at([0, 0, 0], TILT, () => {
      // the post goes on into the bank
      k.box(0.043, TOP + 0.09, 0.041, { ...POST, at: [0, TOP / 2 - 0.045, 0], bevel: fine ? 0.0035 : 0, wob: 0.0014 });
      k.box(0.082, 0.0125, L - 0.022, { ...POST, grain: 'z', at: [0, TOP + 0.004, 0.012], bevel: fine ? 0.002 : 0, wob: 0.0008 });
      if (d)
        for (const s of [1, -1])
          k.box(0.021, 0.092, 0.0165, {
            ...POST,
            at: [0, TOP - 0.0335, 0.012 + s * 0.0445],
            rot: [s * 0.78, 0, 0],
            bevel: fine ? 0.002 : 0,
            wob: 0.0006,
          });
      k.at(ON.at, ON.rot, () => {
        box(k, ink.side);
        cap(k);
        if (!fine) k.at(HINGE, null, () => door(k, ink.door)); // from near by it is a mesh of its own, and opens
      });
      if (!d) return;
      // whose it is: a leather tag on a thong, over a nail that was already there
      const name = ctx.ink.region('mailbox-tag', 448, 208, (c, { w, h }) => tag(c, w, h, nameOf(ctx))),
        z = 0.0205;
      k.at([0.001, 0.142, z + 0.0045], [0.05, 0, 0.07], () => {
        k.sheet(
          (u, v) => {
            const a = u * 2 - 1,
              b = v * 2 - 1;
            return [a * 0.0455 * (1 - 0.055 * b ** 4), b * 0.0215 * (1 - 0.09 * a ** 4), 0.0035 * a * a - 0.0014 * a * b];
          },
          fine ? 22 : 6,
          fine ? 12 : 3,
          { ...HIDE, exact: true, thick: 0.0032, ink: name, jingle: 0.25 },
        );
        if (!fine) return;
        // sewn all round, though there is nothing to hold together
        for (let i = 0; i < 40; i++) {
          const q = (i / 40) * PI * 2,
            p = (t) => {
              const c = cos(t),
                s = sin(t),
                r = (abs(c) ** 6 + abs(s) ** 6) ** (-1 / 6),
                a = c * r * 0.93,
                b = s * r * 0.86;
              return [a * 0.0455 * (1 - 0.055 * b ** 4), b * 0.0215 * (1 - 0.09 * a ** 4), 0.0035 * a * a - 0.0014 * a * b + 0.0002];
            };
          k.tube([p(q - 0.045), p(q + 0.045)], 0.0006, { kind: 'straw', color: 'canvas', seg: 4, steps: 1, snow: 0, jingle: 0.25 });
        }
        for (const s of [1, -1])
          k.lathe(
            [
              [0.0014, 0],
              [0.0029, 0.0004],
              [0.0029, 0.0014],
              [0.0014, 0.0018],
            ],
            { kind: 'metal', color: 'brass', seg: 14, rot: [PI / 2, 0, 0], at: [s * 0.0345, 0.0148, 0.0027 - s * 0.0007] },
          );
      });
      for (const s of [1, -1])
        k.tube(
          [
            [0.0005, 0.1905, z + 0.0025],
            [s * 0.0145 + 0.0005, 0.1755, z + 0.0045],
            [s * 0.0345, 0.1585 + s * 0.0024, z + 0.0085],
          ],
          0.0013,
          { kind: 'leather', color: 'leatherDark', seg: 5, steps: 6, snow: 0 },
        );
      k.ball(0.0036, { kind: 'metal', color: 'iron', scale: [1, 1, 0.6], at: [0.0005, 0.1915, z + 0.004], sub: 2 });
    });
    // the bank has blown up against it
    drift(k, [-0.105, -0.012, -0.018], [0.115, -0.008, 0.022], 0.135, 0.046);
    if (d) drift(k, [-0.03, -0.01, 0.085], [0.085, -0.012, 0.055], 0.075, 0.024);
  },
  setup(ctx, h) {
    const post = new Group(),
      tin = new Group();
    post.rotation.set(...TILT);
    tin.position.set(...ON.at);
    tin.rotation.set(...ON.rot);
    h.group.add(post);
    post.add(tin);
    const ink = inks(ctx),
      lid = h.mesh('door', (k) => door(k, ink.door), { parent: tin, at: HINGE }),
      arm = h.mesh('flag', flag, { parent: tin, at: PIVOT, rot: [DOWN, 0, 0], detail: 2 });
    lid.visible = arm.visible = false;
    const at = h.world([0, 0.35, 0.02]).toArray();

    // the name on the tag
    let known = null;
    const sign = () => {
      const name = nameOf(ctx);
      if (name === known) return;
      known = name;
      ctx.ink.paint('mailbox-tag');
      if (name) ctx.ink.loadGlyphs(name, SHOW).then((more) => more && ctx.ink.paint('mailbox-tag'));
    };
    const spring = { x: 0, v: 0 }; // the flag: 0 down, 1 up
    let open = 0,
      stay = 0, //    how much longer the door stays open
      wide = 0,
      told = null, // what somebody has said about the flag
      up = false,
      look = 0,
      paper = false; // the page about the mail is open
    const off = [
      ctx.bus.on('owner', sign),
      ctx.bus.on('ready', sign),
      ctx.bus.on('panel', ({ open: on } = {}) => {
        if (on && stay > 0) paper = true;
        else if (!on && paper) {
          paper = false;
          stay = Math.min(stay, 0.5);
        }
      }),
      ctx.bus.on('shake', ({ strength = 1 } = {}) => {
        spring.v += 5 * strength;
        if (strength > 0.55) stay = max(stay, 0.8); // a good shake, and the catch lets go
      }),
    ];
    sign();
    h.api.flag = (on) => {
      told = on == null ? null : !!on;
      look = 0;
    };
    h.api.open = (seconds = 4) => (stay = max(stay, seconds));
    h.solid({ type: 'cyl', r: 0.055, h0: 0, h1: 0.46 });
    h.touch({
      id: 'mailbox',
      name: 'The mailbox',
      meaning: 'Letters and postcards are kept in it. The flag is up when there is something inside.',
      at: [0, 0.3, 0.01],
      r: 0.13,
      order: 13,
      // the door and the flag, the coyote beside it, and the Dome over the water
      focus: () => ({
        aim: [h.at.x + (ctx.camera.aspect > 1 ? 0.17 : 0.02), h.at.y + 0.27, h.at.z],
        dist: 1.0,
        az: -0.12,
        el: 0.09,
        clear: 0.2,
      }),
      act() {
        if (stay <= 0) {
          ctx.audio.play('creak', { at, gain: 0.35, rate: 1.7, caption: 'The mailbox squeaks open' });
          ctx.snow.burst({ at: [at[0], at[1] + 0.12, at[2]], power: 0.16, radius: 0.09 });
        }
        stay = 5;
        ctx.bus.emit('mailbox');
      },
    });
    return {
      update(dt) {
        if ((look -= dt) < 0) {
          look = 1;
          const { waiting, kept } = ctx.post,
            on = told ?? (waiting > 0 || kept.length > 0);
          if (on !== up) {
            up = on;
            if (h.shown > 0) ctx.audio.play('creak', { at, gain: 0.16, rate: 2.4, caption: '' });
          }
        }
        if (stay > 0 && !paper) stay -= dt;
        if (h.shown < 1) {
          // too far away to see either
          lid.visible = arm.visible = false;
          spring.x = up ? 1 : 0;
          spring.v = open = wide = 0;
          return;
        }
        const s = Math.min(dt, 0.04);
        spring.v += ((up ? 1 : 0) - spring.x) * 90 * s;
        spring.v *= Math.exp(-7.5 * s);
        spring.x += spring.v * s;
        if (spring.x < 0) {
          spring.x = 0;
          spring.v *= -0.3; // it falls against its stop
        }
        arm.visible = true;
        arm.rotation.x = lerp(DOWN, 0.05, spring.x);
        const near = h.shown === 2;
        lid.visible = near;
        // it falls open, nods, and is pushed shut
        open = damp(open, stay > 0 ? 1 : 0, stay > 0 ? 7 : 4.5, dt);
        wide = stay > 0 ? wide + dt : 0;
        lid.rotation.x = 1.78 * open + (ctx.calm ? 0 : 0.1 * sin(wide * 15) * Math.exp(-wide * 4) * ss(0.1, 0.35, wide));
        if (!near) open = stay > 0 ? 1 : 0;
      },
      dispose() {
        off.forEach((o) => o());
      },
    };
  },
};
