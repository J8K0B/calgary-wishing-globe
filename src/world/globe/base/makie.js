import { distanceField, fieldTexture, paper } from './sdf.js';
import { rng, clamp, TAU } from '../../../core/random.js';

// The pictures in the lacquer, as distance fields: seven sheep, four plum blossoms, one character.
// Every field is drawn once with a brush of vectors and then stored as "how far to the edge", so an inlay two hundred
// pixels wide keeps a sharp gold outline under a loupe.
//   r  silhouette   g  gold lines on it   b  the parts laid in gold instead of eggshell or shell   a  silhouette in mid-hop
export const CW = 256,
  CH = 168,
  COLS = 4,
  ROWS = 3,
  UNIT = 200; // cell size in pixels, cells, pixels per world unit
export const ART = { front: 7, side: 8, bud: 9, sprig: 10, sign: 11 };
const GROUND = 158,
  disc = (c, x, y, r) => {
    c.moveTo(x + r, y);
    c.arc(x, y, r, 0, TAU);
  };

// Each sheep: size, body [x, y, rx, ry, tilt], number and size of its curls, head [x, y, turn, scale], four legs [hip x, thigh, shank] (0 straight down, + forward).
export const SHEEP = [
  {
    is: 'the ewe',
    size: 1,
    body: [110, 90, 62, 38, -0.03],
    n: 13,
    r: 17,
    head: [190, 66, 0.12, 1],
    legs: [
      [66, -0.42, -0.62],
      [84, 0.3, -0.25],
      [134, -0.3, -0.12],
      [150, 0.42, 0.1],
    ],
    tail: 0.4,
  },
  {
    is: 'her lamb, skipping',
    size: 0.7,
    body: [112, 86, 46, 35, -0.2],
    n: 10,
    r: 16,
    head: [174, 48, -0.12, 1.12],
    legs: [
      [80, -0.5, -0.95],
      [92, -0.15, -0.6],
      [136, 0.75, -0.55],
      [146, 1.05, -0.2],
    ],
    tail: 1.1,
    up: 10,
    smile: true,
  },
  {
    is: 'the ram',
    size: 1.1,
    body: [106, 84, 64, 41, -0.06],
    n: 12,
    r: 19,
    head: [188, 58, 0.22, 1.08],
    legs: [
      [62, -0.12, -0.3],
      [82, 0.24, -0.1],
      [130, -0.08, -0.04],
      [150, 0.2, 0.05],
    ],
    tail: 0.2,
    horn: true,
  },
  {
    is: 'the one who looks back',
    size: 0.96,
    body: [104, 92, 60, 38, 0.02],
    n: 13,
    r: 17,
    head: [172, 56, -0.1, 1, 'back'],
    legs: [
      [62, -0.3, -0.45],
      [80, 0.2, -0.3],
      [128, -0.22, -0.1],
      [146, 0.3, 0.02],
    ],
    tail: 0.5,
  },
  {
    is: 'the one who smells the sea',
    size: 0.98,
    body: [104, 86, 61, 38, 0.13],
    n: 12,
    r: 17,
    head: [192, 118, 0.95, 1],
    legs: [
      [60, -0.16, -0.36],
      [78, 0.12, -0.16],
      [132, 0.22, 0.1],
      [148, 0.5, 0.36],
    ],
    tail: 0.7,
  },
  {
    is: 'the black one',
    size: 1,
    body: [108, 88, 60, 39, -0.02],
    n: 13,
    r: 17,
    head: [178, 62, 0, 1.05, 'you'],
    legs: [
      [66, -0.05, -0.2],
      [84, 0.15, -0.05],
      [130, -0.06, -0.02],
      [146, 0.12, 0.04],
    ],
    tail: 0.3,
  },
  {
    is: 'the oldest, with a scarf',
    size: 1.04,
    body: [106, 92, 64, 37, 0.05],
    n: 14,
    r: 16,
    head: [190, 76, 0.3, 1.02],
    legs: [
      [64, -0.2, -0.3],
      [82, 0.1, -0.12],
      [132, -0.12, -0.05],
      [148, 0.22, 0.1],
    ],
    tail: 0.05,
    old: true,
  },
];

