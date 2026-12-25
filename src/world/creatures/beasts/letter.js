import { HAND, READ, SHOW, fitText } from '../../../core/ink.js';
import { css } from '../../../core/palette.js';
import { rng } from '../../../core/random.js';

// What is written on the letter in the coyote's mouth: whose it is, by hand. The paper itself is part of his mouth (coyote.js), the writing a patch of the ink atlas.
const W = 480,
  H = 316;

export class Letter {
  /** page: the Vector4 behind the paper of his material (Looks.page) */
  constructor(ctx, page) {
    this.ctx = ctx;
    this.name = '';
    this.kind = 'letter';
    this.region = ctx.ink.region('coyote-letter', W, H, (c) => this.paint(c));
    const { u0, v0, u1, v1 } = this.region;
    page.set(u0, v0, u1, v1);
    const sign = () => this.write(null, this.kind);
    this.off = [ctx.bus.on('owner', sign), ctx.bus.on('ready', sign)];
    sign();
  }
  write(to, kind = 'letter') {
    const { ctx } = this,
      name = to || ctx.visitor?.firstName || ctx.owner?.firstName || '';
    if (name === this.name && kind === this.kind) return;
    this.name = name;
    this.kind = kind;
    ctx.ink.paint('coyote-letter');
    if (name) ctx.ink.loadGlyphs(name, HAND).then((more) => more && this.name === name && ctx.ink.paint('coyote-letter'));
  }
  paint(c) {
    const r = rng('letter'),
      ink = css('ink'),
      red = css('signal'),
      blue = css('denim');
    // the red and blue edge of a letter that has come a long way, even if this one has only crossed the river
    const n = 15,
      m = 10,
      b = 15,
      edge = (x, y, w, across) => {
        const step = w / n;
        for (let i = 0; i < n; i++) {
          c.fillStyle = i % 2 ? blue : red;
          const a = i * step + step * 0.22,
            e = a + step * 0.56;
          c.beginPath();
          if (across) {
            c.moveTo(x + a + 5, y);
            c.lineTo(x + e + 5, y);
            c.lineTo(x + e - 5, y + b);
            c.lineTo(x + a - 5, y + b);
          } else {
            c.moveTo(x, y + a + 5);
            c.lineTo(x, y + e + 5);
            c.lineTo(x + b, y + e - 5);
            c.lineTo(x + b, y + a - 5);
          }
          c.fill();
        }
      };
    edge(m, m, W - 2 * m, true);
    edge(m, H - m - b, W - 2 * m, true);
    c.save();
    c.beginPath();
    c.rect(0, m + b + 4, W, H - 2 * (m + b + 4));
    c.clip();
    edge(m, m, H - 2 * m, false);
    edge(W - m - b, m, H - 2 * m, false);
    c.restore();
    // the stamp: a red saddle under the sun, with its teeth
    const sx = W - 128,
      sy = 40,
      sw = 82,
      sh = 98;
    c.fillStyle = '#fbf5e6';
    c.fillRect(sx, sy, sw, sh);
    c.fillStyle = css('turquoise');
    c.fillRect(sx + 8, sy + 8, sw - 16, sh - 16);
    c.fillStyle = css('amber');
    c.beginPath();
    c.arc(sx + sw * 0.52, sy + 42, 13, 0, 7);
    c.fill();
    c.fillStyle = css('concrete');
    c.beginPath();
    c.moveTo(sx + 15, sy + 44);
    c.quadraticCurveTo(sx + sw / 2, sy + 76, sx + sw - 13, sy + 38);
    c.lineTo(sx + sw - 17, sy + 78);
    c.lineTo(sx + 19, sy + 78);
    c.fill();
    c.strokeStyle = red;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(sx + 13, sy + 43);
    c.quadraticCurveTo(sx + sw / 2, sy + 76, sx + sw - 11, sy + 37);
    c.stroke();
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i <= 9; i++)
      for (const y of [sy, sy + sh]) {
        c.beginPath();
        c.arc(sx + (i / 9) * sw, y, 3.1, 0, 7);
        c.fill();
      }
    for (let i = 1; i < 11; i++)
      for (const x of [sx, sx + sw]) {
        c.beginPath();
        c.arc(x, sy + (i / 11) * sh, 3.1, 0, 7);
        c.fill();
      }
    c.globalCompositeOperation = 'source-over';
    // the postmark
    c.save();
    c.translate(sx - 18, sy + 50);
    c.rotate(-0.2);
    c.globalAlpha = 0.62;
    c.strokeStyle = c.fillStyle = ink;
    c.lineWidth = 2.6;
    for (const q of [35, 22]) {
      c.beginPath();
      c.arc(0, 0, q, 0, 7);
      c.stroke();
    }
    c.font = `600 11px ${READ}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [word, from, turn] of [
      ['CALGARY', -Math.PI / 2, 1],
      ['ALBERTA', Math.PI / 2, -1],
    ])
      [...word].forEach((l, i) => {
        const a = from + turn * (i - 3) * 0.34;
        c.save();
        c.translate(Math.cos(a) * 28.5, Math.sin(a) * 28.5);
        c.rotate(a + (turn * Math.PI) / 2);
        c.fillText(l, 0, 0);
        c.restore();
      });
    c.font = `400 15px ${SHOW}`;
    c.fillText('2027', 0, 1);
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      for (let x = 36; x < 112; x += 4) c[x > 36 ? 'lineTo' : 'moveTo'](x, -22 + i * 11 + 3.4 * Math.sin(x * 0.16));
      c.stroke();
    }
    c.restore();
    // and the address, by a hand that was in a good mood
    c.fillStyle = blue;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    c.save();
    c.translate(62, 186);
    c.rotate(-0.035);
    const name = this.name || 'You';
    fitText(c, name, 330, 82, HAND, 700);
    c.fillText(name, 0, 0);
    c.font = `500 37px ${HAND}`;
    c.fillText('inside the snow globe', 22, 44);
    c.fillText('Calgary, Alberta', 44, 82);
    c.restore();
    // a thumb has been here
    for (let i = 0; i < 26; i++) {
      c.fillStyle = `rgba(110,84,52,${0.03 + r() * 0.05})`;
      c.beginPath();
      c.arc(r() * W, r() * H, 1 + r() * 5, 0, 7);
      c.fill();
    }
  }
  dispose() {
    this.off.forEach((o) => o());
  }
}
