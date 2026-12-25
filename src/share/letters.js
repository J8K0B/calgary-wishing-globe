import { flakes, howler, massif, range, skyline, spruce, tower, wood } from '../ui/postcard/cuts.js';

// CALGARY in block letters, as on the big postcards of old: a picture in every letter. Together the letters are the Saddledome. They stand as tall as the Dome
// does there, high at both ends and low in the middle; along their heads runs the red band with its lamps, and in the saddle there is room for a line.
//
//   const word = new Word({ x, y, w, high, low })     x: its middle, y: its foot, w: its width, high and low: how tall it is at the ends and in the middle
//   word.top(x)                                       where the band runs there
//   word.clear(p)                                     takes a block's ink away from where the word stands, before word.print(p, ink) prints what is of that ink in it
const { abs, max, min, round, sqrt, hypot, PI, sin, cos } = Math;

/** u to the right, v up, both from 0 to 1: the outline, and the hole in it. */
const SHAPES = {
  C: [
    [[.16, 0], [.84, 0], [1, .09], [1, .35], [.65, .35], [.65, .245], [.59, .2], [.47, .2], [.41, .245], [.41, .755], [.47, .8], [.59, .8], [.65, .755], [.65, .65], [1, .65], [1, .91], [.84, 1], [.16, 1], [0, .91], [0, .09]],
  ],
  A: [
    [[0, 0], [.41, 0], [.41, .07], [.375, .07], [.405, .2], [.595, .2], [.625, .07], [.59, .07], [.59, 0], [1, 0], [1, .07], [.96, .07], [.77, 1], [.23, 1], [.04, .07], [0, .07]],
    [[.435, .345], [.565, .345], [.518, .66], [.482, .66]],
  ],
  L: [
    [[0, 0], [1, 0], [1, .35], [.75, .35], [.71, .205], [.49, .205], [.49, .93], [.54, .93], [.54, 1], [0, 1], [0, .93], [.05, .93], [.05, .07], [0, .07]],
  ],
  G: [
    [[.16, 0], [.84, 0], [1, .09], [1, .52], [.55, .52], [.55, .385], [.65, .385], [.65, .245], [.59, .2], [.47, .2], [.41, .245], [.41, .755], [.47, .8], [.59, .8], [.65, .755], [.65, .67], [1, .67], [1, .91], [.84, 1], [.16, 1], [0, .91], [0, .09]],
  ],
  R: [
    [[0, 0], [.47, 0], [.47, .07], [.42, .07], [.42, .35], [.5, .35], [.59, 0], [1, 0], [1, .07], [.965, .07], [.87, .42], [1, .52], [1, .91], [.84, 1], [0, 1], [0, .93], [.05, .93], [.05, .07], [0, .07]],
    [[.42, .55], [.58, .55], [.645, .595], [.645, .76], [.58, .8], [.42, .8]],
  ],
  Y: [
    [[.26, 0], [.74, 0], [.74, .07], [.7, .07], [.7, .42], [.95, .93], [1, .93], [1, 1], [.56, 1], [.56, .93], [.6, .93], [.5, .7], [.4, .93], [.44, .93], [.44, 1], [0, 1], [0, .93], [.05, .93], [.3, .42], [.3, .07], [.26, .07]],
  ],
}; // prettier-ignore
const WIDE = { C: 0.98, A: 1.1, L: 0.9, G: 1.02, R: 1.08, Y: 1.06 };

const EDGE = 3.4, //  the white between a picture and what is round the letter
  LINE = 2.2, //      the dark line about that
  DEEP = 13; //       how thick the letters are