function sheep(c, s, i, mode, hop) {
  const r = rng(`makie-${i}`),
    [bx, by, rx, ry, tilt] = s.body,
    [hx, hy, ha, hs, pose] = s.head,
    fill = mode === 'fill',
    line = mode === 'line';
  const legs = s.legs.map(([x, a, b], n) => {
    const y = by + ry * 0.72,
      far = n === 0 || n === 2,
      [p, q] = hop ? (n < 2 ? [-0.95 - 0.12 * n, -1.25] : [0.95 + 0.14 * (n - 2), 0.35]) : [a, b],
      T = 21,
      S = 25;
    const kx = x + Math.sin(p) * T,
      ky = y + Math.cos(p) * T,
      fx = kx + Math.sin(q) * S,
      fy = ky + Math.cos(q) * S;
    return { x, y, kx, ky, fx, fy, q, far };
  });
  const low = Math.max(...s.legs.map(([, a, b]) => by + ry * 0.72 + Math.cos(a) * 21 + Math.cos(b) * 25)) + 5;
  c.save();
  c.translate(0, GROUND - (s.up || 0) - low);
  if (mode !== 'line') {
    for (const l of legs) {
      c.lineCap = c.lineJoin = 'round';
      c.lineWidth = 13;
      c.beginPath();
      c.moveTo(l.x, l.y);
      c.lineTo(l.kx, l.ky);
      c.stroke();
      c.lineWidth = 8.5;
      c.beginPath();
      c.moveTo(l.kx, l.ky);
      c.lineTo(l.fx, l.fy);
      c.stroke();
      c.save();
      c.translate(l.fx, l.fy);
      c.rotate(-l.q * 0.7);
      c.beginPath();
      c.moveTo(-5.4, -3);
      c.lineTo(5.4, -3);
      c.lineTo(7.6, 5);
      c.lineTo(-5.8, 5);
      c.closePath();
      c.fill();
      c.restore();
    }
  } else
    for (const l of legs) {
      c.lineWidth = 2.6;
      c.save();
      c.translate(l.fx, l.fy);
      c.rotate(-l.q * 0.7);
      c.beginPath();
      c.moveTo(-6, -3.4);
      c.lineTo(6, -3.4);
      c.stroke();
      c.restore();
    }
  // wool: a cloud of round curls
  c.save();
  c.translate(bx, by);
  c.rotate(tilt);
  const curls = Array.from({ length: s.n }, (_, k) => {
    const a = (k / s.n) * TAU + 0.2,
      q = s.r * r.range(0.88, 1.1);
    return [Math.cos(a) * (rx - q * 0.55), Math.sin(a) * (ry - q * 0.5), q, a];
  });
  if (fill) {
    c.beginPath();
    c.ellipse(0, 0, rx * 0.86, ry * 0.84, 0, 0, TAU);
    c.fill();
    for (const [x, y, q] of curls) {
      c.beginPath();
      disc(c, x, y, q);
      c.fill();
    }
    const a = Math.PI + s.tail * 0.6;
    c.beginPath();
    c.ellipse(Math.cos(a) * (rx + 6), Math.sin(a) * ry * 0.7 - 4, 13, 8.5, a * 0.6 + 0.4, 0, TAU);
    c.fill(); // tail
  } else if (line) {
    const spiral = (x, y, q, a, turn, turns = 1.2) => {
      c.beginPath();
      for (let t = 0; t <= 1; t += 0.05) {
        const b = a + turn * t * TAU * turns,
          e = q * (1 - t * 0.78);
        c.lineTo(x + Math.cos(b) * e, y + Math.sin(b) * e);
      }
      c.stroke();
    };
    c.lineWidth = 2.1;
    c.lineCap = 'round';
    curls.forEach(([x, y, q, a], k) => spiral(x * 0.94, y * 0.92, q * 0.62, a + Math.PI * (k % 2 ? 0.7 : 1.3), k % 2 ? 1 : -1, 1.05));
    for (let j = -1; j <= 1; j++)
      for (let k = -2; k <= 2; k++) {
        const x = (k + (j & 1) * 0.5) * 27 - 2,
          y = j * 18;
        if ((x / (rx - 25)) ** 2 + (y / (ry - 12)) ** 2 < 1) spiral(x, y, 8.6 * r.range(0.9, 1.1), r() * 7, r() < 0.5 ? 1 : -1, 1.05);
      }
  }
  c.restore();
  // head
  c.save();
  c.translate(hx, hy);
  c.scale(pose === 'back' ? -hs : hs, hs);
  c.rotate(ha);
  const tuft = () => {
    for (const [x, y, q] of pose === 'you'
      ? [
          [-10, -17, 9],
          [0, -21, 10.5],
          [10, -17, 9],
        ]
      : [
          [-15, -9, 10],
          [-8, -16, 10],
          [2, -15, 8.5],
        ]) {
      c.beginPath();
      disc(c, x, y, q);
      c.fill();
    }
  };
  if (pose === 'you') {
    // it has noticed you
    if (!line) {
      c.beginPath();
      c.ellipse(-22, -5, 13, 5.8, 0.42, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(22, -5, 13, 5.8, -0.42, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(0, -2, 15.5, 15, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(0, 10, 10.5, 12, 0, 0, TAU);
      c.fill();
      if (fill) tuft();
    } else {
      c.beginPath();
      disc(c, -7, -2, 3.5);
      disc(c, 7, -2, 3.5);
      c.fill();
      c.lineWidth = 2.6;
      c.beginPath();
      c.moveTo(-4, 11);
      c.lineTo(0, 14.5);
      c.lineTo(4, 11);
      c.moveTo(0, 14.5);
      c.lineTo(0, 18);
      c.stroke();
    }
  } else {
    if (!line) {
      c.beginPath();
      c.ellipse(0, 0, 19, 14.5, 0.16, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(14, 5, 12, 9.4, 0.3, 0, TAU);
      c.fill();
      c.save();
      c.translate(-10, 0);
      c.rotate(pose === 'back' ? 0.5 : 0.75);
      c.beginPath();
      c.ellipse(-9, 3, 14, 5.6, 0, 0, TAU);
      c.fill();
      c.restore();
      // a beard
      if (s.old) {
        c.beginPath();
        c.moveTo(6, 11);
        c.quadraticCurveTo(8, 27, 2, 32);
        c.quadraticCurveTo(17, 27, 18, 12);
        c.fill();
      }
      if (fill) tuft();
      if (s.horn) {
        c.lineWidth = 9.5;
        c.lineCap = 'round';
        c.beginPath();
        for (let t = 0; t <= 1; t += 0.04) {
          const a = -1.9 - t * 5.4,
            q = 19 * (1 - t * 0.62);
          c.lineTo(-9 + Math.cos(a) * q, 1 + Math.sin(a) * q);
        }
        c.stroke();
      }
    } else {
      c.lineWidth = 3;
      c.lineCap = 'round';
      c.beginPath();
      // asleep on its feet, or awake
      if (s.old || s.smile || i === 4) c.arc(5, -5, 4.8, 0.2, Math.PI - 0.2);
      else {
        disc(c, 5, -4.4, 3.4);
        c.fill();
        c.beginPath();
      }
      c.stroke();
      c.beginPath();
      c.arc(20, 3, 2, -0.6, 2);
      c.moveTo(22, 9);
      c.quadraticCurveTo(15, 12.5, 10, 9.5);
      c.stroke();
      if (s.horn) {
        c.lineWidth = 2.2;
        for (let t = 0.06; t < 0.95; t += 0.1) {
          const a = -1.9 - t * 5.4,
            q = 19 * (1 - t * 0.62),
            x = Math.cos(a),
            y = Math.sin(a);
          c.beginPath();
          c.moveTo(-9 + x * (q - 5), 1 + y * (q - 5));
          c.lineTo(-9 + x * (q + 5), 1 + y * (q + 5));
          c.stroke();
        }
      } else {
        c.save();
        c.translate(-10, 0);
        c.rotate(pose === 'back' ? 0.5 : 0.75);
        c.beginPath();
        c.moveTo(-3, 3);
        c.lineTo(-17, 3.6);
        c.stroke();
        c.restore();
      }
    }
  }
  c.restore();
  // the shader knows where the scarf is and paints it red
  if (s.old && fill) {
    c.lineWidth = 15;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(168, 62);
    c.lineTo(174, 100);
    c.stroke();
    c.lineWidth = 12;
    c.beginPath();
    c.moveTo(173, 98);
    c.lineTo(163, 126);
    c.stroke();
  }
  c.restore();
}
/** Where the scarf lies on the oldest sheep, in pixels of its cell (kept beside the drawing above). */
export const SCARF = (() => {
  const s = SHEEP[6],
    low = Math.max(...s.legs.map(([, a, b]) => s.body[1] + s.body[3] * 0.72 + Math.cos(a) * 21 + Math.cos(b) * 25)) + 5,
    d = GROUND - low;
  return [168, 62 + d, 174, 100 + d, 163, 126 + d];
})();

// Plum, not cherry: round petals without a notch, a crown of long stamens.
function petal(c, a, R, mode, squash = 1) {
  c.save();
  c.rotate(a);
  c.scale(1, squash);
  c.beginPath();
  if (mode === 'line') {
    c.arc(R * 0.62, 0, R * 0.41, -2.3, 2.3);
    c.lineWidth = 2;
  } else {
    c.ellipse(R * 0.6, 0, R * 0.42, R * 0.4, 0, 0, TAU);
    c.fill();
  }
  c.restore();
}
function blossom(c, x, y, R, turn, mode, side = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.scale(1, 1 - side * 0.45);
  if (mode === 'fill') for (let k = 0; k < 5; k++) petal(c, (k / 5) * TAU, R, mode);
  if (mode === 'fill') {
    c.beginPath();
    disc(c, 0, 0, R * 0.3);
    c.fill();
  }
  if (mode === 'gold') {
    c.beginPath();
    disc(c, 0, 0, R * 0.105);
    c.fill();
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * TAU + 0.2,
        q = R * (k % 3 ? 0.4 : 0.52);
      c.beginPath();
      disc(c, Math.cos(a) * q, Math.sin(a) * q, Math.max(1.6, R * 0.04));
      c.fill();
    }
  }
  if (mode === 'line') {
    c.lineCap = 'round';
    c.lineWidth = Math.max(1.7, R * 0.034);
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * TAU + 0.2,
        q = R * (k % 3 ? 0.4 : 0.52);
      c.beginPath();
      c.moveTo(Math.cos(a) * R * 0.13, Math.sin(a) * R * 0.13);
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
      c.stroke();
    }
    c.lineWidth = Math.max(2.2, R * 0.045);
    for (let k = 0; k < 5; k++) {
      const a = ((k + 0.5) / 5) * TAU;
      c.beginPath();
      c.moveTo(Math.cos(a) * R * 0.27, Math.sin(a) * R * 0.27);
      c.quadraticCurveTo(Math.cos(a + 0.1) * R * 0.5, Math.sin(a + 0.1) * R * 0.5, Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72);
      c.stroke();
    }
  }
  c.restore();
}
function bud(c, x, y, R, turn, mode) {
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  if (mode === 'fill') {
    c.beginPath();
    disc(c, 0, 0, R);
    disc(c, -R * 0.75, 0, R * 0.62);
    c.fill();
  }
  if (mode === 'gold') {
    c.beginPath();
    c.moveTo(-R * 1.5, -R * 0.3);
    c.quadraticCurveTo(-R * 0.6, -R * 1.02, R * 0.16, -R * 0.62);
    c.quadraticCurveTo(-R * 0.34, 0, R * 0.16, R * 0.62);
    c.quadraticCurveTo(-R * 0.6, R * 1.02, -R * 1.5, R * 0.3);
    c.fill();
  }
  if (mode === 'line') {
    c.lineWidth = 2;
    c.beginPath();
    c.arc(R * 0.2, -R * 0.5, R * 0.9, 0.5, 1.9);
    c.stroke();
  }
  c.restore();
}
function art(c, id, mode) {
  if (id === ART.front) blossom(c, CW / 2, CH / 2, 72, -0.4, mode);
  if (id === ART.side) blossom(c, CW / 2, CH / 2, 72, 0.5, mode, 0.75);
  if (id === ART.bud) {
    bud(c, 84, 84, 30, -0.5, mode);
    if (mode === 'fill') {
      c.beginPath();
      c.ellipse(186, 92, 34, 26, 0.5, 0, TAU);
      c.fill();
    }
    if (mode === 'line') {
      c.lineWidth = 2.4;
      c.beginPath();
      c.moveTo(160, 78);
      c.quadraticCurveTo(186, 84, 208, 104);
      c.stroke();
    }
  }
  if (id === ART.sprig) {
    // an old branch with young flowers
    if (mode === 'fill' || mode === 'gold') {
      const limb = (pts, w0, w1) => {
        c.beginPath();
        const L = [],
          Q = [];
        pts.forEach(([x, y], k) => {
          const a = pts[Math.max(0, k - 1)],
            b = pts[Math.min(pts.length - 1, k + 1)],
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            l = Math.hypot(dx, dy),
            w = (w0 + ((w1 - w0) * k) / (pts.length - 1)) / 2;
          L.push([x - (dy / l) * w, y + (dx / l) * w]);
          Q.unshift([x + (dy / l) * w, y - (dx / l) * w]);
        });
        [...L, ...Q].forEach(([x, y]) => c.lineTo(x, y));
        c.closePath();
        c.fill();
      };
      limb(
        [
          [14, 150],
          [44, 134],
          [62, 116],
          [98, 104],
          [118, 82],
          [156, 72],
          [186, 48],
          [214, 42],
        ],
        15,
        5,
      );
      limb(
        [
          [98, 104],
          [112, 112],
          [146, 116],
          [172, 108],
          [206, 116],
        ],
        9,
        3.6,
      );
      limb(
        [
          [62, 116],
          [64, 92],
          [78, 66],
          [76, 46],
        ],
        8,
        3.4,
      );
      limb(
        [
          [156, 72],
          [160, 52],
          [152, 34],
        ],
        6,
        3,
      );
    }
    blossom(c, 118, 62, 30, 0.4, mode);
    blossom(c, 178, 92, 33, -0.7, mode);
    blossom(c, 60, 74, 24, 1.2, mode, 0.7);
    blossom(c, 206, 38, 24, 0.1, mode, 0.5);
    bud(c, 74, 34, 10, -1.4, mode);
    bud(c, 216, 122, 9.5, 0.4, mode);
    bud(c, 148, 26, 8.5, -1.7, mode);
  }
  if (id === ART.sign && mode === 'fill') {
    // 未, the sheep of the twelve branches, cut with a chisel
    c.lineCap = 'round';
    c.lineJoin = 'round';
    const s = (w, ...p) => {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(p[0], p[1]);
      if (p.length === 6) c.quadraticCurveTo(p[2], p[3], p[4], p[5]);
      else c.lineTo(p[2], p[3]);
      c.stroke();
    };
    s(11, 98, 54, 158, 51);
    s(12, 80, 82, 176, 79);
    s(12, 128, 24, 128, 146);
    s(10, 124, 86, 108, 118, 78, 136);
    s(11.5, 132, 86, 148, 116, 180, 134);
  }
}

/** Paint and measure everything, a cell at a time so the page never stutters. Resolves to a texture. */
export async function paintMakie(pause) {
  const W = CW * COLS,
    H = CH * ROWS,
    out = new Float32Array(W * H * 4).fill(-24),
    c = paper(CW, CH);
  let t0 = performance.now();
  for (let id = 0; id < 12; id++)
    for (let ch = 0; ch < 4; ch++) {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, CW, CH);
      c.fillStyle = c.strokeStyle = '#fff';
      const mode = ['fill', 'line', 'gold', 'fill'][ch];
      if (id < 7) sheep(c, SHEEP[id], id, mode, ch === 3);
      else art(c, id, mode);
      const px = c.getImageData(0, 0, CW, CH).data,
        d = distanceField((i) => px[i * 4 + 3] / 255, CW, CH),
        x0 = (id % COLS) * CW,
        y0 = Math.floor(id / COLS) * CH;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) out[((y0 + y) * W + x0 + x) * 4 + ch] = clamp(d[y * CW + x], -24, 24);
      if (performance.now() - t0 > 6) {
        await pause();
        t0 = performance.now();
      }
    }
  return fieldTexture(out, W, H, 4);
}
