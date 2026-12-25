// The outlines of the stamps, and what is cut into them besides the writing. Everything lives in a box from -1 to 1, y down.
//   path(c)      the outline; several closed curves may overlap or leave holes (filled with the non-zero rule)
//   box          [x, y, w, h] where the writing goes     rows: 'v' one under another (default), 'h' right to left
//   cut(c, seed) ornament in white on nothing: strokes and dots that are carved like the writing. It stays clear of the characters
//   frame        [distance from the edge, width] of the line that runs along inside the outline; null for none
//   cells        own places for the characters: [x, y, w, h, turn] in reading order
const TAU = Math.PI * 2;
const P = (a, r, x = 0, y = 0) => [x + Math.cos(a) * r, y + Math.sin(a) * r];
let least = 0;
/** At small sizes no line may be thinner than this. */ export const finest = (w) => {
  least = w;
};
const line = (c, w, ...pts) => {
  c.lineWidth = Math.max(w, least);
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};
const curve = (c, w, x0, y0, cx, cy, x1, y1) => {
  c.lineWidth = Math.max(w, least);
  c.beginPath();
  c.moveTo(x0, y0);
  c.quadraticCurveTo(cx, cy, x1, y1);
  c.stroke();
};
const dot = (c, x, y, r) => {
  c.beginPath();
  c.arc(x, y, Math.max(r, least * 0.6), 0, TAU);
  c.fill();
};
/** One closed curve through polar points. */
const polar = (c, r, n = 240) => {
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU - TAU / 4,
      [x, y] = P(a, r(a + TAU / 4, i / n));
    if (i) c.lineTo(x, y);
    else c.moveTo(x, y);
  }
  c.closePath();
};
/** The left half is the right half, mirrored: pts are cubic segments [cx1, cy1, cx2, cy2, x, y] from the top down. */
const mirrored = (c, x0, y0, segs) => {
  c.moveTo(x0, y0);
  for (const s of segs) c.bezierCurveTo(...s);
  const [x, y] = segs.at(-1).slice(4);
  if (x) c.lineTo(-x, y);
  for (let i = segs.length - 1; i >= 0; i--) {
    const s = segs[i],
      [ex, ey] = i ? [segs[i - 1][4], segs[i - 1][5]] : [x0, y0];
    c.bezierCurveTo(-s[2], s[3], -s[0], s[1], -ex, ey);
  }
  c.closePath();
};
/** A pointed leaf from a to b, w wide. */
const blade = (c, ax, ay, bx, by, w) => {
  const mx = (ax + bx) / 2,
    my = (ay + by) / 2,
    l = Math.hypot(bx - ax, by - ay),
    nx = (-(by - ay) / l) * w,
    ny = ((bx - ax) / l) * w;
  c.moveTo(ax, ay);
  c.quadraticCurveTo(mx + nx, my + ny, bx, by);
  c.quadraticCurveTo(mx - nx, my - ny, ax, ay);
  c.closePath();
};

