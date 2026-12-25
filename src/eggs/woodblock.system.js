import { isMountain } from './woodblock/gesture.js';
import { SHOW, fitText } from '../core/ink.js';
import { makeRng } from '../core/random.js';

// The Floating World. Breathe on the glass, draw the mountain in one stroke, and the picture turns over into a woodblock
// print of itself: ten impressions a second, for a minute. Escape or another stroke turns it back.
// The printing is done by core/post/print.js; here are the gesture, the title piece and the timing.
const TITLE = '冨嶽',
  UNDER = '新年雪景'; // "Mount Fuji", "a view of snow at New Year"
const IN = 2.3,
  OUT = 1.1,
  STAY = 60;

/** Title, signature and seal on one canvas. Red channel: black ink. Green: the ground of the cartouche. Blue: the seal. */
async function titlePiece(name, drawHanko) {
  const W = 400,
    H = 860,
    cv = Object.assign(document.createElement('canvas'), { width: W, height: H }),
    c = cv.getContext('2d', { willReadFrequently: true }),
    r = makeRng(`print:${name}`);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  c.lineJoin = 'round';
  // a box whose sides were cut by hand
  const box = (x, y, w, h, j) => {
    c.beginPath();
    const n = 9;
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < n; i++) {
        const t = i / n,
          o = r.range(-j, j);
        const [px, py] = [
          [x + w * t, y + o],
          [x + w + o, y + h * t],
          [x + w - w * t, y + h + o],
          [x + o, y + h - h * t],
        ][s];
        if (s + i) c.lineTo(px, py);
        else c.moveTo(px, py);
      }
    c.closePath();
  };
  const bx = 186,
    bw = 202,
    bh = 636;
  c.fillStyle = '#0f0';
  box(bx, 12, bw, bh, 1);
  c.fill();
  c.strokeStyle = '#f00';
  c.lineWidth = 9;
  box(bx, 12, bw, bh, 1.2);
  c.stroke();
  c.lineWidth = 3;
  box(bx + 14, 26, bw - 28, bh - 28, 0.8);
  c.stroke();
  c.fillStyle = '#f00';
  const end = verticalText(c, TITLE, bx + bw / 2, 50, 150, 1.05, SHOW);
  verticalText(c, UNDER, bx + bw / 2, end + 26, 56, 1.08, SHOW);
  // signature on a slip of its own: the visitor is the artist. Latin names lie on their side, as they do in vertical writing.
  const x = 98,
    top = 60,
    room = 330;
  let foot;
  if (/^[\u3000-\u9fff\uac00-\ud7af・ー]+$/u.test(name))
    foot = verticalText(c, name, x, top, Math.min(70, room / name.length / 1.04), 1.04, SHOW);
  else {
    c.save();
    c.translate(x, top);
    c.rotate(Math.PI / 2);
    const size = fitText(c, name, room, 70, SHOW);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.font = `400 ${size}px ${SHOW}`;
    c.fillText(name, 0, 0);
    foot = top + c.measureText(name).width;
    c.restore();
  }
  foot = verticalText(c, '筆', x, foot + 14, 62, 1, SHOW) + 22;
  c.fillStyle = '#0f0';
  box(x - 48, 34, 96, foot - 34, 1);
  c.fill();
  c.strokeStyle = '#f00';
  c.lineWidth = 5;
  box(x - 48, 34, 96, foot - 34, 1.2);
  c.stroke();
  // seal
  const s = 128,
    sx = x,
    sy = foot + 26 + s / 2,
    one = Object.assign(document.createElement('canvas'), { width: s, height: s }),
    o = one.getContext('2d', { willReadFrequently: true });
  let cut = false;
  if (drawHanko)
    try {
      drawHanko(o, { name, x: s / 2, y: s / 2, size: s * 0.96, seed: name });
      cut = true;
    } catch {
      o.clearRect(0, 0, s, s);
    }
  if (!cut) {
    o.fillStyle = '#c22';
    o.beginPath();
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * 6.2832,
        k = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.92,
        q = s * 0.46 * k + r.range(-1.6, 1.6);
      o.lineTo(s / 2 + Math.cos(a) * q, s / 2 + Math.sin(a) * q);
    }
    o.fill();
    o.globalCompositeOperation = 'destination-out';
    o.lineWidth = 3.4;
    o.strokeRect(s * 0.11, s * 0.11, s * 0.78, s * 0.78);
    const ch = [...name][0]?.toUpperCase() || '富';
    o.textAlign = 'center';
    o.textBaseline = 'middle';
    o.font = `400 ${s * 0.66}px ${SHOW}`;
    o.fillText(ch, s / 2, s * 0.53);
  }
  const img = o.getImageData(0, 0, s, s),
    d = img.data; // whatever is red becomes the blue channel
  for (let i = 0; i < d.length; i += 4) {
    const red = (d[i + 3] / 255) * Math.max(0, Math.min(1, (d[i] - (d[i + 1] + d[i + 2]) / 2) / 90));
    d[i] = d[i + 1] = 0;
    d[i + 2] = red * 255;
    d[i + 3] = 255;
  }
  o.globalCompositeOperation = 'source-over';
  o.putImageData(img, 0, 0);
  c.drawImage(one, sx - s / 2, sy - s / 2);
  return { canvas: cv, seal: [sx / W, sy / H] };
}

