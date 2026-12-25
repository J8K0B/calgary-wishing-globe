import { h } from '../ui/dom.js';
import { SHOW } from '../core/ink.js';
import { TAU } from '../core/random.js';
import { gold, mist, sheet, sun, washi } from './print.js';

// The little card on the Share slip. Its globe is the real one: a few times a second the ball is copied from the screen.
export function liveCard(ctx, W = 112, H = 140) {
  const { engine, view } = ctx,
    k = Math.min(2, devicePixelRatio || 1) >= 1.5 ? 2 : 1.5,
    w = Math.round(W * k),
    hh = Math.round(H * k),
    cv = h('canvas', { width: w, height: hh, class: 'way-live', 'aria-hidden': 'true' }),
    c = cv.getContext('2d'),
    paper = washi(w * 2, hh * 2, 4),
    pc = paper.getContext('2d'),
    back = sheet(w, hh);
  let raf = 0,
    timer = 0,
    off = false;
  pc.scale(w / 144, hh / 180);
  sun(pc, 82, 92, 62, { seed: 3 });
  mist(
    pc,
    [
      [-10, 62, 70],
      [-10, 72, 104],
      [10, 82, 70],
    ],
    10,
  );
  pc.setTransform(1, 0, 0, 1, 0, 0);
  gold(pc, w * 2, hh * 2, { seed: 5, many: 260, s: k * 0.5, where: (x, y) => Math.max(0, 0.8 - x - y) });
  const b = back.getContext('2d');
  b.imageSmoothingQuality = 'high';
  b.drawImage(paper, 0, 0, w, hh);
  paper.width = 0;
  const x = w * 0.43,
    y = hh * 0.57,
    r = w * 0.345;
  b.fillStyle = 'rgba(50,32,20,.28)';
  b.beginPath();
  b.ellipse(x + r * 0.06, y + r * 1.27, r * 1.16, r * 0.16, 0, 0, TAU);
  b.fill(); // the lacquered foot
  for (const [dy, rx, ry, tone] of [
    [1.12, 1.09, 0.2, '#1a0f10'],
    [1, 1.06, 0.19, '#2a1516'],
    [0.9, 1, 0.17, '#120b0d'],
    [0.8, 0.95, 0.15, '#c79a4e'],
  ]) {
    b.fillStyle = tone;
    b.beginPath();
    b.ellipse(x, y + r * dy, r * rx, r * ry, 0, 0, TAU);
    b.fill();
  }
  b.fillStyle = '#1d1a18';
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  b.font = `${w * 0.17}px ${SHOW}`;
  [...'謹賀新年'].forEach((ch, i) => b.fillText(ch, w * 0.875, hh * (0.13 + i * 0.125)));
  b.fillStyle = '#b3222a';
  b.fillRect(w * 0.82, hh * 0.86, w * 0.11, w * 0.11);
  b.fillStyle = 'rgba(29,26,24,.55)';
  for (const [u, l] of [
    [0.885, 0.46],
    [0.915, 0.34],
  ])
    b.fillRect(w * 0.08, hh * u, w * l, k * 0.8);
  const paint = () => {
    raf = 0;
    if (off) return;
    const src = engine.canvas,
      sx = src.width / engine.W;
    let ox, oy, s;
    if (view.inside) {
      s = Math.min(src.width, src.height) * 0.62;
      ox = (src.width - s) / 2;
      oy = Math.max(0, src.height * 0.36 - s / 2);
    } else {
      const g = engine.glassRect();
      s = Math.min(g.z, g.w) * sx;
      ox = (g.x + g.z / 2) * sx - s / 2;
      oy = src.height - (g.y + g.w / 2) * sx - s / 2;
    }
    c.drawImage(back, 0, 0);
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.clip();
    c.fillStyle = '#25406e';
    c.fillRect(0, 0, w, hh);
    c.imageSmoothingQuality = 'high';
    try {
      if (s > 8) c.drawImage(src, ox, oy, s, s, x - r, y - r, r * 2, r * 2);
    } catch {
      /* the canvas is being changed */
    }
    c.restore();
    c.strokeStyle = 'rgba(20,16,24,.5)';
    c.lineWidth = k * 0.7;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
    timer = setTimeout(next, ctx.calm ? 1500 : 220);
  };
  // asked for from outside a frame: it then comes after the globe's own drawing, while the picture is still there
  const next = () => {
    if (!off) raf = requestAnimationFrame(paint);
  };
  paint();
  return {
    el: cv,
    stop() {
      off = true;
      clearTimeout(timer);
      cancelAnimationFrame(raf);
      cv.width = back.width = 0;
    },
  };
}