export const SHAPES = {
  round: {
    path(c) {
      c.arc(0, 0, 0.96, 0, TAU);
    },
    box: [-0.6, -0.64, 1.2, 1.28],
    frame: [0.085, 0.045],
  },
  square: {
    path(c) {
      const q = 0.9,
        b = 0.025;
      c.moveTo(-q, -q + 0.1);
      c.quadraticCurveTo(-q, -q, -q + 0.1, -q);
      c.quadraticCurveTo(0, -q - b, q - 0.08, -q);
      c.quadraticCurveTo(q, -q, q, -q + 0.08);
      c.quadraticCurveTo(q + b, 0, q, q - 0.1);
      c.quadraticCurveTo(q, q, q - 0.1, q);
      c.quadraticCurveTo(0, q + b, -q + 0.08, q);
      c.quadraticCurveTo(-q, q, -q, q - 0.08);
      c.quadraticCurveTo(-q - b, 0, -q, -q + 0.1);
    },
    box: [-0.68, -0.68, 1.36, 1.36],
    frame: [0.085, 0.05],
  },
  gourd: {
    path(c) {
      mirrored(c, 0.05, -0.84, [
        [0.28, -0.84, 0.43, -0.68, 0.42, -0.47],
        [0.41, -0.28, 0.25, -0.24, 0.25, -0.13],
        [0.26, -0.03, 0.69, 0.04, 0.69, 0.42],
        [0.69, 0.78, 0.36, 0.96, 0, 0.96],
      ]);
      c.moveTo(-0.055, -0.8);
      c.lineTo(-0.05, -0.93);
      c.quadraticCurveTo(-0.02, -1, 0.1, -1.01);
      c.lineTo(0.12, -0.95);
      c.quadraticCurveTo(0.05, -0.93, 0.055, -0.8);
      c.closePath();
    },
    box: [-0.42, 0, 0.84, 0.8],
    cells: [
      [-0.25, -0.69, 0.5, 0.44],
      [-0.42, 0.06, 0.84, 0.72],
    ],
    frame: [0.06, 0.034],
    // the cord round its waist
    cut(c) {
      for (const [y, w] of [
        [-0.12, 0.17],
        [-0.055, 0.2],
      ])
        curve(c, 0.034, -w, y - 0.012, 0, y + 0.03, w, y - 0.012);
    },
  },
  cloud: {
    path(c) {
      c.moveTo(-0.62, 0.62);
      c.bezierCurveTo(-1.08, 0.62, -1.1, 0.06, -0.72, -0.02);
      c.bezierCurveTo(-0.86, -0.42, -0.5, -0.68, -0.24, -0.5);
      c.bezierCurveTo(-0.1, -0.9, 0.46, -0.86, 0.5, -0.42);
      c.bezierCurveTo(0.84, -0.5, 1.02, -0.18, 0.86, 0.04);
      c.bezierCurveTo(1.1, 0.2, 1.02, 0.6, 0.7, 0.62);
      c.bezierCurveTo(0.6, 0.82, 0.3, 0.82, 0.16, 0.66);
      c.bezierCurveTo(0.02, 0.84, -0.34, 0.84, -0.42, 0.64);
      c.closePath();
    },
    box: [-0.5, -0.46, 1.02, 1.0],
    frame: [0.066, 0.036],
    cut(c) {
      c.lineWidth = 0.05;
      for (const [x, y, r, a, b] of [
        [-0.68, 0.3, 0.16, 2.2, 6.6],
        [0.72, 0.31, 0.15, -3.4, 1.1],
        [0.62, -0.2, 0.12, -3.3, 1.4],
      ]) {
        c.beginPath();
        c.arc(x, y, r, a, b);
        c.stroke();
        c.beginPath();
        c.arc(x, y, r * 0.42, a + 0.4, b);
        c.stroke();
      }
    },
  },
  coin: {
    path(c) {
      c.arc(0, 0, 0.96, 0, TAU);
      c.closePath();
      c.moveTo(0.225, 0);
      c.arc(0, 0, 0.225, 0, TAU, true);
    },
    box: [-0.6, -0.64, 1.2, 1.28],
    frame: [0.1, 0.052],
    cells: [
      [-0.26, -0.78, 0.52, 0.47],
      [-0.26, 0.31, 0.52, 0.47],
    ],
    sides: ['五', '円'], // go-en on the coin, go-en in the wish
  },
  fan: {
    path(c) {
      const y = 0.66,
        a = 0.98;
      c.arc(0, y, 1.3, -TAU / 4 - a, -TAU / 4 + a);
      c.lineTo(...P(-TAU / 4 + a, 0.4, 0, y));
      c.arc(0, y, 0.4, -TAU / 4 + a, -TAU / 4 + 0.42, true);
      c.lineTo(0.05, y + 0.07);
      c.quadraticCurveTo(0, y + 0.12, -0.05, y + 0.07);
      c.lineTo(...P(-TAU / 4 - 0.42, 0.4, 0, y));
      c.arc(0, y, 0.4, -TAU / 4 - 0.42, -TAU / 4 - a, true);
      c.closePath();
    },
    box: [-0.37, -0.52, 0.74, 0.7],
    cells: [
      [0.08, -0.5, 0.52, 0.62, 0.3],
      [-0.6, -0.5, 0.52, 0.62, -0.3],
    ],
    frame: [0.052, 0.03],
    cut(c) {
      const y = 0.66;
      for (let i = -4; i <= 4; i++) {
        const a = -TAU / 4 + i * 0.196;
        line(c, 0.02, P(a, 0.44, 0, y), P(a, 1.24, 0, y));
      }
      c.lineWidth = 0.035;
      c.beginPath();
      c.arc(0, y, 0.47, -TAU / 4 - 0.93, -TAU / 4 + 0.93);
      c.stroke();
      for (let i = -2; i <= 2; i++) line(c, 0.026, [0, y + 0.05], P(-TAU / 4 + i * 0.15, 0.4, 0, y));
    },
  },
  hexagon: {
    path(c) {
      for (let i = 0; i < 6; i++) {
        const [x, y] = P((i / 6) * TAU - TAU / 4, 0.98);
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.closePath();
    },
    box: [-0.5, -0.56, 1.0, 1.12],
    frame: [0.075, 0.042],
    frames: [
      [0.075, 0.042],
      [0.175, 0.022],
    ],
  },
  blossom: {
    path(c) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - TAU / 4,
          q = (r, o) => P(a + o, r);
        if (!i) c.moveTo(...q(0.5, -TAU / 10));
        c.bezierCurveTo(...q(0.78, -0.76), ...q(1.02, -0.42), ...q(0.99, -0.1));
        c.lineTo(...q(0.85, 0));
        c.lineTo(...q(0.99, 0.1));
        c.bezierCurveTo(...q(1.02, 0.42), ...q(0.78, 0.76), ...q(0.5, TAU / 10));
      }
      c.closePath();
    },
    box: [-0.42, -0.44, 0.84, 0.86],
    frame: [0.06, 0.032],
    cut(c) {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - TAU / 4;
        for (const [o, r0, r1] of [
          [0, 0.5, 0.74],
          [-0.13, 0.5, 0.68],
          [0.13, 0.5, 0.68],
        ]) {
          line(c, 0.02, P(a + o, r0), P(a + o * 1.12, r1));
          dot(c, ...P(a + o * 1.14, r1 + 0.02), 0.032);
        }
      }
    },
  },
  bell: {
    path(c) {
      mirrored(c, 0.1, -0.72, [
        [0.36, -0.72, 0.5, -0.56, 0.51, -0.26],
        [0.52, 0.1, 0.55, 0.5, 0.62, 0.78],
        [0.64, 0.84, 0.66, 0.9, 0.64, 0.95],
      ]);
      c.moveTo(0.24, -0.7);
      c.bezierCurveTo(0.26, -1.04, -0.26, -1.04, -0.24, -0.7);
      c.lineTo(-0.13, -0.7);
      c.bezierCurveTo(-0.15, -0.92, 0.15, -0.92, 0.13, -0.7);
      c.closePath();
    },
    box: [-0.36, -0.52, 0.72, 0.98],
    frame: [0.055, 0.03],
    cut(c) {
      for (const [y, w] of [
        [0.55, 0.52],
        [0.64, 0.54],
      ])
        curve(c, 0.03, -w, y, 0, y + 0.05, w, y);
      for (let i = 0; i < 8; i++) dot(c, ...P((i / 8) * TAU, 0.052, 0, 0.775), 0.022);
      dot(c, 0, 0.775, 0.026);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) dot(c, s * (0.2 + i * 0.13), 0.79 - i * 0.008, 0.019);
    },
  },
  hat: {
    path(c) {
      c.moveTo(0, -0.66);
      c.bezierCurveTo(0.12, -0.64, 0.4, -0.28, 0.98, 0.3);
      c.bezierCurveTo(1.02, 0.36, 0.98, 0.42, 0.9, 0.45);
      c.bezierCurveTo(0.44, 0.62, -0.44, 0.62, -0.9, 0.45);
      c.bezierCurveTo(-0.98, 0.42, -1.02, 0.36, -0.98, 0.3);
      c.bezierCurveTo(-0.4, -0.28, -0.12, -0.64, 0, -0.66);
      c.closePath();
    },
    box: [-0.36, -0.28, 0.72, 0.7],
    frame: [0.05, 0.026],
    cut(c) {
      for (let i = -6; i <= 6; i++) {
        const e = i / 6.4;
        curve(c, 0.02, i * 0.012, -0.56, e * 0.36, -0.12, e * 0.98, 0.52 - Math.abs(e) ** 2 * 0.2);
      }
      for (const t of [0.22, 0.42, 0.62, 0.82]) curve(c, 0.018, -0.9 * t, -0.62 + t * 0.98, 0, -0.62 + t * 1.34, 0.9 * t, -0.62 + t * 0.98);
    },
  },
  flame: {
    path(c) {
      c.moveTo(0.1, -1);
      c.bezierCurveTo(0.1, -0.72, 0.5, -0.62, 0.46, -0.26);
      c.bezierCurveTo(0.56, -0.34, 0.6, -0.48, 0.56, -0.64);
      c.bezierCurveTo(0.86, -0.34, 0.92, 0.06, 0.82, 0.4);
      c.bezierCurveTo(0.72, 0.76, 0.38, 0.97, 0, 0.97);
      c.bezierCurveTo(-0.44, 0.97, -0.8, 0.7, -0.82, 0.26);
      c.bezierCurveTo(-0.83, -0.04, -0.66, -0.2, -0.62, -0.5);
      c.bezierCurveTo(-0.5, -0.4, -0.44, -0.3, -0.42, -0.16);
      c.bezierCurveTo(-0.24, -0.4, -0.26, -0.76, 0.1, -1);
      c.closePath();
    },
    box: [-0.46, -0.12, 0.94, 0.92],
    frame: [0.06, 0.036],
    cut(c) {
      curve(c, 0.04, 0.06, -0.72, 0.26, -0.5, 0.14, -0.26);
      curve(c, 0.034, -0.08, -0.46, -0.02, -0.36, -0.08, -0.22);
      curve(c, 0.034, 0.64, -0.28, 0.72, -0.1, 0.66, 0.06);
    },
  },
  leaf: {
    path(c) {
      c.moveTo(-0.02, -1);
      const n = 7,
        side = (s) => {
          for (let i = 1; i <= n; i++) {
            const t = i / n,
              w = 0.7 * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.03)) ** 0.8,
              y = -1 + t * 1.68;
            c.quadraticCurveTo(s * (w + 0.1), y - 0.17, s * (i === n ? 0.05 : w), y);
            if (i < n) c.lineTo(s * (w - 0.055), y + 0.022);
          }
        };
      side(1);
      c.quadraticCurveTo(0.06, 0.84, 0.13, 0.97);
      c.lineTo(0.03, 1);
      c.quadraticCurveTo(-0.05, 0.86, -0.05, 0.68);
      c.closePath();
      c.moveTo(-0.02, -1);
      side(-1);
      c.lineTo(0.05, 0.68);
      c.closePath();
    },
    box: [-0.42, -0.46, 0.84, 0.84],
    frame: null,
    cut(c) {
      curve(c, 0.034, 0, -0.86, -0.02, 0, 0.03, 0.8);
      for (let i = 0; i < 6; i++)
        for (const s of [-1, 1]) {
          const y = -0.56 + i * 0.2;
          curve(c, 0.022, 0, y + 0.12, s * 0.24, y + 0.06, s * (0.5 - Math.abs(i - 2.4) * 0.075), y - 0.1);
        }
    },
  },
  /** The leaf of the fatsia (yatsude), which makes the fan a tengu raises the wind with. */
  yatsude: {
    path(c) {
      for (let i = 0; i < 9; i++) {
        const a = -TAU / 4 + (i - 4) * 0.52,
          r = 1 - 0.045 * Math.abs(i - 4),
          o = [Math.cos(a), Math.sin(a) + 0.12],
          w = 0.27;
        blade(c, o[0] * 0.05, 0.12 + (o[1] - 0.12) * 0.05, o[0] * r, 0.12 + (o[1] - 0.12) * r, w);
      }
      c.moveTo(0.52, 0.12);
      c.arc(0, 0.12, 0.52, 0, TAU);
      c.closePath();
      c.moveTo(-0.055, 0.5);
      c.lineTo(-0.045, 1.02);
      c.lineTo(0.045, 1.02);
      c.lineTo(0.055, 0.5);
      c.closePath();
    },
    box: [-0.36, -0.36, 0.72, 0.94],
    frame: null,
    cut(c) {
      for (let i = 0; i < 9; i++) {
        const a = -TAU / 4 + (i - 4) * 0.52;
        line(c, 0.024, P(a, 0.16, 0, 0.12), P(a, 0.86 - 0.045 * Math.abs(i - 4), 0, 0.12));
      }
    },
  },
  lantern: {
    path(c) {
      c.moveTo(-0.38, -0.7);
      c.bezierCurveTo(-0.86, -0.5, -0.86, 0.5, -0.38, 0.72);
      c.lineTo(0.38, 0.72);
      c.bezierCurveTo(0.86, 0.5, 0.86, -0.5, 0.38, -0.7);
      c.closePath();
      for (const [x, y, w, h] of [
        [-0.4, -0.88, 0.8, 0.13],
        [-0.34, 0.775, 0.68, 0.12],
      ])
        c.rect(x, y, w, h);
      c.moveTo(-0.17, -0.87);
      c.bezierCurveTo(-0.17, -1.05, 0.17, -1.05, 0.17, -0.87);
      c.lineTo(0.1, -0.87);
      c.bezierCurveTo(0.1, -0.97, -0.1, -0.97, -0.1, -0.87);
      c.closePath();
    },
    box: [-0.36, -0.52, 0.72, 1.06],
    frame: null,
    cut(c) {
      for (let i = 0; i < 9; i++) {
        const y = -0.56 + i * 0.142,
          w = 0.76 * Math.sqrt(1 - (y / 1.05) ** 2) - 0.02,
          sag = 0.035 * (y / 0.6);
        curve(c, 0.022, -w, y, 0, y + sag, w, y);
      }
    },
  },
  /** Yukiwa (雪輪), the snow of crests and kimono: a round with six bites taken out of it. */
  flake: {
    path(c) {
      polar(
        c,
        (a) => {
          const k = Math.abs(((((a / (TAU / 6)) % 1) + 1) % 1) - 0.5);
          return 0.97 - 0.2 * Math.sqrt(Math.max(0, 1 - (k / 0.088) ** 2)) - 0.035 * (1 - k * 2) ** 2;
        },
        360,
      );
    },
    box: [-0.4, -0.54, 0.8, 1.08],
    frame: [0.06, 0.036],
    cut(c) {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU - TAU / 4;
        line(c, 0.026, P(a, 0.56), P(a, 0.82));
        for (const [r, l] of [
          [0.66, 0.1],
          [0.75, 0.07],
        ])
          for (const s of [-1, 1]) line(c, 0.02, P(a, r - 0.02), P(a + s * (l / r), r + l * 0.62));
      }
    },
  },
  umbrella: {
    path(c) {
      c.moveTo(-0.98, 0.2);
      c.bezierCurveTo(-0.94, -0.4, -0.5, -0.82, -0.05, -0.86);
      c.lineTo(-0.045, -1);
      c.lineTo(0.045, -1);
      c.lineTo(0.05, -0.86);
      c.bezierCurveTo(0.5, -0.82, 0.94, -0.4, 0.98, 0.2);
      for (const [a, b] of [
        [0.98, 0.6],
        [0.6, 0.2],
        [0.2, -0.2],
        [-0.2, -0.6],
        [-0.6, -0.98],
      ])
        c.quadraticCurveTo((a + b) / 2, 0.07 - 0.05 * Math.abs(a + b) * 0.2, b, 0.2 + (Math.abs(b) < 0.9 ? 0.05 : 0));
      c.closePath();
      c.moveTo(-0.045, 0.1);
      c.lineTo(-0.045, 0.9);
      c.quadraticCurveTo(-0.04, 1, 0.06, 0.99);
      c.quadraticCurveTo(0.17, 0.96, 0.15, 0.82);
      c.lineTo(0.09, 0.82);
      c.quadraticCurveTo(0.1, 0.9, 0.055, 0.91);
      c.quadraticCurveTo(0.045, 0.9, 0.045, 0.1);
      c.closePath();
    },
    box: [-0.36, -0.66, 0.72, 0.72],
    frame: [0.05, 0.028],
    cut(c) {
      for (const x of [-0.6, -0.2, 0.2, 0.6]) curve(c, 0.022, x * 0.06, -0.8, x * 0.94, -0.46, x, 0.2);
      curve(c, 0.018, -0.86, -0.14, 0, -0.36, 0.86, -0.14);
    },
  },
  whirl: {
    path(c) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - TAU / 4,
          s = TAU / n,
          q = (r, o) => P(a + o * s, r);
        if (!i) c.moveTo(...q(0.72, 0));
        c.bezierCurveTo(...q(0.76, 0.3), ...q(0.86, 0.62), ...q(1.0, 0.9));
        c.bezierCurveTo(...q(0.93, 0.98), ...q(0.82, 1.04), ...q(0.72, 1));
      }
      c.closePath();
    },
    box: [-0.42, -0.5, 0.84, 1.0],
    frame: null,
    cut(c) {
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU - TAU / 4,
          s = TAU / n;
        for (const [r0, r1, o] of [
          [0.54, 0.84, 0.05],
          [0.6, 0.72, -0.2],
        ]) {
          c.lineWidth = 0.034;
          c.beginPath();
          for (let j = 0; j <= 16; j++) {
            const t = j / 16,
              [x, y] = P(a + (o + t * 0.9) * s, r0 + (r1 - r0) * t ** 1.6);
            if (j) c.lineTo(x, y);
            else c.moveTo(x, y);
          }
          c.stroke();
        }
      }
    },
  },
  ball: {
    path(c) {
      c.arc(0, 0, 0.96, 0, TAU);
    },
    box: [-0.36, -0.38, 0.72, 0.76],
    frame: [0.055, 0.034],
    cut(c) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU - TAU / 16;
        for (const k of [0.62, 0.7, 0.78]) {
          const [x0, y0] = P(a, k + 0.06),
            [x1, y1] = P(a + TAU / 4, k + 0.06),
            [cx, cy] = P(a + TAU / 8, k * 0.52 + 0.1);
          curve(c, 0.019, x0, y0, cx, cy, x1, y1);
        }
      }
    },
  },
  bamboo: {
    path(c) {
      const w = 0.36;
      for (const [y0, y1] of [
        [-0.98, -0.62],
        [-0.585, 0.12],
        [0.155, 0.96],
      ]) {
        c.moveTo(-w - 0.035, y0);
        c.lineTo(w + 0.035, y0);
        c.bezierCurveTo(w - 0.02, y0 + 0.09, w - 0.02, y1 - 0.09, w + 0.035, y1);
        c.lineTo(-w - 0.035, y1);
        c.bezierCurveTo(-w + 0.02, y1 - 0.09, -w + 0.02, y0 + 0.09, -w - 0.035, y0);
        c.closePath();
      }
      for (const [x, y, x1, y1, q] of [
        [0.36, -0.6, 0.99, -0.86, 0.1],
        [0.36, -0.6, 1.0, -0.5, 0.11],
        [0.36, -0.6, 0.8, -0.2, 0.1],
        [-0.36, 0.14, -0.98, 0.0, 0.11],
        [-0.36, 0.14, -0.86, 0.46, 0.1],
      ])
        blade(c, x, y, x1, y1, q);
    },
    box: [-0.27, -0.55, 0.54, 1.3],
    cells: [
      [-0.27, -0.525, 0.54, 0.59],
      [-0.27, 0.24, 0.54, 0.62],
    ],
    frame: null,
    cut(c) {
      for (const [x, y, x1, y1] of [
        [0.44, -0.63, 0.86, -0.8],
        [0.45, -0.59, 0.88, -0.52],
        [0.42, -0.54, 0.7, -0.29],
        [-0.45, 0.12, -0.86, 0.03],
        [-0.42, 0.18, -0.76, 0.39],
      ])
        line(c, 0.018, [x, y], [x1, y1]);
      curve(c, 0.022, -0.26, -0.9, -0.24, -0.8, -0.26, -0.7);
    },
  },
  star: {
    path(c) {
      polar(
        c,
        (a) => {
          const k = Math.abs(((((a / (TAU / 5)) % 1) + 1) % 1) - 0.5) * 2;
          return 0.56 + 0.43 * (k < 1 ? k ** 1.75 : 1) - 0.03 * smooth(0.9, 1, k);
        },
        300,
      );
    },
    box: [-0.38, -0.36, 0.76, 0.76],
    frame: [0.056, 0.032],
    // six, close together
    cut(c) {
      for (const [x, y, r] of [
        [-0.02, -0.72, 0.042],
        [0.66, -0.23, 0.036],
        [0.42, 0.58, 0.045],
        [-0.43, 0.56, 0.034],
        [-0.67, -0.2, 0.045],
        [0.1, -0.55, 0.024],
      ])
        dot(c, x, y, r);
    },
  },
  sail: {
    path(c) {
      c.moveTo(-0.66, -0.82);
      c.bezierCurveTo(-0.3, -0.75, 0.3, -0.75, 0.66, -0.82);
      c.bezierCurveTo(0.8, -0.44, 0.8, 0.02, 0.62, 0.34);
      c.bezierCurveTo(0.3, 0.26, -0.3, 0.26, -0.62, 0.34);
      c.bezierCurveTo(-0.8, 0.02, -0.8, -0.44, -0.66, -0.82);
      c.closePath();
      c.moveTo(-0.98, 0.36);
      c.bezierCurveTo(-0.86, 0.5, -0.74, 0.47, -0.62, 0.46);
      c.lineTo(0.6, 0.46);
      c.bezierCurveTo(0.76, 0.47, 0.88, 0.42, 1.0, 0.24);
      c.bezierCurveTo(0.98, 0.62, 0.74, 0.92, 0.5, 0.94);
      c.lineTo(-0.52, 0.94);
      c.bezierCurveTo(-0.78, 0.92, -0.94, 0.66, -0.98, 0.36);
      c.closePath();
      c.rect(-0.03, -1, 0.06, 0.24);
    },
    box: [-0.38, -0.66, 0.76, 0.86],
    frame: [0.05, 0.028],
    cut(c) {
      for (const x of [-0.5, 0.5]) curve(c, 0.022, x, -0.72, x * 1.16, -0.24, x * 0.98, 0.26);
      for (let i = 0; i < 5; i++) {
        const x = -0.6 + i * 0.3;
        c.lineWidth = 0.028;
        for (const r of [0.13, 0.065]) {
          c.beginPath();
          c.arc(x, 0.87, r, Math.PI * 1.04, Math.PI * 1.96);
          c.stroke();
        }
      }
    },
  },
  bowl: {
    path(c) {
      c.moveTo(-0.96, -0.5);
      c.bezierCurveTo(-0.6, -0.56, 0.5, -0.5, 0.95, -0.54);
      c.bezierCurveTo(0.98, 0.1, 0.72, 0.52, 0.4, 0.62);
      c.lineTo(0.44, 0.82);
      c.quadraticCurveTo(0, 0.87, -0.43, 0.82);
      c.lineTo(-0.39, 0.62);
      c.bezierCurveTo(-0.74, 0.5, -0.98, 0.1, -0.96, -0.5);
      c.closePath();
    },
    box: [-0.62, -0.32, 1.24, 0.68],
    rows: 'h',
    frame: [0.05, 0.028],
    cut(c) {
      curve(c, 0.026, -0.36, 0.63, 0, 0.67, 0.37, 0.63);
    },
    /** Where it was broken: mended in gold, not in red. */
    gold: [
      [
        [-0.4, -0.54],
        [-0.3, -0.3],
        [-0.38, -0.12],
        [-0.16, 0.12],
        [-0.2, 0.36],
        [0.02, 0.62],
      ],
      [
        [-0.38, -0.12],
        [-0.66, 0.0],
        [-0.84, 0.02],
      ],
      [
        [-0.16, 0.12],
        [0.16, 0.02],
        [0.34, -0.18],
        [0.62, -0.26],
        [0.9, -0.22],
      ],
      [
        [0.34, -0.18],
        [0.36, -0.52],
      ],
    ],
  },
  ghost: {
    path(c) {
      c.moveTo(0.2, -0.14);
      c.bezierCurveTo(0.42, 0.1, 0.62, 0.46, 0.74, 0.84);
      for (const [cx, cy, x, y] of [
        [0.62, 0.98, 0.48, 0.86],
        [0.38, 0.76, 0.24, 0.9],
        [0.1, 1.02, -0.02, 0.9],
        [-0.14, 0.78, -0.27, 0.91],
        [-0.4, 1.02, -0.52, 0.86],
        [-0.62, 0.76, -0.74, 0.86],
      ])
        c.quadraticCurveTo(cx, cy, x, y);
      c.bezierCurveTo(-0.62, 0.46, -0.42, 0.1, -0.2, -0.14);
      c.closePath();
      c.moveTo(0.43, -0.5);
      c.arc(0, -0.5, 0.43, 0, TAU);
      c.closePath();
      c.rect(-0.02, -1.02, 0.04, 0.14);
    },
    box: [-0.32, 0.06, 0.64, 0.66],
    frame: null,
    cut(c) {
      c.lineWidth = 0.05;
      curve(c, 0.055, -0.25, -0.13, 0, -0.06, 0.25, -0.13);
      dot(c, -0.15, -0.53, 0.05);
      dot(c, 0.15, -0.53, 0.05);
      curve(c, 0.034, -0.11, -0.35, 0, -0.27, 0.11, -0.35);
    },
  },
  /** Not among the secrets: small seals that keep the others company, and a visitor's own. */
  slab: {
    path(c) {
      c.moveTo(-0.36, -0.98);
      c.quadraticCurveTo(0, -1, 0.36, -0.98);
      c.quadraticCurveTo(0.42, -0.98, 0.42, -0.9);
      c.quadraticCurveTo(0.44, 0, 0.42, 0.9);
      c.quadraticCurveTo(0.42, 0.98, 0.36, 0.98);
      c.quadraticCurveTo(0, 1, -0.36, 0.98);
      c.quadraticCurveTo(-0.42, 0.98, -0.42, 0.9);
      c.quadraticCurveTo(-0.44, 0, -0.42, -0.9);
      c.quadraticCurveTo(-0.42, -0.98, -0.36, -0.98);
    },
    box: [-0.29, -0.84, 0.58, 1.68],
    frame: [0.05, 0.03],
  },
  oval: {
    path(c) {
      c.ellipse(0, 0, 0.6, 0.97, 0, 0, TAU);
    },
    box: [-0.36, -0.7, 0.72, 1.4],
    frame: [0.055, 0.034],
  },
};
function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