export default {
  id: 'woodblock',
  order: 80,
  init(ctx) {
    const { engine, bus, quality, flags } = ctx,
      { post } = engine,
      { look } = post;
    let press = null,
      making = null,
      state = 'off',
      w = 0,
      stay = 0,
      knocks = 0,
      turn = 0;

    /** Fetch and compile the press. Done in idle time once everything else is there, so the secret answers at once. */
    const prepare = () =>
      (making ??= import('../core/post/print.js')
        .then(async ({ Press }) => {
          const p = new Press(post);
          await engine.compile(post.programs(p.mats));
          press = p;
          return p;
        })
        .catch((e) => {
          making = null;
          throw e;
        }));
    bus.once('detailed', () => setTimeout(() => prepare().catch(() => {}), 5000));

    async function on({ now = false } = {}) {
      if (state === 'in' || state === 'on') return;
      state = 'in';
      const mine = ++turn; // whoever turns back while the press is still being set up is not overruled
      try {
        const name = ctx.visitor?.firstName || ctx.owner?.firstName || '富士';
        const [p, hanko] = await Promise.all([
          prepare(),
          import('../ui/book/seal.js').catch(() => null),
          ctx.ink.loadGlyphs(`${TITLE}${UNDER}筆${name}`, ['Sancreek']),
        ]);
        const t = await titlePiece(name, hanko?.drawHanko);
        if (mine !== turn) return;
        p.setTitle(t.canvas, t.seal);
        p.open();
        p.leaving = false;
        p.steady = ctx.calm || flags.still;
      } catch (e) {
        console.error('[woodblock]', e);
        if (mine === turn) state = 'off';
        return;
      }
      w = Math.max(w, 1e-3);
      knocks = 0;
      quality.paused = true;
      if (now || flags.still) {
        w = 1;
        arrive();
      } else ctx.audio.play('paper', { gain: 0.8 });
      look.woodblock = w;
    }
    function arrive() {
      state = 'on';
      stay = STAY;
      ctx.discover('woodblock');
    }
    function off() {
      if (state !== 'on' && state !== 'in') return;
      turn++;
      // nothing to be seen yet
      if (!w) {
        state = 'off';
        return;
      }
      state = 'out';
      press.leaving = true;
      w = Math.min(w, 1);
      ctx.audio.play('paper', { gain: 0.6, rate: 1.12 });
    }
    function end() {
      state = 'off';
      w = look.woodblock = 0;
      press.close();
      quality.paused = false;
      quality.settle();
    }

    bus.on('glass:stroke', ({ points } = {}) => {
      if (state === 'on') off();
      else if (state === 'off' && isMountain(points, engine.cssW / engine.cssH)) on();
    });
    addEventListener(
      'keydown',
      (e) => {
        if (e.key !== 'Escape' || !w || state === 'out' || ctx.ui.panel) return;
        e.stopImmediatePropagation();
        off();
      },
      true,
    );
    bus.on('context:lost', () => {
      turn++;
      if (state !== 'off') {
        state = 'off';
        w = look.woodblock = 0;
        press?.close();
        quality.paused = false;
      }
    });
    ctx.eggs.define('woodblock', () => on());

    return {
      on,
      off,
      get state() {
        return state;
      },
      update(dt) {
        if (state === 'in' && w > 0) {
          w = Math.min(1, w + dt / IN);
          // the pad comes down, once per block
          if (knocks < 3 && w > 0.4 + knocks * 0.18) {
            knocks++;
            ctx.audio.play('wood.knock', { gain: 0.22, rate: 0.85 + knocks * 0.12 });
          }
          if (knocks === 3 && w > 0.92) {
            knocks++;
            ctx.audio.play('stamp', { gain: 0.7 });
          }
          if (w === 1) arrive();
        } else if (state === 'on') {
          if ((stay -= dt) <= 0) off();
        } else if (state === 'out') {
          w -= dt / OUT;
          if (w <= 0) {
            end();
            return;
          }
        } else return;
        look.woodblock = w;
      },
    };
  },
};
/** Vertical Japanese writing, one glyph under another, centred on x. Returns the bottom y. */
function verticalText(c, text, x, y, size, gap = 1.04, family = SHOW) {
  c.font = `400 ${size}px ${family}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  let yy = y + size / 2;
  for (const ch of text) {
    if (/[ー〜（）()―-]/.test(ch)) {
      c.save();
      c.translate(x, yy);
      c.rotate(Math.PI / 2);
      c.fillText(ch, 0, 0);
      c.restore();
    } else c.fillText(ch, x, yy);
    yy += size * gap;
  }
  return yy - size / 2;
}
