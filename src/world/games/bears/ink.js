import { READ, SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { TAU } from '../../../core/random.js';

// What is painted on the two and over their gate.
//
//   ink(ctx, 'pins')              its place on the sheet of ink. The page lays it out when it is first asked for
//   ELSEWHERE, settle(ctx, g)     the workshop makes their coarser shapes before the page has laid out anything. There every picture that they
//                                 wear has a part of the sheet to itself, and settle() moves the finished shape on to the real places
const { sin, cos, PI } = Math;
/** Eight small pictures side by side: everybody traded pins that winter. */
export const PINS = 8;

const pins = (c, { h }) => {
  const disc = (i, color, draw) => {
      c.save();
      c.translate((i + 0.5) * h, h / 2);
      c.fillStyle = css(color);
      c.beginPath();
      c.arc(0, 0, h * 0.47, 0, TAU);
      c.fill();
      c.scale(h / 44, h / 44);
      draw();
      c.restore();
    },
    fill = (color, ...p) => {
      c.fillStyle = css(color);
      c.beginPath();
      for (const [x, y] of p) c.lineTo(x, y);
      c.closePath();
      c.fill();
    },
    star = (color, n, R, q) =>
      fill(
        color,
        ...Array.from({ length: n * 2 }, (_, i) => [sin((i * PI) / n) * (i % 2 ? q : R), -cos((i * PI) / n) * (i % 2 ? q : R)]),
      );
  disc(0, 'riverBlue', () => {
    fill('felt', [-17, 11], [-7, -9], [-2, 0], [5, -13], [17, 11]);
    fill('sky', [5, -13], [9, -4], [5, -1], [2, -6]);
  });
  disc(1, 'felt', () => {
    // the saddle of the Dome
    c.strokeStyle = css('signal');
    c.lineWidth = 5;
    c.beginPath();
    c.moveTo(-15, -7);
    c.quadraticCurveTo(0, 9, 15, -7);
    c.stroke();
    c.fillStyle = css('riverBlue');
    c.fillRect(-12, 7, 24, 5);
  });
  disc(2, 'signal', () => star('felt', 5, 15, 6.5));
  disc(3, 'turquoise', () => {
    c.strokeStyle = css('felt'); // a snowflake
    c.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.moveTo(-sin((i * PI) / 3) * 14, cos((i * PI) / 3) * 14);
      c.lineTo(sin((i * PI) / 3) * 14, -cos((i * PI) / 3) * 14);
      c.stroke();
    }
  });
  disc(4, 'amber', () => {
    c.fillStyle = css('leatherDark'); // a hat
    c.beginPath();
    c.ellipse(0, 7, 15, 4.5, 0, 0, TAU);
    c.fill();
    c.fillRect(-7, -8, 14, 14);
  });
  disc(5, 'wine', () => {
    c.fillStyle = css('felt'); // a heart
    c.beginPath();
    c.moveTo(0, 13);
    c.bezierCurveTo(-20, -2, -10, -16, 0, -6);
    c.bezierCurveTo(10, -16, 20, -2, 0, 13);
    c.fill();
  });
  disc(6, 'goldLeaf', () => {
    c.strokeStyle = css('ink'); // a skate
    c.lineWidth = 3.4;
    c.beginPath();
    c.moveTo(-13, 9);
    c.lineTo(11, 9);
    c.quadraticCurveTo(15, 9, 14, 4);
    c.stroke();
    fill('ink', [-9, -12], [-1, -12], [1, -2], [10, 1], [10, 5], [-9, 5]);
  });
  disc(7, 'pineLight', () => {
    c.fillStyle = css('felt'); // the paw of a bear
    for (const [x, y, q] of [[0, 5, 7.5], [-10, -4, 3.6], [-3.6, -9, 3.8], [3.6, -9, 3.8], [10, -4, 3.6]]) c.beginPath(), c.arc(x, y, q, 0, TAU), c.fill(); // prettier-ignore
  });
};

