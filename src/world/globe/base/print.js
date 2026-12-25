import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { MAKER } from '../../../maker.js';
import { HAND, READ, SHOW, fitText } from '../../../core/ink.js';
import { hashString, rng, TAU } from '../../../core/random.js';
import { work } from './stuff.js';

// Everything printed, written or stamped round the base, on one sheet: the label underneath and the number burnt into the wood, the envelope, the page of the notebook,
// a ticket, a puck and three pins. Where nothing is printed the sheet is clear, and the thing itself shows.
const W = 1024,
  H = 1600;
export const AT = {
  label: [0, 0, 1024, 640],
  envelope: [0, 640, 640, 400],
  ticket: [640, 640, 384, 216],
  puck: [640, 856, 184, 184],
  hat: [824, 856, 100, 92],
  wheel: [924, 856, 100, 92],
  magpie: [824, 948, 100, 92],
  page: [0, 1040, 400, 560],
  number: [400, 1040, 624, 96],
  token: [400, 1136, 220, 220],
  tape: [620, 1136, 200, 80],
  anvil: [830, 1140, 180, 150],
};
/** Where a point (u to the right, v up, 0..1) of one of the pictures lies on the sheet. */
export const onSheet = (id, u, v) => {
  const [x, y, w, h] = AT[id];
  return [(x + u * w) / W, 1 - (y + (1 - v) * h) / H];
};
const INK = '#241a17',
  RED = '#a3261b',
  BLUE = '#24455c',
  STOCK = '#ecdcb9',
  LEAD = '#4c4a4d';

/** The Dome from the plaza, w wide, the middle of its floor at x, y. */
function dome(c, x, y, w, { fill = null, line = null, thick = 3 } = {}) {
  const s = w / 2,
    roof = (t) => -(0.36 + 0.3 * Math.abs(t) ** 1.9) * s;
  c.save();
  c.translate(x, y);
  c.beginPath();
  for (let i = 0; i <= 24; i++) c.lineTo((i / 12 - 1) * s, roof(i / 12 - 1));
  c.lineTo(0.94 * s, roof(1) + 0.14 * s);
  c.lineTo(0.74 * s, 0);
  c.lineTo(-0.74 * s, 0);
  c.lineTo(-0.94 * s, roof(1) + 0.14 * s);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (line) {
    c.strokeStyle = line;
    c.lineWidth = thick;
    c.lineJoin = 'round';
    c.stroke();
    c.beginPath();
    for (let i = 0; i <= 24; i++) c.lineTo((i / 12 - 1) * s * 0.955, roof(i / 12 - 1) + 0.13 * s);
    c.stroke();
    c.lineWidth = thick * 0.7;
    for (let i = 1; i < 9; i++) {
      const t = (i / 9) * 2 - 1;
      c.beginPath();
      c.moveTo(t * s * 0.86, roof(t * 0.9) + 0.15 * s);
      c.lineTo(t * s * 0.72, -0.02 * s);
      c.stroke();
    }
  }
  c.restore();
}
const fibres = (c, r, w, h, n) => {
  for (let i = 0; i < n; i++) {
    c.strokeStyle = `rgba(${r() < 0.5 ? '110,80,40' : '255,250,235'},${0.05 + r() * 0.12})`;
    c.lineWidth = 0.6 + r() * 1.5;
    const x = r() * w,
      y = r() * h,
      a = r() * 7,
      l = 10 + r() * 40;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 10, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    c.stroke();
  }
};
/** Ink that did not take everywhere. */
const worn = (c, r, x, y, w, h, n, size = 2) => {
  c.save();
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    c.globalAlpha = r() * 0.7;
    c.beginPath();
    c.arc(x + r() * w, y + r() * h, r() * size, 0, 7);
    c.fill();
  }
  c.restore();
};
/** Letters round a circle. */
function round(c, text, x, y, radius, from, to) {
  const all = [...text],
    wide = all.map((q) => c.measureText(q).width),
    sum = wide.reduce((a, b) => a + b, 0);
  let s = 0;
  for (let i = 0; i < all.length; i++) {
    const a = from + ((to - from) * (s + wide[i] / 2)) / sum;
    s += wide[i];
    c.save();
    c.translate(x + Math.cos(a) * radius, y + Math.sin(a) * radius);
    c.rotate(a + (to > from ? Math.PI / 2 : -Math.PI / 2));
    c.fillText(all[i], 0, 0);
    c.restore();
  }
}

