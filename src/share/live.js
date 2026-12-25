import { h } from '../ui/dom.js';
import { TAU } from '../core/random.js';
import { PLAN, blocks } from './card.js';

// The little card on the Share slip. Its globe is the real one: a few times a second the ball is copied from the screen.
export function liveCard(ctx, W = 112) {
  const { engine, view } = ctx,
    plan = PLAN['4:5'],
    k = Math.min(2, devicePixelRatio || 1) >= 1.5 ? 2.5 : 2,
    w = Math.round(W * k),
    z = w / 900,
    hh = Math.round(plan.high * z),
    cv = h('canvas', { width: w, height: hh, class: 'way-live', 'aria-hidden': 'true' }),
    c = cv.getContext('2d'),
    [gx, gy, gw] = plan.globe,
    r = gw * 0.42 * z,
    x = gx * z,
    y = gy * z + r;
  let raf = 0,
    timer = 0,
    off = false;
  const s = blocks(ctx, '4:5', { words: false, width: w });
  s.proof(async () => {}).then(() => {
    if (!off) foot(s.el.getContext('2d'));
  });
  const back = s.el;
  /** What it stands on: walnut, tooled leather, brass and a buckle, as well as one can see them at this size. */
  function foot(b) {
    const ring = (v, rx, ry, tone) => {
      b.fillStyle = tone;
      b.beginPath();
      b.ellipse(x, y + r * v, r * rx, r * ry, 0, 0, TAU);
      b.fill();
    };
    ring(1.52, 1.34, 0.2, 'rgba(40,44,62,.32)');
    for (let v = 1.4; v > 0.82; v -= 0.04) ring(v, 1.14, 0.2, v > 1.24 ? '#33190d' : v > 0.94 ? '#6b3417' : '#3a1d10');
    ring(0.8, 1.05, 0.17, '#c79a4e');
    ring(1.28, 0.36, 0.13, '#d8b05c');
  }
  const paint = () => {
    raf = 0;
    if (off) return;
    const src = engine.canvas,
      sx = src.width / engine.W;
    let ox, oy, q;
    if (view.inside) {
      q = Math.min(src.width, src.height) * 0.62;
      ox = (src.width - q) / 2;
      oy = Math.max(0, src.height * 0.36 - q / 2);
    } else {
      const g = engine.glassRect();
      q = Math.min(g.z, g.w) * sx;
      ox = (g.x + g.z / 2) * sx - q / 2;
      oy = src.height - (g.y + g.w / 2) * sx - q / 2;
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
      if (q > 8) c.drawImage(src, ox, oy, q, q, x - r, y - r, r * 2, r * 2);
    } catch {
      /* the canvas is being changed */
    }
    c.restore();
    c.strokeStyle = 'rgba(20,16,24,.5)';
    c.lineWidth = k * 0.6;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.stroke();
    timer = setTimeout(next, ctx.calm ? 1500 : 220);
  };
  // asked for from outside a frame: it then comes after the globe's own drawing, while the picture is still there
  const next = () => {
    if (!off) raf = requestAnimationFrame(paint);
  };
  next();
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
