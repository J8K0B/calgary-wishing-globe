// Pictures cut into the stamps of those pages where the brush writes a single character: there the stone would only repeat
// what the ink says. White is what the knife took away; `keep` leaves red standing inside the white. Units as in shapes.js.
const TAU = Math.PI * 2;
const keep = (c, f) => {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  f();
  c.restore();
};
/** Without the ornament of the shape. */
const bare = (c) => keep(c, () => c.fillRect(-2, -2, 4, 4));
const line = (c, w, ...pts) => {
  c.lineWidth = w;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
};
const area = (c, ...pts) => {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
};
const curve = (c, w, x, y, ...q) => {
  c.lineWidth = w;
  c.beginPath();
  c.moveTo(x, y);
  for (let i = 0; i < q.length; i += 4) c.quadraticCurveTo(q[i], q[i + 1], q[i + 2], q[i + 3]);
  c.stroke();
};
const dot = (c, x, y, r) => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
};
const oval = (c, x, y, a, b, t = 0) => {
  c.beginPath();
  c.ellipse(x, y, a, b, t, 0, TAU);
  c.fill();
};
const arc = (c, w, x, y, r, a, b) => {
  c.lineWidth = w;
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.stroke();
};
const curl = (c, w, x, y, r, turns = 1.4, a = 0, s = 1) => {
  c.lineWidth = w;
  c.beginPath();
  for (let i = 0; i <= 30; i++) {
    const t = i / 30,
      q = a + s * t * turns * TAU,
      R = r * (1 - t * 0.86);
    if (i) c.lineTo(x + Math.cos(q) * R, y + Math.sin(q) * R);
    else c.moveTo(x + Math.cos(q) * R, y + Math.sin(q) * R);
  }
  c.stroke();
};
const fuji = (c, x, y, w, h) => {
  c.beginPath();
  c.moveTo(x - w, y);
  c.bezierCurveTo(x - w * 0.5, y - h * 0.3, x - w * 0.26, y - h * 0.8, x - w * 0.14, y - h);
  c.lineTo(x - w * 0.05, y - h * 0.94);
  c.lineTo(x + w * 0.03, y - h * 0.985);
  c.lineTo(x + w * 0.14, y - h);
  c.bezierCurveTo(x + w * 0.26, y - h * 0.8, x + w * 0.5, y - h * 0.3, x + w, y);
  c.closePath();
  c.fill();
};

/** A sheep, looking left. leap: over a fence. */
function sheep(c, x, y, s, { leap = false } = {}) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  if (leap) c.rotate(-0.22);
  for (const [lx, ly, a] of leap
    ? [
        [-0.26, 0.22, 0.75],
        [-0.14, 0.26, 0.6],
        [0.3, 0.2, -0.85],
        [0.4, 0.14, -0.95],
      ]
    : [
        [-0.24, 0.24, 0.04],
        [-0.1, 0.27, -0.02],
        [0.22, 0.27, 0.03],
        [0.36, 0.24, -0.03],
      ]) {
    c.save();
    c.translate(lx, ly);
    c.rotate(a);
    c.fillRect(-0.042, 0, 0.084, 0.34);
    c.restore();
  }
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU;
    dot(c, 0.06 + Math.cos(a) * 0.38, 0.02 + Math.sin(a) * 0.23, 0.165);
  }
  oval(c, 0.06, 0.02, 0.42, 0.28);
  dot(c, 0.6, -0.03, 0.085);
  keep(c, () => {
    oval(c, -0.44, -0.12, 0.2, 0.25, 0.42);
  });
  oval(c, -0.47, -0.1, 0.145, 0.205, 0.42);
  for (const [ax, ay] of [
    [-0.42, -0.3],
    [-0.34, -0.33],
    [-0.27, -0.27],
  ])
    dot(c, ax, ay, 0.075);
  oval(c, -0.25, -0.16, 0.115, 0.05, 0.5);
  keep(c, () => {
    arc(c, 0.036, -0.51, -0.13, 0.05, 0.15, Math.PI - 0.1);
    dot(c, -0.555, 0.03, 0.022);
    for (const [ux, uy, a] of [
      [-0.02, -0.1, 0],
      [0.24, -0.12, 0.6],
      [0.1, 0.1, 1.2],
      [0.36, 0.08, 0.3],
      [-0.12, 0.12, 2],
    ])
      arc(c, 0.034, ux, uy, 0.072, a + 2.4, a + 6);
  });
  c.restore();
}