const rose = (c, x, y, q, petal, heart) => {
  c.fillStyle = petal;
  for (let j = 0; j < 5; j++) {
    c.beginPath();
    c.arc(x + sin((j / 5) * TAU) * q, y - cos((j / 5) * TAU) * q, q * 0.92, 0, TAU);
    c.fill();
  }
  c.fillStyle = css('goldLeaf');
  c.beginPath();
  c.arc(x, y, heart, 0, TAU);
  c.fill();
};
/** Along the hem of her skirt: a white zigzag, and between its teeth small wild roses. Three times round her. */
const hem = (c, { w, h }) => {
  const n = 16,
    s = w / n;
  c.lineJoin = 'round';
  c.strokeStyle = css('felt');
  c.lineWidth = h * 0.085;
  c.beginPath();
  for (let i = -1; i <= n * 2 + 1; i++) c.lineTo((i * s) / 2, h * (i % 2 ? 0.86 : 0.62));
  c.stroke();
  c.lineWidth = h * 0.04;
  c.beginPath();
  c.moveTo(0, h * 0.09);
  c.lineTo(w, h * 0.09);
  c.stroke();
  for (let i = 0; i < n; i++) {
    const big = i % 2 === 0;
    rose(c, (i + 0.5) * s, h * 0.36, h * (big ? 0.085 : 0.045), big ? '#e88aa9' : css('felt'), h * (big ? 0.045 : 0.028));
  }
};
const dots = (c, { w, h }) => {
  c.fillStyle = css('felt');
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 9; i++) {
      c.beginPath();
      c.arc(((i + (j % 2) / 2) * w) / 8.5, ((j + 0.55) * h) / 7, 3.4, 0, TAU);
      c.fill();
    }
  c.fillRect(0, h * 0.955, w, h * 0.03);
};

const sign = (c, { w, h }) => {
  c.fillStyle = css('riverBlue');
  c.fillRect(0, 0, w, h);
  c.strokeStyle = css('felt');
  c.lineWidth = 3;
  c.strokeRect(7, 7, w - 14, h - 14);
  c.fillStyle = css('felt');
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  fitText(c, 'HIDY & HOWDY', w * 0.86, h * 0.62, SHOW, 400);
  c.fillText('HIDY & HOWDY', w / 2, h * 0.6);
  fitText(c, 'say hi, say howdy', w * 0.5, h * 0.22, READ, 600);
  c.fillStyle = css('amber');
  c.fillText('say hi, say howdy', w / 2, h * 0.85);
  // a wild rose on one side, a star on the other
  rose(c, w * 0.14, h * 0.79, 7, '#e88aa9', 4.4);
  c.fillStyle = css('amber');
  c.beginPath();
  for (let i = 0; i < 10; i++)
    c.lineTo(w * 0.86 + sin((i * PI) / 5) * (i % 2 ? 5.4 : 13), h * 0.79 - cos((i * PI) / 5) * (i % 2 ? 5.4 : 13));
  c.fill();
};
/** What hangs there while they are out. */
const away = (c, { w, h }) => {
  c.fillStyle = css('canvas');
  c.fillRect(0, 0, w, h);
  c.fillStyle = css('leatherDark');
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  fitText(c, 'GONE SKATING', w * 0.88, h * 0.8, SHOW, 400);
  c.fillText('GONE SKATING', w / 2, h * 0.72);
};

const PICTURES = { pins: [PINS * 44, 44, pins], hem: [512, 64, hem], dots: [128, 96, dots], sign: [416, 128, sign], away: [256, 64, away] };
export const ink = (ctx, name) => ctx.ink.region(`bears:${name}`, ...PICTURES[name]);

const WORN = ['pins', 'hem', 'dots'],
  EDGE = 0.1; // of a part, so that nothing lies on a border
export const ELSEWHERE = {
  ink: {
    region(id) {
      const n = WORN.indexOf(id.slice(6));
      return { u0: (n + EDGE) / WORN.length, u1: (n + 1 - EDGE) / WORN.length, v0: 0, v1: 1 };
    },
  },
};
export function settle(ctx, g) {
  const at = WORN.map((name) => ink(ctx, name)),
    { aInk, aMat } = g.attributes,
    t = aInk.array,
    kind = aMat.array;
  for (let i = 0; i < aInk.count; i++) {
    if (!(kind[i * 4] & 64)) continue; // carries no ink
    const u = (t[i * 2] / 65535) * WORN.length,
      n = Math.min(WORN.length - 1, Math.floor(u)),
      r = at[n];
    t[i * 2] = Math.round(65535 * (r.u0 + ((r.u1 - r.u0) * (u - n - EDGE)) / (1 - 2 * EDGE)));
    t[i * 2 + 1] = Math.round(65535 * (r.v0 + ((r.v1 - r.v0) * t[i * 2 + 1]) / 65535));
  }
  return g;
}
