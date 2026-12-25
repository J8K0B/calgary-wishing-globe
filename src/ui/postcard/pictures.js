import {
  GREET,
  SIT,
  STROLL,
  WALK,
  coyote,
  cyclist,
  dome,
  figure,
  massif,
  poplar,
  range,
  ripples,
  skyline,
  spruce,
  tower,
  twinkle,
  wood,
} from './cuts.js';
import { H, M, Press, W } from './press.js';
import { PERSONAL, STORIES } from './stories.js';
import { makeRng } from '../../core/random.js';

// The fronts of the postcards from Calgary. Each is a few strong shapes in a handful of inks, printed when somebody wants to see it:
//   picture('two-rivers', 900)  -> canvas, so many pixels wide
//   picture('bricks', 900, { name: 'Riley', year: 2027 })      two of them are made for one person (stories.js)
const { sin, cos, PI } = Math;
const L = M - 6,
  R = W - M + 6;

const PLACES = {
  // ---- the Bow from the left, the Elbow from the right, and what lies between them
  'two-rivers'(s) {
    const back = massif(
        [
          [10, 176, -90, 110],
          [120, 184, 20, 220],
          [318, 170, 210, 430],
          [505, 176, 400, 600],
          [610, 190, 540, 690],
          [800, 182, 700, 900],
        ],
        262,
        { seed: 'far' },
      ),
      alps = massif(
        [
          [60, 150, -60, 190],
          [872, 142, 760, 990],
          [240, 128, 110, 360],
          [756, 150, 660, 850],
          [420, 116, 300, 560],
          [530, 158, 450, 620],
          [150, 158, 60, 250],
          [340, 160, 260, 430],
        ],
        262,
        { seed: 'two-rivers' },
      ),
      town = [
        [L, 250],
        [180, 244],
        [450, 250],
        [700, 244],
        [R, 250],
        [R, 300],
        [780, 312],
        [670, 344],
        [570, 392],
        [500, 438],
        [456, 456],
        [416, 424],
        [344, 362],
        [236, 314],
        [110, 292],
        [L, 286],
      ],
      left = [
        [L, 340],
        [96, 346],
        [186, 380],
        [232, 434],
        [222, 500],
        [172, 560],
        [150, H + 20],
        [L, H + 20],
      ],
      right = [
        [R, 372],
        [800, 384],
        [718, 420],
        [672, 474],
        [676, 536],
        [716, 580],
        [734, H + 20],
        [R, H + 20],
      ];
    const lands = (p) => p.blob(town).box(L, 246, R, 34).blob(left).blob(right),
      D = [650, 326, 214],
      tents = (p, f) => [[62, 470, 62], [122, 446, 50], [106, 520, 72]].forEach((t) => f(p, ...t)); // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, 262);
      p.away(() => {
        p.rays(650, 196, 60, 800, 34, { share: 0.42 }).disc(650, 196, 45);
        back.all(p);
        alps.all(p);
      });
      lands(p);
      p.away(() => {
        dome(p, ...D, 'all');
        tents(p, tipi);
      });
    });
    s.print('ice', (p) => {
      back.shade(p, { line: 1.6 });
      p.away(() => alps.all(p));
      p.box(L, 270, R, H);
      p.away(() => {
        lands(p);
        ripples(p, [[60, 314, 40], [220, 346, 60], [330, 412, 110], [400, 482, 260], [430, 560, 420]], { rows: 6, w: 3 }); // prettier-ignore
        ripples(p, [[850, 338, 34], [720, 372, 50], [610, 424, 80], [530, 480, 200], [470, 560, 380]], { rows: 6, w: 3 }); // prettier-ignore
      });
    });
    s.print('denim', (p) => {
      alps.shade(p, { line: 2.4 });
      p.away(() => lands(p));
      for (const [x, y, k] of [[176, 78, 1], [204, 90, 0.9], [232, 104, 0.85], [150, 92, 0.9], [126, 107, 0.8]]) goose(p, x, y, 15 * k); // prettier-ignore
    });
    s.print(
      'pine',
      (p) => {
        lands(p);
        p.away(() => {
          p.chatter(L, 262, W, 40, { n: 60, long: [20, 70] });
          p.chatter(L, 400, 210, 180, { n: 54, long: [30, 90], tilt: 0.12 });
          p.chatter(690, 420, 210, 180, { n: 54, long: [30, 90], tilt: -0.12 });
          p.chatter(260, 306, 420, 100, { n: 46, long: [20, 80] });
          dome(p, ...D, 'all');
          tents(p, tipi);
        });
      },
      { thin: 0.2 },
    );
    s.print('sand', (p) => dome(p, ...D, 'wall'));
    s.print('ink', (p) => {
      skyline(p, 74, 302, 116, 'all');
      p.away(() => skyline(p, 74, 302, 116, 'windows', { lit: 0.85, w: 1.5, h: 2 }));
      p.away(() => dome(p, ...D, 'all'));
      dome(p, ...D, 'cables', { w: 1.5 });
      dome(p, ...D, 'joints', { w: 1.5 });
      dome(p, ...D, 'windows');
      dome(p, ...D, 'doors');
      tents(p, tipiLines);
      for (const [x, y, h] of [[806, 470, 96], [846, 486, 128], [772, 500, 84], [868, 540, 110], [38, 412, 66], [470, 318, 44], [492, 324, 56], [820, 322, 48], [842, 318, 60], [800, 320, 40]]) spruce(p, x, y, h); // prettier-ignore
    });
    s.print('red', (p) => dome(p, ...D, 'band', { high: 9 }));
    s.print('night', (p) => {
      p.type('BOW', 264, 374, 46, { turn: 0.64 });
      p.type('ELBOW', 676, 398, 44, { turn: -0.46 });
      p.type('&', 446, 548, 92);
    });
  },

  // ---- night, a tower, and the light on it
  'tower-light'(s) {
    const X = 650,
      Y = 580,
      T = 512,
      TOP = Y - T * 0.955,
      CITY = [38, 562, 226],
      words = (p) => p.type('CALGARY', 64, 190, 96, { align: 'left' }).type('BY NIGHT', 68, 262, 60, { align: 'left' }),
      light = (p, more) => p.rays(X, TOP, 70, 720, 44, { share: 0.27 + more, uneven: 0.32 }).disc(X, TOP, 62 + more * 40);
    s.print('gold', (p) => {
      light(p, 0.05);
      p.away(() => {
        words(p);
        p.box(L, 552, R, 60);
      });
      skyline(p, ...CITY, 'all');
      p.away(() => tower(p, X, Y, T, 'all'));
      tower(p, X, Y, T, 'panels');
    });
    s.print('night', (p) => {
      p.box(L, L, R, H);
      p.away(() => light(p, 0));
      skyline(p, ...CITY, 'all');
      p.box(L, 552, R, 60);
      p.away(() => {
        tower(p, X, Y, T, 'all');
        skyline(p, ...CITY, 'windows', { lit: 0.6 });
        const r = makeRng('stars');
        for (let i = 0; i < 60; i++) {
          const [x, y] = [r.range(L, R), r.range(L, 330)];
          if (Math.hypot(x - X, y - TOP) > 120 && !(x < 480 && y > 96 && y < 280)) twinkle(p, x, y, r.range(2.5, 7));
        }
        words(p);
      });
    });
    s.print('ink', (p) => {
      skyline(p, ...CITY, 'all');
      p.ground([
        [L, 552],
        [200, 556],
        [500, 550],
        [R, 556],
      ]);
      p.away(() => {
        skyline(p, ...CITY, 'windows', { lit: 0.6 });
        tower(p, X, Y, T, 'all');
      });
      tower(p, X, Y, T, 'shade');
      tower(p, X, Y, T, 'ribs');
      tower(p, X, Y, T, 'windows');
    });
    s.print('red', (p) => {
      tower(p, X, Y, T, 'panels');
      tower(p, X, Y, T, 'flame', { k: 1.1 });
      p.away(() => tower(p, X, Y, T, 'flame', { k: 0.6 }));
    });
  },

  // ---- a year that comes up behind the roof
  'winter-88'(s) {
    const D = [450, 436, 590],
      alps = massif([[70, 214, -70, 220], [250, 246, 130, 380], [834, 206, 700, 980], [676, 250, 560, 790]], 384, { seed: 'winter-88' }), // prettier-ignore
      year = (p) => p.type('1988', 450, 306, 300, { gap: 6 });
    s.print('gold', (p) => {
      p.box(L, L, R, 372);
      p.away(() => {
        p.rays(450, 330, 60, 700, 36, { share: 0.36 });
        year(p);
        alps.all(p);
        dome(p, ...D, 'all');
      });
    });
    s.print('ice', (p) => {
      alps.shade(p);
      p.away(() => dome(p, ...D, 'all'));
      dome(p, ...D, 'shade');
      p.ground([
        [L, 446],
        [240, 436],
        [450, 438],
        [660, 436],
        [R, 446],
      ]);
      p.away(() => {
        p.chatter(L, 456, W, 140, { n: 34, long: [60, 180], thick: [1.4, 3.2] });
        eights(p);
      });
    });
    s.print('sand', (p) => dome(p, ...D, 'wall'));
    s.print('denim', (p) => {
      year(p);
      p.away(() => {
        dome(p, ...D, 'all');
        alps.all(p);
      });
    });
    s.print('ink', (p) => {
      dome(p, ...D, 'cables', { n: 13, w: 1 });
      dome(p, ...D, 'joints', { w: 1 });
      dome(p, ...D, 'windows');
      dome(p, ...D, 'doors');
      // one of them flies past, the other one turns
      figure(p, 236, 570, 196, { head: [0.3, 0.86], chest: [0.2, 0.75], hip: [0.0, 0.56], hand: [0.62, 0.84], elbow: [0.4, 0.8], hand2: [-0.04, 0.98], elbow2: [0.06, 0.86], knee: [0.03, 0.28], foot: [-0.01, 0.03], knee2: [-0.3, 0.6], foot2: [-0.6, 0.7] }); // prettier-ignore
      skate(p, 236, 570, 196, [-0.01, 0], 0);
      skate(p, 236, 570, 196, [-0.63, 0.7], 1.25);
      figure(p, 660, 578, 204, { head: [-0.03, 0.9], chest: [0, 0.75], hip: [0.03, 0.5], hand: [0.08, 1.16], elbow: [0.13, 0.95], hand2: [-0.12, 1.14], elbow2: [-0.13, 0.94], knee: [0.03, 0.26], foot: [0.02, 0.03], knee2: [-0.17, 0.42], foot2: [0.02, 0.26] }, { wear: 'skirt' }); // prettier-ignore
      skate(p, 660, 578, 204, [0.02, 0], 0);
    });
    s.print('red', (p) => dome(p, ...D, 'band'));
  },

  // ---- a red braid over the river, and hello in the middle
  'red-bridge'(s) {
    const MID = 288,
      A = 92,
      PITCH = 300,
      DECK = MID + A * 0.62,
      strand = (phase, front) => {
        const out = [];
        for (let turn = -1; turn < 5; turn++) {
          const pts = range(19, (_, u) => {
            const a = (front ? 0 : PI) + u * PI; // the half that faces us, or the one behind
            return [L + ((a + phase) / (PI * 2) + turn) * PITCH, MID - A * cos(a)];
          });
          out.push(pts);
        }
        return out;
      },
      braid = (p, front, w) => {
        for (let i = 0; i < 3; i++) for (const pts of strand(((i + 0.35) * PI * 2) / 3, front)) p.line(pts, w, { round: false });
      },
      frame = (p) => p.box(L, DECK, W, 13).bar(L, MID - A, R, MID - A, 11);
    const tube = (p) => p.box(L, MID - A, W, A * 2);
    s.print('rose', (p) => {
      p.box(L, L, R, 360);
      p.away(() => {
        p.chatter(L, 40, W, 90, { n: 26, long: [90, 260], thick: [2, 5] });
        p.disc(724, 108, 40);
        tube(p);
      });
    });
    s.print('gold', (p) => {
      tube(p);
      p.away(() => p.chatter(L, MID - A + 10, W, A * 1.4, { n: 40, long: [60, 200], thick: [1.4, 3] }));
    });
    s.print('sky', (p) => {
      skyline(p, 90, 212, 158, 'all');
      p.away(() => {
        skyline(p, 90, 212, 158, 'windows', { lit: 0.9 });
        tube(p);
      });
    });
    s.print('denim', (p) => {
      p.ground([
        [L, 378],
        [220, 374],
        [450, 378],
        [700, 373],
        [R, 378],
      ]);
      p.away(() => ripples(p, [[450, 380, 1500], [450, 470, 1500], [450, 590, 1500]], { rows: 34, w: 3.4, share: 0.12 })); // prettier-ignore
      p.box(276, 400, 352, 92).box(200, 490, 500, 80);
      p.away(() => p.type('MEET ME', 450, 482, 88, { gap: 4 }).type('IN THE MIDDLE', 450, 562, 74, { gap: 3 }));
      for (const [x, y, h] of [[58, 200, 110], [108, 200, 84], [828, 200, 128], [780, 200, 90]]) poplar(p, x, y, h); // prettier-ignore
    });
    s.print('rust', (p) => braid(p, false, 7), { thin: 0.12 });
    s.print('ink', (p) => {
      const D = DECK + 2;
      figure(p, 404, D, 112, GREET, { wear: 'coat' });
      figure(p, 500, D, 116, GREET, { wear: 'hat', flip: true });
      coyote(p, 584, D, 66, { side: -1 });
      figure(p, 262, D, 106, WALK, { wear: 'toque' });
      figure(p, 208, D, 74, WALK, { wear: 'toque', stout: 1.2 });
      figure(p, 86, D, 110, STROLL, { wear: 'skirt' });
      cyclist(p, 704, D, 104, { flip: true, wear: 'toque' });
      figure(p, 832, D, 110, WALK, { wear: 'coat', flip: true });
      p.away(() => {
        braid(p, true, 18);
        frame(p);
      });
    });
    s.print('red', (p) => {
      braid(p, true, 14);
      frame(p);
      p.away(() => p.furrow(L, DECK + 6, 420, DECK + 7, 1.2).furrow(430, DECK + 6, R, DECK + 6, 1.2));
    });
  },

  // ---- an arch of cloud, a strip of clear sky, and somebody who does not care for it
  chinook(s) {
    const alps = massif(
        [[40, 292, -90, 180], [330, 262, 190, 480], [560, 286, 440, 690], [860, 270, 720, 1010], [180, 312, 60, 310], [450, 316, 350, 560], [700, 306, 590, 820]],
        424,
        { seed: 'chinook' },
      ), // prettier-ignore
      arch = range(25, (_, u) => [L + (R - L) * u, 772 - Math.sqrt(610 ** 2 - (L + (R - L) * u - 450) ** 2)]),
      cloud = (p) => p.ribbon([[L, 0], [R, 0]], arch.map(([x, y]) => [x, y])),
      snow = [[L, 432], [180, 420], [400, 430], [620, 418], [R, 432]]; // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, 120, R, 330);
      p.away(() => {
        cloud(p);
        alps.all(p);
        p.ground(snow);
        man(p, 'body');
        p.box(94, 392, 192, 128);
        p.chatter(L, 190, W, 130, { n: 30, long: [80, 260], thick: [1.6, 4] });
      });
    });
    s.print('rose', (p) => {
      p.ribbon(
        arch,
        arch.map(([x, y]) => [x, y + 40]),
      );
      p.away(() => {
        alps.all(p);
        p.chatter(L, 170, W, 160, { n: 20, long: [60, 200], thick: [1.6, 4] });
      });
    });
    s.print('ice', (p) => {
      p.ground(snow);
      p.away(() => {
        p.chatter(L, 432, W, 160, { n: 60, long: [50, 170], thick: [2, 6] });
        man(p, 'body');
        p.box(94, 392, 192, 128);
      });
      man(p, 'shade');
    });
    s.print('denim', (p) => {
      cloud(p);
      p.away(() => {
        for (let i = 0; i < 6; i++) {
          const k = 0.12 + i * 0.13;
          for (let j = 0; j < 7; j++) {
            const a = p.r.range(0, 19) | 0,
              n = p.r.range(3, 6) | 0,
              q = arch.slice(a, a + n).map(([x, y]) => [x, y * (1 - k * 0.9) - 2]);
            p.furrow(...q[0], ...q.at(-1), p.r.range(1.4, 3.4), -0.05 * n);
          }
        }
      });
      const lane = (r) => range(17, (_, u) => [450 + sin(-0.47 + 0.94 * u) * r, 772 - cos(-0.47 + 0.94 * u) * r]);
      p.ribbon(lane(724), lane(626));
      p.away(() => p.arch('CHINOOK', 450, 772, 634, 104, { gap: 12 }));
      alps.shade(p, { line: 2.2 });
      p.away(() => {
        p.ground(snow);
        man(p, 'body');
        p.box(94, 392, 192, 128);
      });
      puddle(p);
    });
    s.print('ink', (p) => {
      man(p, 'ink');
      // what the thermometer said this morning, and what it says now
      p.box(118, 510, 11, 64).box(251, 508, 11, 66);
      p.poly([[92, 390], [288, 388], [289, 520], [91, 522]]); // prettier-ignore
      p.away(() => p.poly([[99, 397], [281, 395], [282, 513], [98, 515]])); // prettier-ignore
      p.type('−17', 190, 447, 50, { gap: 2 });
    });
    s.print('red', (p) => {
      man(p, 'scarf');
      p.type('+13', 190, 503, 58, { gap: 2 });
      p.bar(128, 436, 254, 426, 6);
    });
    s.print('rust', (p) => man(p, 'nose'));
  },

  // ---- three sisters, and two who came to see them
  'look-west'(s) {
    const back = massif([[30, 250, -80, 150], [250, 236, 140, 380], [640, 230, 520, 780], [860, 238, 740, 980]], 420, { seed: 'west-far' }), // prettier-ignore
      alps = massif([[300, 142, 120, 460], [472, 178, 350, 610], [618, 214, 510, 740], [90, 226, -40, 220], [800, 214, 680, 940]], 420, { seed: 'west', light: 0.9 }), // prettier-ignore
      hills = [[L, 392], [140, 376], [330, 396], [520, 380], [720, 394], [R, 378]],
      near = [[L, 470], [190, 452], [420, 464], [640, 448], [R, 470]],
      top = range(13, (_, u) => [L + (R - L) * u, 516 - 54 * sin(PI * u)]); // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, 420);
      p.away(() => {
        back.all(p);
        alps.all(p);
        p.chatter(L, 40, W, 200, { n: 40, long: [120, 360], thick: [2, 6] });
        west(p);
      });
      p.ground(near);
    });
    s.print('rose', (p) => {
      p.box(L, 150, R, 200);
      back.all(p);
      alps.all(p);
      p.away(() => {
        p.chatter(L, 150, W, 60, { n: 26, long: [120, 360], thick: [3, 8] });
        west(p);
      });
    });
    s.print('sky', (p) => {
      back.shade(p, { line: 1.6 });
      p.away(() => alps.all(p));
      p.ground(hills);
      p.away(() => {
        p.ground(near);
        p.chatter(L, 400, W, 60, { n: 40, long: [40, 160], thick: [1.4, 3] });
      });
    });
    s.print('denim', (p) => {
      alps.shade(p, { line: 2.4 });
      p.away(() => p.ground(hills));
      west(p);
    });
    s.print('pine', (p) => {
      wood(p, [[L, 470], [190, 454], [318, 458]], 40, { seed: 'foothills' }); // prettier-ignore
      wood(p, [[600, 454], [700, 452], [R, 470]], 40, { seed: 'foothills, too' }); // prettier-ignore
      p.ground(near);
      p.away(() => p.chatter(L, 480, W, 70, { n: 50, long: [40, 150], thick: [1.6, 3.4], tilt: -0.03 }));
    });
    s.print('ink', (p) => {
      p.ground(top);
      // the bench, from behind
      p.at(0, -62, () => {
        p.box(326, 466, 254, 11).box(326, 484, 254, 9).box(322, 505, 262, 9);
        p.box(338, 462, 9, 78).box(559, 462, 9, 78);
        figure(p, 404, 584, 160, { ...SIT, knee: [0.03, 0.4], foot: [0.03, 0.2], knee2: [-0.03, 0.4], foot2: [-0.03, 0.2], hand: [0.12, 0.6], hand2: [-0.12, 0.6], head: [0, 0.94] }, { wear: 'hat', stout: 1.25 }); // prettier-ignore
        coyote(p, 510, 508, 116);
      });
      for (let i = 0; i < 110; i++) {
        const x = p.r.range(L, R),
          y = 512 - 54 * sin((PI * (x - L)) / (R - L)) + 4;
        if (x < 318 || x > 588) p.furrow(x, y + 6, x + p.r.range(-7, 9), y - p.r.range(9, 26), 2);
      }
    });
  },
};
const PICTURES = { ...PLACES, ...STORIES };
const west = (p) => p.type('LOOK WEST', 450, 124, 96, { gap: 8 });
/** A blade under a boot: at the joint, turned. */
const skate = (p, x, y, h, [a, b], turn) => p.at(x + a * h, y - b * h, () => p.poly([[-0.06, 0], [0.095, 0], [0.1, -0.012], [0.075, -0.014], [0.07, -0.03], [-0.03, -0.045], [-0.04, -0.014], [-0.06, -0.012]], 0), { k: h, turn }); // prettier-ignore
const puddle = (p) => p.blob([[470, 566], [530, 556], [560, 566], [620, 574], [690, 566], [740, 556], [764, 566], [690, 581], [560, 582]]); // prettier-ignore
/** The snowman, who has had better mornings. The wind comes from the left. */
function man(p, part) {
  const X = 610,
    Y = 562;
  p.at(
    X,
    Y,
    () => {
      if (part === 'body') {
        p.blob([
          [-84, 2],
          [-92, -44],
          [-60, -96],
          [0, -112],
          [62, -92],
          [90, -40],
          [80, 2],
          [0, 10],
        ]);
        p.blob([
          [-46, -92],
          [-56, -132],
          [-34, -170],
          [6, -182],
          [46, -164],
          [60, -126],
          [48, -88],
          [4, -80],
        ]);
        p.blob([[-26, -170], [-34, -204], [-12, -232], [20, -238], [50, -220], [56, -190], [38, -166], [6, -160]]); // prettier-ignore
      } else if (part === 'shade') {
        p.blob([
          [30, 4],
          [66, -30],
          [70, -76],
          [90, -40],
          [82, 2],
        ]);
        p.blob([
          [26, -88],
          [46, -112],
          [46, -156],
          [60, -126],
          [48, -88],
        ]);
        p.blob([
          [26, -164],
          [42, -186],
          [40, -224],
          [56, -190],
          [38, -166],
        ]);
      } else if (part === 'ink') {
        p.disc(-4, -208, 4.4, 5.4).disc(22, -210, 4.4, 5.4);
        for (const [x, y] of [[-14, -180], [-6, -186], [4, -188], [14, -187], [23, -183]]) p.disc(x, y, 2.7); // prettier-ignore
        p.disc(2, -146, 4.4).disc(4, -122, 4.4).disc(4, -66, 4.8);
        // arms of poplar twigs, one after the hat
        p.bar(48, -140, 126, -196, 7, 3.4).bar(104, -180, 138, -180, 3.4, 2).bar(108, -183, 118, -212, 3.4, 2);
        p.bar(-48, -136, -104, -104, 7, 3.4).bar(-86, -114, -112, -122, 3.4, 2).bar(-88, -113, -106, -88, 3.4, 2);
        // and the hat is off
        p.at(172, -258, () => {
          p.blob([[-52, 4], [-26, 8], [-22, -26], [-12, -42], [2, -36], [18, -44], [26, -26], [28, 6], [56, -2], [40, 18], [0, 22], [-38, 18]]); // prettier-ignore
        }, { turn: 0.5 }); // prettier-ignore
        for (const [x, y, l] of [[70, -254, 48], [84, -272, 36], [80, -236, 40]]) p.furrow(x, y, x + l, y - 6, 3); // prettier-ignore
      } else if (part === 'scarf') {
        p.blob([[-44, -170], [-30, -182], [10, -172], [50, -182], [58, -168], [30, -156], [0, -152], [-36, -158]]); // prettier-ignore
        p.ribbon([[44, -176], [84, -196], [116, -176], [150, -196], [186, -186]], [[44, -154], [84, -172], [118, -152], [152, -172], [184, -162]]); // prettier-ignore
        p.away(() => {
          for (const x of [70, 96, 124, 152]) p.bar(x, -206, x + 4, -146, 4);
        });
      } else if (part === 'nose')
        p.poly(
          [
            [8, -202],
            [60, -190],
            [8, -192],
          ],
          0,
        );
    },
    { k: 1 },
  );
}
const tipi = (p, x, y, h) => p.poly([[x - h * 0.42, y], [x - h * 0.04, y - h * 0.9], [x + h * 0.04, y - h * 0.9], [x + h * 0.42, y], [x, y + h * 0.06]], 0); // prettier-ignore
/** Canvas and poles, and nothing painted on it: real designs belong to families. */
const tipiLines = (p, x, y, h) => {
  p.line([[x - h * 0.42, y], [x - h * 0.04, y - h * 0.9]], 2, { smooth: false }).line([[x + h * 0.42, y], [x + h * 0.04, y - h * 0.9]], 2, { smooth: false }); // prettier-ignore
  for (const a of [-0.2, -0.09, 0.05, 0.17]) p.bar(x - a * h * 0.18, y - h * 0.86, x + a * h, y - h * 1.12, 1.6, 1);
  p.poly([[x - h * 0.08, y + h * 0.05], [x, y - h * 0.3], [x + h * 0.09, y + h * 0.045]], 0); // prettier-ignore
  p.furrow(x, y - h * 0.32, x + h * 0.01, y - h * 0.84, 1.1);
};
const goose = (p, x, y, w) => p.furrow(x - w, y - w * 0.2, x, y, 2.6, 0.8).furrow(x, y, x + w, y - w * 0.28, 2.6, 0.8).disc(x + w * 0.1, y + 0.8, w * 0.2, 1.8); // prettier-ignore
const eights = (p) => {
  const loop = (x, y, r) => range(40, (i) => { const a = (i / 40) * PI * 2; return [x + sin(a) * r, y + sin(a) * cos(a) * r * 0.34]; }); // prettier-ignore
  for (const [x, y, r] of [[400, 520, 62], [520, 562, 84]]) p.line(loop(x, y, r), 3, { closed: true }); // prettier-ignore
};

const made = new Map(),
  KEEP = 4; // so many large ones lie there already printed
const lay = (key, it) => {
  if (made.size >= KEEP) made.delete(made.keys().next().value);
  made.set(key, it);
  return it;
};
/** Prints a front at once, or finds it among those that lie there already. who: { name, year }, for the cards that are made for one person. */
export function picture(id, width = 900, who = {}) {
  const s = new Press(width, id);
  PICTURES[id]?.(s, who);
  return s.el;
}
const pause = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 90 }) : setTimeout(r, 24)));
/** The same, one ink at a time, while the globe goes on moving. Resolves with a canvas that belongs to everybody: draw it, do not put it anywhere. */
export function printed(id, width = 1200, who = {}) {
  const key = [id, width, ...(PERSONAL.has(id) ? [who.name, who.year] : [])].join(' ');
  if (made.has(key)) return made.get(key);
  const s = new Press(width, id);
  s.jobs = [];
  PICTURES[id]?.(s, who);
  const it = s.proof(pause);
  return width < 600 ? it : lay(key, it); // a small one is drawn once and stays where it is
}
export const FRONTS = Object.keys(PICTURES);