export const PICTURES = {
  'bleating-snow'(c) {
    sheep(c, 0.02, 0.06, 1.12);
    for (const [x, y, r] of [
      [-0.5, -0.5, 0.045],
      [-0.1, -0.66, 0.05],
      [0.36, -0.55, 0.04],
      [0.66, -0.28, 0.035],
      [-0.7, 0.24, 0.035],
    ])
      dot(c, x, y, r);
    curve(c, 0.05, -0.6, 0.55, 0, 0.7, 0.6, 0.55);
  },
  'counting-sheep'(c) {
    bare(c);
    dot(c, 0.62, -0.12, 0.045);
    dot(c, -0.66, 0.12, 0.04);
    sheep(c, 0.02, -0.22, 0.92, { leap: true });
    for (const x of [-0.42, 0, 0.42]) line(c, 0.075, [x, 0.22], [x, 0.56]);
    for (const y of [0.32, 0.46]) line(c, 0.05, [-0.56, y], [0.56, y]);
  },
  'sheep-kanji'(c) {
    // face to face, with curled horns
    for (const s of [-1, 1]) {
      curl(c, 0.115, s * 0.42, -0.12, 0.3, 1.15, s > 0 ? -2.5 : -0.64, s);
      oval(c, s * 0.36, 0.16, 0.16, 0.06, s * 0.35);
    }
    c.beginPath();
    c.moveTo(-0.26, -0.3);
    c.bezierCurveTo(-0.3, 0.1, -0.16, 0.52, 0, 0.56);
    c.bezierCurveTo(0.16, 0.52, 0.3, 0.1, 0.26, -0.3);
    c.closePath();
    c.fill();
    for (const [x, y] of [
      [-0.18, -0.38],
      [0, -0.46],
      [0.18, -0.38],
      [-0.08, -0.32],
      [0.1, -0.32],
    ])
      dot(c, x, y, 0.13);
    keep(c, () => {
      for (const s of [-1, 1]) {
        arc(c, 0.042, s * 0.13, -0.04, 0.055, 0.2, Math.PI - 0.2);
        line(c, 0.03, [0, 0.44], [s * 0.07, 0.36]);
      }
      line(c, 0.03, [0, 0.42], [0, 0.5]);
    });
  },
  'paper-lightning'(c) {
    // a straw rope with paper streamers
    line(c, 0.2, [-0.66, -0.52], [0.66, -0.52]);
    keep(c, () => {
      for (let i = -5; i <= 5; i++) curve(c, 0.036, i * 0.13 - 0.06, -0.41, i * 0.13, -0.56, i * 0.13 + 0.07, -0.63);
    });
    for (const x of [-0.34, 0.28])
      for (let i = 0; i < 4; i++) {
        const u = x + (i % 2 ? 0.1 : -0.1),
          y = -0.4 + i * 0.25;
        area(c, [u - 0.15, y + 0.03], [u + 0.13, y - 0.03], [u + 0.13, y + 0.2], [u - 0.15, y + 0.26]);
      }
    keep(c, () => {
      for (const x of [-0.34, 0.28]) for (let i = 1; i < 4; i++) line(c, 0.02, [x - 0.3, -0.352 + i * 0.25], [x + 0.28, -0.475 + i * 0.25]);
    });
  },
  'diamond-fuji'(c) {
    // the sun sits on the summit
    keep(c, () => {
      dot(c, 0, -0.26, 0.45);
      fuji(c, 0, 0.18, 0.86, 0.5);
    });
    for (let i = 0; i < 13; i++) {
      const a = -Math.PI + (i / 12) * Math.PI,
        q = i % 2 ? 0.34 : 0.42;
      line(c, 0.032, [Math.cos(a) * 0.19, -0.31 + Math.sin(a) * 0.19], [Math.cos(a) * q, -0.31 + Math.sin(a) * q]);
    }
    dot(c, 0, -0.33, 0.125);
    fuji(c, 0, 0.13, 0.62, 0.4);
    keep(c, () => line(c, 0.034, [-0.27, -0.07], [-0.17, -0.02], [-0.1, -0.1], [0, 0], [0.09, -0.1], [0.17, -0.03], [0.27, -0.07]));
  },
  omikuji(c) {
    // the box of sticks
    c.save();
    c.translate(-0.02, 0.14);
    c.rotate(0.3);
    area(c, [-0.27, -0.36], [0, -0.45], [0.27, -0.36], [0.27, 0.4], [0, 0.5], [-0.27, 0.4]);
    area(c, [0.0, -0.4], [0.055, -0.4], [0.2, -0.98], [0.135, -0.995]);
    keep(c, () => {
      for (const x of [-0.115, 0.115]) line(c, 0.03, [x, -0.36], [x, 0.44]);
      line(c, 0.034, [-0.27, -0.33], [-0.115, -0.29], [0.115, -0.29], [0.27, -0.33]);
      line(c, 0.034, [-0.27, 0.32], [-0.115, 0.37], [0.115, 0.37], [0.27, 0.32]);
      line(c, 0.03, [0.11, -0.84], [0.19, -0.82]);
      line(c, 0.03, [0.09, -0.76], [0.17, -0.74]);
      dot(c, 0, 0.04, 0.07);
    });
    c.restore();
  },
  'blossom-princess'(c) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - TAU / 4,
        p = (r, o = 0) => [Math.cos(a + o) * r, Math.sin(a + o) * r];
      line(c, 0.03, p(0.13), p(0.56));
      for (const o of [-0.24, 0.24]) {
        line(c, 0.026, p(0.13, o), p(0.42, o));
        dot(c, ...p(0.45, o), 0.04);
      }
      line(c, 0.026, p(0.2, TAU / 10), p(0.52, TAU / 10));
    }
    dot(c, 0, 0, 0.12);
    keep(c, () => dot(c, 0, 0, 0.055));
  },
  // snow on the straw
  'kasa-jizo'(c) {
    for (const [x, y] of [
      [-0.16, 0.2],
      [0.14, 0.02],
      [0.3, 0.3],
      [-0.38, 0.32],
    ]) {
      keep(c, () => dot(c, x, y, 0.09));
      dot(c, x, y, 0.055);
    }
  },
  kitsune(c) {
    // a fox's mask
    c.save();
    c.translate(0.01, 0.3);
    c.scale(1.02, 1.02);
    c.beginPath();
    c.moveTo(-0.5, -0.6);
    c.bezierCurveTo(-0.36, -0.52, -0.24, -0.4, -0.16, -0.32);
    c.quadraticCurveTo(0, -0.37, 0.16, -0.32);
    c.bezierCurveTo(0.24, -0.4, 0.36, -0.52, 0.5, -0.6);
    c.bezierCurveTo(0.52, -0.3, 0.5, -0.12, 0.44, 0.02);
    c.bezierCurveTo(0.36, 0.2, 0.14, 0.34, 0, 0.52);
    c.bezierCurveTo(-0.14, 0.34, -0.36, 0.2, -0.44, 0.02);
    c.bezierCurveTo(-0.5, -0.12, -0.52, -0.3, -0.5, -0.6);
    c.closePath();
    c.fill();
    keep(c, () => {
      for (const s of [-1, 1]) {
        area(c, [s * 0.42, -0.44], [s * 0.24, -0.27], [s * 0.4, -0.2]);
        c.beginPath();
        c.moveTo(s * 0.35, -0.12);
        c.quadraticCurveTo(s * 0.2, -0.13, s * 0.11, 0.03);
        c.quadraticCurveTo(s * 0.26, 0.0, s * 0.35, -0.12);
        c.fill();
        for (const y of [0.11, 0.18]) curve(c, 0.026, s * 0.17, y, s * 0.26, y - 0.01, s * 0.33, y - 0.06);
      }
      dot(c, 0, 0.41, 0.045);
      c.beginPath();
      c.moveTo(0, -0.27);
      c.quadraticCurveTo(0.075, -0.15, 0, -0.08);
      c.quadraticCurveTo(-0.075, -0.15, 0, -0.27);
      c.fill();
    });
    c.restore();
  },
  tanuki(c) {
    for (const [x, y, r] of [
      [-0.3, -0.42, 0.05],
      [0.27, 0.16, 0.05],
      [-0.24, 0.3, 0.035],
    ])
      dot(c, x, y, r);
  },
  'kasa-obake'(c) {
    keep(c, () => oval(c, 0, -0.28, 0.4, 0.27));
    c.beginPath();
    c.moveTo(-0.33, -0.27);
    c.quadraticCurveTo(0, -0.62, 0.33, -0.27);
    c.quadraticCurveTo(0, 0.04, -0.33, -0.27);
    c.fill();
    keep(c, () => dot(c, 0.02, -0.29, 0.13));
    dot(c, 0.06, -0.33, 0.045);
  },
  baku(c) {
    // an elephant's nose, a tiger's paws and a good appetite
    bare(c);
    for (const [x, y] of [
      [-0.12, 0.26],
      [0.02, 0.3],
      [0.32, 0.29],
      [0.44, 0.24],
    ])
      c.fillRect(x - 0.06, y - 0.06, 0.12, 0.28);
    oval(c, 0.14, 0.08, 0.44, 0.3);
    dot(c, -0.34, -0.12, 0.25);
    for (const [x, y, r] of [
      [-0.2, -0.36, 0.1],
      [-0.05, -0.28, 0.11],
      [0.08, -0.22, 0.1],
    ])
      dot(c, x, y, r);
    curve(c, 0.12, -0.5, -0.06, -0.7, 0.18, -0.6, 0.36, -0.5, 0.48, -0.44, 0.34);
    curl(c, 0.08, 0.62, -0.1, 0.14, 1.1, 1.6, -1);
    keep(c, () => {
      arc(c, 0.04, -0.42, -0.14, 0.055, 0.2, Math.PI - 0.1);
      curl(c, 0.036, -0.2, -0.08, 0.1, 1.2, 0.4);
      for (const [x, y] of [
        [0.12, 0.04],
        [0.36, 0.1],
      ])
        curl(c, 0.036, x, y, 0.1, 1.3, 2);
      for (let i = 0; i < 3; i++) line(c, 0.026, [-0.66 + i * 0.015, 0.12 + i * 0.09], [-0.56 + i * 0.012, 0.1 + i * 0.09]);
    });
  },
  'zashiki-warashi'(c) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU,
        p = (r, o = 0) => [Math.cos(a + o) * r, Math.sin(a + o) * r];
      c.beginPath();
      c.moveTo(...p(0.1));
      c.quadraticCurveTo(...p(0.3, -0.34), ...p(0.46));
      c.quadraticCurveTo(...p(0.3, 0.34), ...p(0.1));
      c.fill();
    }
    keep(c, () => {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        line(c, 0.026, [Math.cos(a) * 0.16, Math.sin(a) * 0.16], [Math.cos(a) * 0.36, Math.sin(a) * 0.36]);
      }
    });
    dot(c, 0, 0, 0.085);
  },
  subaru(c) {
    const six = [
      [-0.24, -0.1, 0.075],
      [-0.02, -0.22, 0.09],
      [0.14, -0.02, 0.085],
      [0.27, 0.13, 0.065],
      [0.0, 0.18, 0.08],
      [-0.17, 0.12, 0.065],
    ];
    line(c, 0.026, ...[0, 1, 2, 3].map((i) => six[i]));
    line(c, 0.026, six[2], six[4], six[5]);
    for (const s of six) {
      keep(c, () => dot(c, s[0], s[1], s[2] * 1.7));
      dot(c, ...s);
    }
  },
  'mirror-dragon'(c) {
    // three commas chase each other: water, wind and thunder
    for (let i = 0; i < 3; i++) {
      c.save();
      c.rotate((i / 3) * TAU);
      c.beginPath();
      for (let j = 0; j <= 20; j++) {
        const t = j / 20,
          a = t * 2.35;
        c.lineTo(Math.cos(a) * (0.44 + 0.05 * t), Math.sin(a) * (0.44 + 0.05 * t));
      }
      for (let j = 20; j >= 0; j--) {
        const t = j / 20,
          a = t * 2.35,
          r = 0.44 + 0.05 * t - 0.31 * (1 - t) ** 1.5;
        c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      dot(c, 0.285, 0, 0.155);
      keep(c, () => dot(c, 0.285, 0.01, 0.045));
      c.restore();
    }
  },
  koi(c) {
    // a carp bent to the round of the stone
    const R = 0.4,
      at = (t, o = 0) => {
        const a = -3.02 + t * 3.25;
        return [0.02 + Math.cos(a) * (R + o), 0.14 + Math.sin(a) * (R + o)];
      },
      wide = (t) => 0.235 * Math.sin(Math.PI * Math.min(1, 0.13 + t * 0.8)) ** 0.8,
      n = 26,
      out = [],
      inn = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      out.push(at(t, wide(t)));
      inn.push(at(t, -wide(t) * 0.92));
    }
    area(c, ...out, ...inn.reverse());
    area(c, at(0.93, 0.03), at(1.1, 0.2), at(1.24, 0.24), at(1.13, 0.02), at(1.25, -0.21), at(1.1, -0.18), at(0.93, -0.04));
    area(c, at(0.3, 0.19), at(0.42, 0.4), at(0.66, 0.31), at(0.68, 0.16));
    area(c, at(0.2, -0.17), at(0.3, -0.38), at(0.42, -0.16));
    area(c, at(0.56, -0.16), at(0.68, -0.3), at(0.72, -0.12));
    for (const o of [-0.09, 0.03]) line(c, 0.026, at(-0.015, o), at(-0.09, o - 0.08), at(-0.12, o - 0.02));
    keep(c, () => {
      dot(c, ...at(0.1, 0.05), 0.04);
      line(c, 0.034, at(0.2, 0.2), at(0.24, 0.08), at(0.24, -0.06), at(0.2, -0.17));
      for (let i = 0; i < 6; i++)
        for (let j = -1; j <= 1; j++) {
          const t = 0.33 + i * 0.095 + (j & 1) * 0.045,
            w = wide(t);
          if (t > 0.86) continue;
          const [x, y] = at(t, j * w * 0.56),
            a = -3.02 + t * 3.25 - TAU / 4;
          arc(c, 0.026, x, y, w * 0.34, a - 1.25, a + 1.25);
        }
      line(c, 0.024, at(0.98, 0.03), at(1.14, 0.13));
      line(c, 0.024, at(0.98, -0.03), at(1.14, -0.13));
    });
    for (const [r, a, b] of [
      [0.74, 0.5, 1.5],
      [0.63, 0.9, 1.9],
      [0.74, 3.7, 4.2],
    ])
      arc(c, 0.03, 0, 0, r, a, b);
  },
  'makers-mark'(c) {
    arc(c, 0.075, 0, -0.14, 0.46, 0.72, Math.PI * 3 - 0.72 - Math.PI * 0);
    fuji(c, 0, 0.12, 0.38, 0.36);
    keep(c, () => line(c, 0.03, [-0.17, -0.05], [-0.1, 0], [-0.05, -0.06], [0.02, 0.01], [0.09, -0.05], [0.17, -0.02]));
    area(c, [-0.42, 0.24], [0.42, 0.24], [0.52, 0.56], [-0.52, 0.56]);
    keep(c, () => line(c, 0.034, [-0.48, 0.46], [0.48, 0.46]));
    for (const [x, y] of [
      [-0.24, -0.3],
      [0.02, -0.42],
      [0.26, -0.26],
      [0.2, -0.06],
    ])
      dot(c, x, y, 0.035);
  },
  breath(c) {
    bare(c);
    curve(c, 0.09, -0.56, 0.3, -0.24, 0.16, -0.14, -0.2, -0.02, -0.3, 0.12, -0.18, 0.24, 0.16, 0.56, 0.3);
    arc(c, 0.07, 0.42, -0.2, 0.12, 0, TAU);
    for (const [x, y, l] of [
      [0.3, 0.32, 0.12],
      [-0.12, 0.3, 0.16],
    ])
      line(c, 0.05, [x, y], [x + 0.01, y + l]);
  },
  'teru-teru-bozu'(c) {
    for (const x of [-0.42, -0.2, 0.22, 0.44]) curve(c, 0.034, x * 0.42, 0.06, x * 0.7, 0.4, x, 0.74);
    dot(c, 0, 0.42, 0.11);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      line(c, 0.034, [Math.cos(a) * 0.16, 0.42 + Math.sin(a) * 0.16], [Math.cos(a) * 0.23, 0.42 + Math.sin(a) * 0.23]);
    }
  },
};