export class Word {
  constructor({ x, y, w, high, low, text = 'CALGARY', gap = 0.075 }) {
    Object.assign(this, { x, y, w, high, low, k: w / 820 });
    const all = [...text],
      sum = all.reduce((s, l) => s + WIDE[l], 0) + gap * (all.length - 1),
      one = w / sum;
    let at = x - w / 2;
    this.letters = all.map((l, i) => {
      const wide = WIDE[l] * one,
        m = { l, i, x: at, w: wide, tall: this.tall(at + wide / 2) };
      at += wide + gap * one;
      m.path = new Path2D();
      for (const ring of SHAPES[l]) this.#cut(m, ring);
      return m;
    });
    this.whole = new Path2D();
    for (const m of this.letters) this.whole.addPath(m.path);
  }
  /** How tall the word is at x: the line of the roof. */
  tall(x) {
    const t = min(1.12, abs((x - this.x) / (this.w / 2)));
    return this.low + (this.high - this.low) * t ** 1.9;
  }
  #cut(m, ring) {
    ring.forEach(([u, v], i) => {
      const [a, b] = ring[(i + 1) % ring.length],
        n = max(1, round(hypot((a - u) * m.w, (b - v) * m.tall) / 5));
      for (let j = 0; j < n; j++) {
        const x = m.x + (u + ((a - u) * j) / n) * m.w,
          y = this.y - (v + ((b - v) * j) / n) * this.tall(x);
        m.path[i || j ? 'lineTo' : 'moveTo'](x, y);
      }
    });
    m.path.closePath();
  }
  /** The line on which the band lies. */
  top(x) {
    return this.y - this.tall(x) - 19 * this.k;
  }
  #band(p, up, down) {
    const { x, w, k } = this,
      half = w / 2 + 17 * k,
      line = (by) => range(41, (_, u) => [x + (2 * u - 1) * half, this.top(x + (2 * u - 1) * half) + by * k]);
    p.ribbon(line(up), line(down));
  }
  /** The roof behind the band: from the front one sees a little of it, and its cables. */
  #roof(p, draw) {
    const { x, w, k } = this,
      half = w / 2 + 6 * k,
      near = range(41, (_, u) => [x + (2 * u - 1) * half, this.top(x + (2 * u - 1) * half) - 4 * k]),
      far = near.map(([a, b]) => [a, b - 25 * k * sqrt(max(0, 1 - ((a - x) / half) ** 2))]);
    draw(p, near, far);
  }
  #lamps(p, r) {
    const { x, w, k } = this,
      n = 33;
    for (let i = 0; i < n; i++) {
      const a = x + ((2 * i) / (n - 1) - 1) * (w / 2 + 10 * k);
      p.disc(a, this.top(a) - 11 * k, r * k);
    }
  }
  #solid(c, more = 0) {
    const { k } = this;
    c.lineJoin = 'round';
    c.lineWidth = 2 * (EDGE + LINE + more) * k;
    for (let i = 0; i <= DEEP; i += 1) {
      c.save();
      c.translate(i * 0.75 * k, i * k);
      c.fill(this.whole, 'evenodd');
      c.stroke(this.whole);
      c.restore();
    }
  }
  /** Nothing of this ink where the word stands. */
  clear(p) {
    const { c } = p;
    p.away(() => {
      this.#solid(c);
      this.#band(p, -13, 10);
      this.#roof(p, (q, near, far) => q.ribbon(near, far));
      this.#lamps(p, 8.4);
    });
  }
  print(p, ink) {
    const { c } = p,
      { k } = this;
    if (ink === 'night') {
      this.#solid(c);
      p.away(() => {
        c.lineWidth = 2 * EDGE * k;
        c.stroke(this.whole);
        c.fill(this.whole, 'evenodd');
        this.#band(p, -13, 10);
      });
      this.#band(p, -11.5, 8.5);
      p.away(() => this.#band(p, -9.5, 6.5));
      this.#lamps(p, 6.6);
      p.away(() => this.#lamps(p, 4.9));
      this.#roof(p, (q, near, far) => q.line(far, 1.7 * k));
      p.away(() => this.#lamps(p, 4.9));
    }
    if (ink === 'red') this.#band(p, -9.5, 6.5);
    if (ink === 'gold') this.#lamps(p, 4.9);
    if (ink === 'ice') this.#roof(p, (q, near, far) => {
        q.ribbon(near, far);
        q.away(() => {
          for (let i = 3; i < 38; i += 2) q.furrow(far[i][0], far[i][1] + 1, near[i][0], near[i][1] - 1, 1.5 * k);
        });
      }); // prettier-ignore
    if (ink === 'ice' || ink === 'red') p.away(() => this.#lamps(p, 6.2)); // nothing under the lamps, or they do not shine
    for (const m of this.letters) {
      const draw = PICTURES[m.i]?.[ink];
      if (!draw) continue;
      c.save();
      c.clip(m.path, 'evenodd');
      c.translate(m.x, this.y);
      c.scale(m.w / 112, m.w / 112);
      draw(p, (m.tall * 112) / m.w);
      c.restore();
    }
    // the white edge of the letters
    p.away(() => {
      c.lineJoin = 'round';
      c.lineWidth = 2 * EDGE * k;
      if (ink !== 'night') c.stroke(this.whole);
      else
        for (const m of this.letters) {
          c.save();
          c.clip(m.path, 'evenodd');
          c.stroke(m.path);
          c.restore();
        }
    });
  }
}

/** A letter is 112 wide and h high here; its foot is at 0, and up is less. */
const all = (p, h) => p.poly([[-4, 6], [116, 6], [116, -h - 60], [-4, -h - 60]], 0); // prettier-ignore
const gondolas = (h) => range(12, (i) => { const a = (i / 12) * PI * 2 + 0.2; return [58 + cos(a) * 88, -h * 0.49 + sin(a) * h * 0.4, i]; }); // prettier-ignore
const peak = (h) => massif([[-6, -h * 0.42, -70, 50], [118, -h * 0.46, 60, 170], [56, -h * 0.94, -26, 138]], -16, { seed: 'letter' }); // prettier-ignore
const cakes = (h) => {
  const n = 7,
    step = (h * 0.86) / n;
  return range(n, (i) => ({ y: -6 - i * step, r: 52 - i * 4.6, t: step * 0.8, x: 56 + (i & 1 ? 2.2 : -1.6) }));
};
const cake = (p, { x, y, r, t }, by = 0) =>
  p.c.beginPath() || (p.c.roundRect(x - r - by, y - t - by, 2 * (r + by), t + 2 * by, t * 0.48), p.c.fill());
const bow = (h) => [[-6, -h - 12], [18, -h * 0.84], [38, -h * 0.6], [55, -h * 0.42], [57, -h * 0.2], [54, 12]]; // prettier-ignore
const elbow = (h) => [[118, -h - 12], [94, -h * 0.84], [75, -h * 0.6], [57, -h * 0.42]]; // prettier-ignore

/** The bridge over the Bow, from bank to bank. */
const SPAN = (h) => [[3, -h * 0.735], [50, -h * 0.665]]; // prettier-ignore
const span = (p, h, w) => p.line(SPAN(h), w, { smooth: false, round: false });

/** What stands in the letters, ink by ink. */
const PICTURES = [
  // C: the wheel on the midway, after dark
  {
    denim(p, h) {
      all(p, h);
      p.away(() => {
        const w = gondolas(h);
        p.line(w.map(([x, y]) => [x, y]), 5.4, { closed: true });
        for (const [x, y] of w) p.furrow(58, -h * 0.49, x, y, 2.6).disc(x, y, 11.5);
        flakes(p, 0, -h, 112, h, 26, 0.8, 1.9);
      }); // prettier-ignore
    },
    gold(p, h) {
      const w = gondolas(h);
      p.line(
        w.map(([x, y]) => [x, y]),
        4.2,
        { closed: true },
      );
      for (const [x, y] of w) p.furrow(58, -h * 0.49, x, y, 1.9);
      p.away(() => { for (const [x, y] of w) p.disc(x, y, 11.5); }); // prettier-ignore
    },
    red: (p, h) => { for (const [x, y, i] of gondolas(h)) if (i & 1) p.blob([[x - 8, y - 2], [x, y - 9], [x + 8, y - 2], [x + 6, y + 6], [x - 6, y + 6]]); }, // prettier-ignore
    night: (p, h) => { for (const [x, y, i] of gondolas(h)) if (!(i & 1)) p.blob([[x - 8, y - 2], [x, y - 9], [x + 8, y - 2], [x + 6, y + 6], [x - 6, y + 6]]); }, // prettier-ignore
  },
  // A: a mountain, because it is one
  {
    rust(p, h) {
      all(p, h);
      p.away(() => {
        peak(h).all(p);
        p.box(-4, -18, 120, 30);
        p.chatter(0, -h, 112, h * 0.5, { n: 16, long: [16, 40], thick: [1, 2.2] });
      });
    },
    denim: (p, h) => peak(h).shade(p, { line: 1.6 }),
    pine: (p) => wood(p, [[-4, -4], [116, -7]], 27, { seed: 'letter' }), // prettier-ignore
  },
  // L: the Tower with its flame, and downtown at its feet
  {
    gold(p, h) {
      p.rays(30, -h * 0.84, 15, h * 1.3, 22, { share: 0.52 });
      p.disc(30, -h * 0.84, 13);
      p.away(() => {
        tower(p, 30, 4, h * 0.84, 'all');
        skyline(p, 47, 8, 58, 'all');
      });
      skyline(p, 47, 8, 58, 'windows', { lit: 0.8, w: 1.5, h: 2 });
    },
    night(p, h) {
      skyline(p, 47, 8, 58, 'all');
      p.away(() => skyline(p, 47, 8, 58, 'windows', { lit: 0.8, w: 1.5, h: 2 }));
      tower(p, 30, 4, h * 0.84, 'shaft');
      tower(p, 30, 4, h * 0.84, 'cup');
      tower(p, 30, 4, h * 0.84, 'roof');
    },
    red(p, h) {
      tower(p, 30, 4, h * 0.84, 'panels');
      tower(p, 30, 4, h * 0.84, 'flame', { k: 1.5 });
    },
  },
  // G: the rink from above
  {
    ice: (p, h) => p.chatter(0, -h, 112, h, { n: 44, long: [14, 46], thick: [0.7, 1.7], tilt: 0.5 }),
    red(p, h) {
      p.box(-4, -h * 0.5 - 3.4, 120, 6.8);
      p.line(
        range(40, (i) => [56 + cos((i / 40) * PI * 2) * 47, -h * 0.5 + sin((i / 40) * PI * 2) * 47]),
        3.4,
        { closed: true },
      );
      for (const [x, y] of [[21, 0.13], [91, 0.13], [21, 0.87], [91, 0.87]]) p.disc(x, -h * y, 5); // prettier-ignore
    },
    denim: (p, h) => p.box(-4, -h * 0.27 - 4, 120, 8).box(-4, -h * 0.73 - 4, 120, 8),
    ink: (p, h) => p.disc(24, -h * 0.4, 9, 5.4),
  },
  // A: flapjacks, with butter
  {
    ice(p, h) {
      all(p, h);
      p.away(() => { for (const c of cakes(h)) cake(p, c, 1.6); }); // prettier-ignore
    },
    gold: (p, h) => { for (const c of cakes(h)) cake(p, c); }, // prettier-ignore
    rust(p, h) {
      const list = cakes(h),
        t = list.at(-1);
      for (const { x, y, r, t: th } of list) p.furrow(x - r * 0.94, y - th * 0.16, x + r * 0.94, y - th * 0.16, th * 0.13, 2);
      // the syrup
      p.blob([[t.x - 23, t.y - t.t + 1], [t.x, t.y - t.t - 3], [t.x + 23, t.y - t.t + 1], [t.x + 25, t.y + 7], [t.x + 20, t.y + 26], [t.x + 15, t.y + 6], [t.x + 6, t.y + 2], [t.x + 1, t.y + 15], [t.x - 5, t.y + 3], [t.x - 14, t.y + 4], [t.x - 18, t.y + 38], [t.x - 24, t.y + 9]]); // prettier-ignore
      p.away(() => p.poly([[t.x - 12, t.y - t.t - 1], [t.x - 9, t.y - t.t - 11], [t.x + 12, t.y - t.t - 9], [t.x + 10, t.y - t.t + 2]], 0)); // prettier-ignore
    },
  },
  // R: the one who brings the mail, and the moon
  {
    night(p, h) {
      all(p, h);
      p.away(() => {
        p.disc(27, -h * 0.6, 37);
        flakes(p, 0, -h, 112, h, 34, 0.7, 1.8);
      });
    },
    gold: (p, h) => p.disc(27, -h * 0.6, 37),
    ink(p, h) {
      p.ground([[-6, -h * 0.44], [22, -h * 0.465], [48, -h * 0.4], [84, -h * 0.22], [118, -h * 0.17]], { foot: 14 }); // prettier-ignore
      howler(p, 22, -h * 0.455, h * 0.245);
      spruce(p, 98, -h * 0.16, h * 0.3, p.r);
      spruce(p, 76, -h * 0.2, h * 0.2, p.r);
    },
  },
  // Y: the Bow and the Elbow, who draw one every day, and the red bridge
  {
    pine(p, h) {
      all(p, h);
      p.away(() => {
        p.line(bow(h), 21).line(elbow(h), 17);
        p.chatter(0, -h, 112, h, { n: 26, long: [8, 26], thick: [0.7, 1.5] });
        span(p, h, 13);
      });
    },
    gold: (p, h) =>
      p.chatter(0, -h, 112, h, { n: 26, long: [8, 26], thick: [0.7, 1.4] }).away(() => {
        p.line(bow(h), 21).line(elbow(h), 17);
        span(p, h, 13);
      }),
    sky(p, h) {
      p.line(bow(h), 19).line(elbow(h), 15);
      p.away(() => {
        for (const [x, y] of [[14, 0.86], [45, 0.52], [57, 0.33], [55, 0.2], [58, 0.1], [97, 0.86], [84, 0.72], [70, 0.55]]) p.furrow(x - 6, -h * y, x + 6, -h * y, 1.3); // prettier-ignore
        span(p, h, 13);
      });
    },
    red(p, h) {
      span(p, h, 11);
      p.away(() => {
        const [a, b] = SPAN(h);
        for (let i = 0; i < 5; i++) {
          const x = (t) => a[0] + (b[0] - a[0]) * t,
            y = (t) => a[1] + (b[1] - a[1]) * t,
            t = 0.06 + i * 0.18;
          p.line([[x(t), y(t) - 3.4], [x(t + 0.18), y(t + 0.18) + 3.4]], 1.3).line([[x(t), y(t) + 3.4], [x(t + 0.18), y(t + 0.18) - 3.4]], 1.3); // prettier-ignore
        }
      });
    },
  },
];