/** What a magpie leaves behind who has stepped on the ink pad: three toes forward, one back. a: the way it walks. */
function step(c, x, y, a) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.beginPath();
  for (const [q, l] of [[-0.52, 17], [0, 21], [0.52, 17], [Math.PI, 13]]) { c.moveTo(0, 0); c.lineTo(Math.cos(q) * l, Math.sin(q) * l); } // prettier-ignore
  c.stroke();
  c.restore();
}

function label(c, name, since, no) {
  const [, , w, h] = AT.label,
    r = rng('label');
  c.fillStyle = STOCK;
  c.fillRect(0, 0, w, h);
  fibres(c, r, w, h, 240);
  const g = c.createRadialGradient(w * 0.45, h * 0.5, h * 0.3, w * 0.5, h * 0.5, w * 0.66);
  g.addColorStop(0, 'rgba(120,80,30,0)');
  g.addColorStop(1, 'rgba(120,80,30,.28)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // two printed rules with notched corners
  const frame = (m, lw, q) => {
    c.lineWidth = lw;
    c.strokeStyle = BLUE;
    c.beginPath();
    c.arc(m, m, q, Math.PI / 2, 0, true);
    c.arc(w - m, m, q, Math.PI, Math.PI / 2, true);
    c.arc(w - m, h - m, q, -Math.PI / 2, -Math.PI, true);
    c.arc(m, h - m, q, 0, -Math.PI / 2, true);
    c.closePath();
    c.stroke();
  };
  frame(28, 7, 32);
  frame(42, 2.2, 32);
  // whose work it is, in one line across the whole head, as long as the rules under it, in the face that stays clear when it is small
  c.fillStyle = INK;
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  fitText(c, MAKER, w - 152, 60, READ, 600);
  c.fillText(MAKER, w / 2, 116);
  c.fillStyle = BLUE;
  c.fillRect(76, 144, w - 152, 2.4);
  // the Dome under an arch of cloud
  dome(c, 158, 227, 108, { fill: BLUE });
  c.strokeStyle = BLUE;
  c.lineCap = 'round';
  // prettier-ignore
  for (const [q, lw] of [[80, 6], [69, 2.6]]) {
    c.lineWidth = lw;
    c.beginPath();
    c.ellipse(158, 227, q, q * 0.84, 0, Math.PI * 1.06, Math.PI * 1.94);
    c.stroke();
  }
  c.textAlign = 'left';
  fitText(c, 'Souvenirs, novelties and small weather', 682, 44, READ, 400);
  c.fillText('Souvenirs, novelties and small weather', 266, 212);
  c.fillRect(76, 250, w - 152, 2.4);
  c.fillStyle = INK;
  c.textAlign = 'center';
  const line = `Made for ${name}`,
    size = Math.min(122, fitText(c, line, w - 180, 122, SHOW));
  c.font = `400 ${size}px ${SHOW}`;
  c.save();
  c.translate(w / 2, 335 + size * 0.24);
  c.rotate(-0.01);
  c.fillText(line, 0, 0);
  c.restore();
  c.fillStyle = BLUE;
  c.fillRect(76, 418, w - 152, 2.4);
  c.textAlign = 'left';
  c.fillStyle = INK;
  c.font = `600 33px ${READ}`;
  c.fillText('Contents: one Saddledome, some weather.', 84, 464);
  c.font = `400 31px ${READ}`;
  c.fillText('Shake gently. Let the snow settle. Repeat.', 84, 504);
  c.fillText(since ? `First shaken ${since}.` : 'Not shaken yet.', 84, 544);
  c.fillStyle = BLUE;
  c.font = `600 31px ${READ}`;
  c.fillText(`No. ${no}`, 84, 584);
  // passed by an expert, who then walked off across the paper with red feet
  c.strokeStyle = c.fillStyle = RED;
  c.lineWidth = 5;
  // prettier-ignore
  const steps = [[768, 571, 3.3], [712, 580, 2.98], [654, 568, 3.24], [597, 578, 3.02], [540, 567, 3.2]];
  steps.forEach(([x, y, a], i) => {
    c.globalAlpha = 0.8 - i * 0.14;
    step(c, x, y, a);
  });
  c.translate(846, 505);
  c.rotate(-0.13);
  c.scale(1.1, 1.1);
  c.globalAlpha = 0.82;
  c.strokeRect(-104, -46, 208, 84);
  c.textAlign = 'center';
  c.font = `700 25px ${READ}`;
  c.fillText('INSPECTED', 0, -13);
  c.font = `400 34px ${SHOW}`;
  c.fillText('by a magpie', 0, 22);
}

function number(c, no) {
  const [x, y, w, h] = AT.number;
  c.fillStyle = '#000';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 74px ${READ}`;
  const all = [...`No ${no}`],
    r = rng('punches');
  all.forEach((q, i) => {
    c.save();
    c.translate(x + ((i + 0.5) / all.length) * w, y + h / 2 + (r() - 0.5) * 9); // struck one by one, with a hammer
    c.rotate((r() - 0.5) * 0.09);
    c.fillText(q, 0, 0);
    c.restore();
  });
}
/** The maker's brand, burnt in with an iron that was a little too hot: an anvil. */
function anvil(c) {
  const [x, y, w, h] = AT.anvil,
    r = rng('anvil');
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.strokeStyle = '#000';
  c.lineWidth = 11;
  c.lineJoin = c.lineCap = 'round';
  c.beginPath();
  c.moveTo(-74, -34); // the horn
  c.quadraticCurveTo(-48, -40, -36, -42);
  c.lineTo(66, -42);
  c.lineTo(66, -16);
  c.quadraticCurveTo(30, -12, 26, 12);
  c.quadraticCurveTo(28, 28, 50, 34);
  c.lineTo(50, 50);
  c.lineTo(-44, 50);
  c.lineTo(-44, 34);
  c.quadraticCurveTo(-20, 28, -20, 10);
  c.quadraticCurveTo(-26, -8, -74, -34);
  c.stroke();
  // scorched round about
  for (let i = 0; i < 130; i++) {
    const a = r() * TAU,
      q = 40 + r() * 34;
    c.globalAlpha = r() * 0.14;
    c.beginPath();
    c.arc(Math.cos(a) * q, Math.sin(a) * q * 0.72, 3 + r() * 9, 0, 7);
    c.fill();
  }
  c.restore();
}
function token(c) {
  const [x, y, w] = AT.token,
    m = w / 2;
  c.save();
  c.translate(x + m, y + m);
  c.fillStyle = '#1a0f06';
  c.strokeStyle = '#1a0f06';
  c.globalAlpha = 0.85;
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, 0, 99, 0, TAU);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, 58, 0, TAU);
  c.stroke();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 27px ${READ}`;
  round(c, 'GOOD FOR ONE RIDE', 0, 0, 78, -Math.PI * 1.04, Math.PI * 0.04);
  round(c, 'MIDWAY', 0, 0, 78, Math.PI * 0.74, Math.PI * 0.26);
  c.lineWidth = 3.5;
  c.beginPath();
  c.arc(0, -6, 33, 0, TAU);
  for (let i = 0; i < 8; i++) {
    c.moveTo(0, -6);
    c.lineTo(Math.cos((i / 8) * TAU) * 41, -6 + Math.sin((i / 8) * TAU) * 41);
  }
  c.moveTo(0, -6);
  c.lineTo(-22, 46);
  c.moveTo(0, -6);
  c.lineTo(22, 46);
  c.stroke();
  c.restore();
}

function tape(c) {
  const [x, y, w, h] = AT.tape,
    r = rng('tape');
  c.save();
  c.translate(x, y);
  c.fillStyle = '#dac793';
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    // creped, as masking tape is
    c.strokeStyle = `rgba(${r() < 0.5 ? '120,90,40' : '255,248,220'},${0.05 + r() * 0.13})`;
    c.lineWidth = 0.7 + r();
    const q = r() * w;
    c.beginPath();
    c.moveTo(q, 0);
    c.lineTo(q + (r() - 0.5) * 7, h);
    c.stroke();
  }
  c.fillStyle = '#2b2a35';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.rotate(-0.02);
  c.font = `700 52px ${HAND}`;
  c.fillText('for later', w / 2, h / 2 + 1);
  c.restore();
}
function envelope(c) {
  const [x, y, w, h] = AT.envelope,
    r = rng('envelope');
  c.save();
  c.translate(x, y);
  // the stamp: a white hat, and what it is worth
  c.save();
  c.translate(w - 92, 82);
  c.rotate(0.03);
  c.fillStyle = '#f2ecdc';
  c.fillRect(-60, -70, 120, 140);
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 10; i++)
    for (const q of [-1, 1]) {
      c.beginPath();
      c.arc(-60 + ((i + 0.5) * 120) / 10, q * 71, 4.6, 0, 7);
      c.arc(q * 61, -70 + ((i + 0.5) * 140) / 10, 4.6, 0, 7);
      c.fill();
    }
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = BLUE;
  c.fillRect(-48, -58, 96, 116);
  hat(c, 0, 0, 78, '#f7f3e8', RED);
  c.fillStyle = '#f7f3e8';
  c.textAlign = 'center';
  c.font = `700 16px ${READ}`;
  c.fillText('ONE VOTE', 0, 45);
  c.restore();
  // cancelled, the lines of the postmark run over it
  c.strokeStyle = INK;
  c.fillStyle = INK;
  c.globalAlpha = 0.7;
  c.lineWidth = 3;
  c.beginPath();
  c.arc(w - 214, 84, 46, 0, TAU);
  c.stroke();
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    for (let k = 0; k <= 20; k++) c.lineTo(w - 166 + k * 7, 62 + i * 15 + Math.sin(k * 0.9) * 4);
    c.stroke();
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 15px ${READ}`;
  round(c, 'CALGARY', w - 214, 84, 34, -Math.PI * 0.9, -Math.PI * 0.1);
  c.font = `700 19px ${READ}`;
  c.fillText('2027', w - 214, 90);
  worn(c, r, w - 262, 34, 260, 100, 260, 2);
  // the address, written by hand
  c.globalAlpha = 1;
  c.fillStyle = '#1f2f6b';
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.rotate(-0.025);
  c.font = `700 74px ${HAND}`;
  c.fillText('The Saddledome', 96, 236);
  c.font = `700 54px ${HAND}`;
  c.fillText('the one with the roof', 118, 292);
  c.fillText('Calgary', 140, 346);
  c.restore();
}
/** A white hat from the side. */
function hat(c, x, y, w, felt, band) {
  const s = w / 2;
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = felt;
  c.beginPath();
  c.moveTo(-0.52, 0.12);
  c.bezierCurveTo(-0.5, -0.36, -0.42, -0.66, -0.24, -0.66);
  c.bezierCurveTo(-0.1, -0.66, -0.1, -0.54, 0, -0.54);
  c.bezierCurveTo(0.1, -0.54, 0.1, -0.66, 0.24, -0.66);
  c.bezierCurveTo(0.42, -0.66, 0.5, -0.36, 0.52, 0.12);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(-1, -0.16);
  c.bezierCurveTo(-0.86, 0.3, -0.4, 0.36, 0, 0.36);
  c.bezierCurveTo(0.4, 0.36, 0.86, 0.3, 1, -0.16);
  c.bezierCurveTo(0.8, 0.1, 0.4, 0.12, 0, 0.12);
  c.bezierCurveTo(-0.4, 0.12, -0.8, 0.1, -1, -0.16);
  c.fill();
  c.fillStyle = band;
  c.beginPath();
  c.moveTo(-0.52, 0.1);
  c.lineTo(-0.51, -0.05);
  c.quadraticCurveTo(0, 0.02, 0.51, -0.05);
  c.lineTo(0.52, 0.1);
  c.quadraticCurveTo(0, 0.17, -0.52, 0.1);
  c.fill();
  c.restore();
}
function ticket(c) {
  const [x, y, w, h] = AT.ticket;
  c.save();
  c.translate(x, y);
  c.strokeStyle = c.fillStyle = '#2a1503';
  c.lineWidth = 4;
  c.strokeRect(14, 14, w - 28, h - 28);
  c.lineWidth = 1.5;
  c.strokeRect(22, 22, w - 44, h - 44);
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  dome(c, w / 2, 88, 118, { line: '#2a1503', thick: 2.6 });
  c.font = `400 50px ${SHOW}`;
  c.fillText('ADMIT ONE', w / 2, 138);
  c.font = `700 23px ${READ}`;
  c.fillText('Any seat. Any night.', w / 2, 170);
  c.setLineDash([5, 6]);
  c.lineWidth = 2.5;
  c.beginPath();
  c.moveTo(52, 30);
  c.lineTo(52, h - 30);
  c.stroke();
  c.save();
  c.translate(38, h / 2);
  c.rotate(-Math.PI / 2);
  c.font = `700 17px ${READ}`;
  c.fillText('No. 7', 0, 6);
  c.restore();
  c.restore();
}
function puck(c) {
  const [x, y, w] = AT.puck,
    m = w / 2,
    r = rng('puck');
  c.save();
  c.translate(x + m, y + m);
  c.fillStyle = '#efece4';
  dome(c, 0, 16, 104, { line: '#efece4', thick: 3 });
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `700 25px ${READ}`;
  round(c, 'HOME ICE', 0, 0, 66, -Math.PI * 0.86, -Math.PI * 0.14);
  round(c, 'CALGARY', 0, 0, 68, Math.PI * 0.78, Math.PI * 0.22);
  c.restore();
  worn(c, r, x, y, w, w, 420, 2.2);
}
function pins(c) {
  const on = (id, back, fn) => {
    const [x, y, w, h] = AT[id];
    c.save();
    c.fillStyle = back;
    c.fillRect(x, y, w, h);
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x + w / 2, y + h / 2);
    fn();
    c.restore();
  };
  on('hat', '#a3261b', () => hat(c, 0, 8, 70, '#f7f3e8', '#c59a4a'));
  on('wheel', '#1f6f73', () => {
    c.strokeStyle = '#f0d49a';
    c.lineWidth = 3.4;
    c.beginPath();
    c.arc(0, -4, 25, 0, TAU);
    for (let i = 0; i < 8; i++) {
      c.moveTo(0, -4);
      c.lineTo(Math.cos((i / 8) * TAU) * 25, -4 + Math.sin((i / 8) * TAU) * 25);
    }
    c.moveTo(0, -4);
    c.lineTo(-15, 34);
    c.moveTo(0, -4);
    c.lineTo(15, 34);
    c.stroke();
    c.fillStyle = '#c8402f';
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.arc(Math.cos((i / 8) * TAU) * 27, -4 + Math.sin((i / 8) * TAU) * 27, 5, 0, 7);
      c.fill();
    }
  });
  on('magpie', '#e9dcc0', () => {
    c.fillStyle = '#15171f';
    c.beginPath(); // head, back and the long tail
    c.moveTo(27, -18);
    c.lineTo(37, -13);
    c.lineTo(26, -10);
    c.bezierCurveTo(24, 4, 10, 14, -6, 14);
    c.lineTo(-40, 33);
    c.lineTo(-20, 4);
    c.bezierCurveTo(-12, -14, 4, -12, 11, -18);
    c.bezierCurveTo(13, -28, 26, -28, 27, -18);
    c.fill();
    c.fillStyle = '#f4f1e8';
    c.beginPath();
    c.ellipse(4, 6, 12, 7, -0.5, 0, TAU);
    c.fill();
    c.fillStyle = '#23507a';
    c.beginPath();
    c.ellipse(-10, 4, 12, 4.4, -0.62, 0, TAU);
    c.fill();
  });
}
function page(c) {
  const [x, y, w, h] = AT.page,
    r = rng('page');
  c.save();
  c.translate(x, y);
  c.fillStyle = '#efe7d3';
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(70,110,140,.35)';
  c.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    c.beginPath();
    c.moveTo(0, 96 + i * 34);
    c.lineTo(w, 96 + i * 34);
    c.stroke();
  }
  c.strokeStyle = 'rgba(170,50,40,.35)';
  c.beginPath();
  c.moveTo(56, 0);
  c.lineTo(56, h);
  c.stroke();
  // holes for the wire
  c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 15; i++) {
    c.beginPath();
    c.arc(18 + (i * (w - 36)) / 14, 15, 5.4, 0, 7);
    c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = LEAD;
  c.textBaseline = 'alphabetic';
  c.textAlign = 'left';
  c.rotate(-0.006);
  c.font = `700 37px ${HAND}`;
  c.fillText('Seen from this desk:', 68, 86);
  c.font = `500 34px ${HAND}`;
  ['the Dome', 'the Tower, upright today', 'one magpie, twice', 'snow, still going'].forEach((t, i) => {
    c.fillText(t, 92, 131 + i * 34);
    c.fillText('-', 72, 131 + i * 34);
  });
  // a sketch, gone over more than once
  for (let i = 0; i < 3; i++) {
    c.save();
    c.translate((r() - 0.5) * 4, (r() - 0.5) * 4);
    c.globalAlpha = 0.5;
    dome(c, 214, 418, 236 + r() * 8, { line: LEAD, thick: 2 });
    c.restore();
  }
  c.strokeStyle = LEAD;
  c.globalAlpha = 0.55;
  c.lineWidth = 1.8;
  for (let i = 0; i < 16; i++) {
    c.beginPath();
    c.moveTo(120 + i * 12, 424 + r() * 5);
    c.lineTo(104 + i * 12, 440 + r() * 8);
    c.stroke();
  }
  c.globalAlpha = 1;
  c.font = `500 31px ${HAND}`;
  c.fillText('looks good from here', 116, 492);
  c.restore();
}

/** Paints the sheet. The label carries the name and the date; the rest is there before anybody has given one. */
export function buildPrint() {
  const cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    c = cv.getContext('2d'),
    tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 8;
  work.tPrint.value = tex;
  let who = { name: '', since: null };
  /** The number of this globe: always the same for the same owner. */
  const no = () => `2027-${String((hashString(`${who.name}|${who.since || ''}`) >>> 0) % 9000 + 1000)}`; // prettier-ignore
  function paint(all = true) {
    if (all) {
      c.clearRect(0, 0, W, H);
      for (const fn of [envelope, ticket, puck, pins, page, token, tape, anvil]) {
        c.save();
        fn(c);
        c.restore();
      }
    } else c.clearRect(...AT.number);
    const n = no(),
      date = who.since
        ? new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(who.since))
        : '';
    c.save();
    label(c, who.name || 'you', date, n);
    c.restore();
    c.save();
    number(c, n);
    c.restore();
    tex.needsUpdate = true;
  }
  paint();
  return {
    paint,
    get number() {
      return no();
    },
    sign(name, since) {
      if (who.name === name && who.since === since) return;
      who = { name, since };
      paint(false);
    },
    canvas: cv,
    dispose() {
      tex.dispose();
    },
  };
}
