import { SHAPES } from './shapes.js';
import { makeRng } from '../../core/random.js';

// The stamp itself, seen from above in the hand of whoever runs the shrine office: a block of cypress sawn to the outline of
// its seal, with a turned knob. It comes down fast, stays, is rocked a little so that every edge takes, and is lifted slowly
// at first because the ink holds on to it. Drawn on a canvas that is larger than the page picture by MARGIN on every side.
export const MARGIN = 90;
const SECONDS = { down: 0.46, hold: 0.46, up: 0.62 },
  TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t,
  tone = (a, b, t) => `rgb(${a.map((v, i) => Math.round(mix(v, b[i], t))).join(' ')})`;

function block(c, m, z, squash, alpha) {
  const s = m.size / 2,
    path = SHAPES[m.shape].path,
    lift = z * m.size * 0.62,
    tall = m.size * 0.27 * (1 - squash * 0.05),
    grow = 1 + z * 0.3;
  c.save();
  c.globalAlpha = alpha;
  // the shadow comes to meet it
  c.save();
  c.shadowColor = `rgb(38 26 14 / ${0.5 - Math.min(0.3, z * 0.26)})`;
  c.shadowBlur = (5 + z * 38) * m.k;
  const far = 4000;
  c.shadowOffsetX = (far + 5 + z * m.size * 0.26) * m.k;
  c.shadowOffsetY = (9 + z * m.size * 0.34) * m.k;
  c.translate(m.x - far, m.y);
  c.rotate(m.turn);
  c.scale(s * (1.04 + z * 0.1), s * (1.04 + z * 0.1));
  c.beginPath();
  path(c);
  c.fill();
  c.restore();
  const layer = (t, style, extra = 0) => {
    c.save();
    c.translate(m.x, m.y - lift - t * tall * 1.0);
    c.rotate(m.turn + m.rock);
    const q = s * grow * (1 + t * 0.075);
    c.scale(q, q);
    c.beginPath();
    path(c);
    c.fillStyle = c.strokeStyle = style;
    c.lineJoin = 'round';
    c.lineWidth = 0.075 + extra;
    c.stroke();
    c.fill();
    c.restore();
  };
  const n = Math.max(8, Math.round(tall / 1.6));
  layer(0, 'rgb(120 26 24)');
  for (let i = 1; i <= n; i++) layer(i / n, i < n * 0.16 ? 'rgb(146 38 32)' : tone([112, 74, 42], [178, 128, 78], i / n));
  // the sawn face: rings of cypress, lit from the left
  c.save();
  c.translate(m.x, m.y - lift - tall);
  c.rotate(m.turn + m.rock);
  const q = s * grow * 1.075;
  c.scale(q, q);
  c.beginPath();
  path(c);
  c.lineJoin = 'round';
  c.lineWidth = 0.075;
  const g = c.createLinearGradient(-1, -1, 1, 1);
  g.addColorStop(0, '#e9c896');
  g.addColorStop(0.5, '#d5a970');
  g.addColorStop(1, '#b98a54');
  c.fillStyle = c.strokeStyle = g;
  c.stroke();
  c.fill();
  c.clip();
  const r = makeRng(m.seed ^ 77);
  c.lineWidth = 0.016;
  for (let i = 0; i < 17; i++) {
    const x = -1.2 + i * 0.15 + r() * 0.05;
    c.strokeStyle = `rgb(120 74 34 / ${0.12 + r() * 0.2})`;
    c.beginPath();
    c.moveTo(x, -1.2);
    c.bezierCurveTo(x + 0.12 * r(), -0.4, x - 0.14 * r(), 0.4, x + 0.05, 1.2);
    c.stroke();
  }
  c.restore();
  // the knob, turned from dark wood
  const R = m.size * 0.2 * grow,
    knob = m.size * 0.42;
  for (let i = 0; i <= 26; i++) {
    const t = i / 26,
      w =
        R *
        (t < 0.12
          ? 1.12
          : t < 0.5
            ? mix(0.98, 0.62, Math.sin(((t - 0.12) / 0.38) * Math.PI * 0.5))
            : t < 0.9
              ? mix(0.62, 1.05, Math.sin(((t - 0.5) / 0.4) * Math.PI * 0.5))
              : mix(1.05, 0.8, (t - 0.9) / 0.1)),
      x = m.x + m.rock * 60 * t,
      y = m.y - lift - tall - t * knob * (0.72 + z * 0.1),
      k = grow * (1 + t * 0.05);
    const d = c.createLinearGradient(x - w * k, y, x + w * k, y + w * 0.6);
    d.addColorStop(0, '#8a5636');
    d.addColorStop(0.32, '#5a3220');
    d.addColorStop(1, '#23110b');
    c.fillStyle = d;
    c.beginPath();
    c.ellipse(x, y, w * k, w * k * 0.93, 0, 0, TAU);
    c.fill();
    if (i === 26) {
      const e = c.createRadialGradient(x - w * 0.36, y - w * 0.4, 0, x, y, w * k * 1.05);
      e.addColorStop(0, 'rgb(255 226 190 / .72)');
      e.addColorStop(0.3, 'rgb(190 122 80 / .35)');
      e.addColorStop(1, 'rgb(60 30 18 / 0)');
      c.fillStyle = e;
      c.fill();
    }
  }
  c.restore();
}

/** m: a stamp as art.js composes it. touch(): the moment it meets the paper. Resolves when it has left the page; `cut` ends it early. */
export function stampDown(cv, m, { w, h, k, touch, cut }) {
  const W = w + MARGIN * 2,
    H = h + MARGIN * 2;
  cv.width = Math.round(W * k);
  cv.height = Math.round(H * k);
  const c = cv.getContext('2d'),
    p = { ...m, x: m.x + MARGIN, y: m.y + MARGIN, turn: m.turn || 0, rock: 0, k };
  return new Promise((done) => {
    let t0 = 0,
      met = false;
    const { down, hold, up } = SECONDS,
      end = () => {
        if (!met) touch();
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, cv.width, cv.height);
        done();
      };
    const frame = (now) => {
      t0 ||= now;
      const t = (now - t0) / 1000;
      if (cut() || t > down + hold + up) {
        end();
        return;
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(k, 0, 0, k, 0, 0);
      let z = 0,
        squash = 0,
        alpha = 1;
      p.rock = 0;
      if (t < down) {
        const u = t / down;
        z = 1.15 * (1 - u * u * (0.35 + 0.65 * u));
        alpha = Math.min(1, u * 5);
      } else {
        if (!met) {
          met = true;
          touch();
        }
        const u = (t - down) / hold;
        if (u < 1) {
          squash = Math.sin(Math.min(1, u * 1.6) * Math.PI * 0.5);
          p.rock = 0.022 * Math.sin(u * TAU * 1.15) * Math.sin(u * Math.PI);
        } else {
          const v = (t - down - hold) / up;
          z = 1.25 * v * v * (1.6 - 0.6 * v);
          alpha = 1 - Math.max(0, (v - 0.72) / 0.28);
        }
      }
      block(c, p, z, squash, alpha);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}
