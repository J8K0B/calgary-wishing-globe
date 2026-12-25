import { GREET, STROLL, figure, hat, hatShade, massif, range, skyline, spruce, twinkle } from '../postcard/cuts.js';
import { Press } from '../postcard/press.js';

// The cards of the old announcer, one picture for each of his eight ranks, off the same press as the postcards.
//   picture(rank, width)  -> promise of a canvas         faces(rank)  -> { front, back, ratio } for the card on its way out of the gopher
const { sin, PI } = Math;
const W = 900,
  H = 450,
  M = 24,
  L = M - 6,
  R = W - M + 6;
const GO = '#3f8f58'; // the only green anybody on Macleod wants to see

const PICTURES = {
  yahoo(s) {
    const hats = [[176, 122, 150, -0.42], [448, 112, 134, 0.12], [716, 126, 156, 0.46]], // prettier-ignore
      word = (p) => p.type('YAHOO!', 450, 344, 212, { gap: 6, wide: 780 });
    s.print('gold', (p) => {
      p.box(L, L, R, H);
      p.away(() => {
        p.rays(450, 470, 40, 900, 40, { share: 0.44 });
        for (const [x, y, w, turn] of hats) hat(p, x, y, w, { turn });
      });
    });
    s.print('red', (p) => {
      word(p);
      p.away(() => crowd(p));
      for (const [x, y, w, turn] of hats) hatShade(p, x, y, w, { turn, band: true });
    });
    s.print('ink', (p) => {
      crowd(p);
      for (const [x, y, w, turn] of hats) hatShade(p, x, y, w, { turn });
    });
  },

  powder(s) {
    const slope = [[L, 214], [150, 238], [340, 214], [560, 156], [740, 110], [R, 92]], // prettier-ignore
      far = massif([[120, 104, 10, 250], [300, 76, 190, 420], [480, 112, 400, 570], [610, 70, 520, 730]], 260, { seed: 'powder' }), // prettier-ignore
      sun = [772, 78, 30];
    s.print('gold', (p) => {
      p.rays(sun[0], sun[1], sun[2] + 12, 120, 18, { share: 0.4, uneven: 0.3 }).disc(...sun);
      p.away(() => p.ground(slope));
    });
    s.print('denim', (p) => {
      p.box(L, L, R, 260);
      p.away(() => {
        p.ground(slope);
        far.all(p);
        p.rays(sun[0], sun[1], sun[2] + 10, 124, 18, { share: 0.44, uneven: 0.3 }).disc(sun[0], sun[1], sun[2] + 2);
      });
      far.shade(p);
      p.away(() => p.ground(slope));
      p.type('FRESH POWDER', 450, 388, 104, { gap: 5, wide: 780 });
    });
    s.print('ice', (p) => {
      // drifts, and one line that a hare has drawn
      p.ribbon([[L, 262], [230, 270], [420, 244], [600, 206], [R, 176]], [[L, 284], [230, 284], [440, 262], [640, 236], [R, 224]]); // prettier-ignore
      p.furrow(420, 296, 800, 262, 7, -8).furrow(90, 306, 330, 312, 5, 4);
      for (let i = 0; i < 9; i++) {
        const u = i / 8,
          x = 250 + u * 290,
          y = 252 - u * 44 - 10 * sin(u * 6);
        for (const [a, b] of [[0, 0], [9, 2], [16, -5], [19, 4]]) p.disc(x + a, y + b, 2.6, 1.8); // prettier-ignore
      }
    });
    s.print('pine', (p) => {
      for (const [x, y, h] of [[66, 300, 150], [130, 286, 104], [28, 292, 96], [838, 196, 128], [790, 178, 78], [872, 188, 96]]) spruce(p, x, y, h); // prettier-ignore
      p.away(() => {
        // each of them carries its share
        for (const [x, y, h] of [[66, 300, 150], [130, 286, 104], [838, 196, 128]]) for (let i = 1; i < 6; i++) p.furrow(x - h * 0.05 * i, y - h * (0.96 - i * 0.15), x + h * 0.012 * i, y - h * (0.985 - i * 0.15), 4.4, -2); // prettier-ignore
      });
    });
  },

  macleod(s) {
    const V = [450, 214],
      lamps = [[1, 84, [0.15, 0.5]], [0.56, 140, [0.25, 0.7]], [0.26, 178, [0.7]]], // prettier-ignore
      post = (p, k, y, side) => p.at(V[0] + side * 372 * k, y, () => p.poly([[-7, -10], [7, -10], [8, 400], [-8, 400]], 0).poly([[-6, -4], [-side * 0, -4], [-side * 330, -14], [-side * 330, -24], [6, -16]], 0), { k }); // prettier-ignore
    const box = (p, x, y, k, part) =>
      p.at(
        x,
        y,
        () => {
          if (part === 'box')
            p.poly([[-25, -62], [25, -62], [25, 62], [-25, 62]], 0); // prettier-ignore
          else if (part === 'dark') p.disc(0, -39, 15).disc(0, 0, 15);
          else p.disc(0, 39, part === 'glow' ? 23 : 17);
        },
        { k },
      );
    const all = (p, part) => lamps.forEach(([k, y, hung]) => [-1, 1].forEach((side) => hung.forEach((u) => box(p, V[0] + side * (372 - 330 * u) * k, y + 34 * k, k * 0.92, part)))); // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, L, R, 236);
      p.away(() => {
        p.chatter(L, 36, W, 150, { n: 30, long: [90, 300], thick: [2, 5] });
        all(p, 'glow');
      });
    });
    s.print('rose', (p) => {
      p.box(L, 150, R, 90);
      p.away(() => all(p, 'glow'));
    });
    s.print('sky', (p) => {
      skyline(p, 296, 216, 92, 'all');
      p.away(() => skyline(p, 296, 216, 92, 'windows', { lit: 0.8 }));
      p.box(L, 212, R, 18);
      p.away(() => all(p, 'glow'));
    });
    s.print(GO, (p) => all(p, 'lamp'));
    s.print('ink', (p) => {
      p.box(L, 228, R, H);
      p.away(() => {
        for (const [y, h, w] of [[236, 6, 3], [252, 12, 5], [278, 20, 9]]) p.box(V[0] - w / 2, y, w, h); // prettier-ignore
        p.poly([[415, 230], [418, 230], [L - 60, 420], [L - 74, 420]], 0).poly([[485, 230], [482, 230], [R + 60, 420], [R + 74, 420]], 0); // prettier-ignore
        p.type('GREEN LIGHTS', 450, 368, 76, { gap: 4 }).type('ON MACLEOD', 450, 416, 42, { gap: 5 });
      });
      for (const [k, y] of [...lamps].reverse()) for (const side of [-1, 1]) post(p, k, y, side);
      all(p, 'box');
      p.away(() => {
        all(p, 'dark');
        all(p, 'glow');
      });
    });
  },

  chinook(s) {
    const mid = [450, 640],
      arch = (r) => range(25, (_, u) => [L + (R - L) * u, mid[1] - Math.sqrt(r * r - (L + (R - L) * u - 450) ** 2)]), // prettier-ignore
      alps = massif([[70, 232, -40, 200], [230, 206, 120, 350], [400, 226, 300, 510], [560, 204, 440, 680], [720, 222, 620, 830], [850, 206, 750, 980]], 312, { seed: 'noon' }), // prettier-ignore
      snow = [[L, 318], [240, 308], [520, 316], [R, 306]]; // prettier-ignore
    s.print('gold', (p) => {
      p.box(L, 130, R, 200);
      p.away(() => {
        p.ribbon([[L, 0], [R, 0]], arch(478)); // prettier-ignore
        alps.all(p);
        p.ground(snow);
        p.disc(450, 214, 0.1);
      });
    });
    s.print('rose', (p) => {
      p.ribbon(arch(478), arch(452));
      p.away(() => {
        alps.all(p);
        p.ground(snow);
      });
    });
    s.print('ice', (p) => {
      p.ground(snow);
      p.away(() => p.chatter(L, 320, W, 110, { n: 40, long: [60, 200], thick: [2, 6] }));
    });
    s.print('denim', (p) => {
      p.ribbon([[L, 0], [R, 0]], arch(478)); // prettier-ignore
      p.away(() => p.arch('CHINOOK', 450, 640, 492, 92, { gap: 9 }));
      alps.shade(p);
      p.away(() => p.ground(snow));
      p.blob([[250, 398], [330, 386], [470, 388], [560, 396], [540, 410], [400, 416], [280, 410]]); // prettier-ignore
      p.blob([[620, 352], [690, 346], [742, 352], [700, 360]]); // prettier-ignore
    });
    s.print('ink', (p) => {
      // January, and somebody has lit the barbecue
      figure(p, 330, 398, 168, { ...STROLL, hand: [0.27, 0.62], elbow: [0.16, 0.56], hand2: [-0.09, 0.56], elbow2: [-0.17, 0.6] }, { wear: 'toque', stout: 1.12 }); // prettier-ignore
      p.bar(374, 294, 414, 300, 4, 3).box(410, 296, 15, 8);
      p.poly([[404, 324], [520, 324], [500, 358], [424, 358]], 0).bar(434, 356, 424, 402, 6, 5).bar(490, 356, 500, 402, 6, 5).bar(400, 322, 524, 322, 6); // prettier-ignore
      for (const [x, k] of [[440, 1], [462, -1], [486, 1]]) p.furrow(x, 306, x + 8 * k, 262, 3, 6 * k).furrow(x + 8 * k, 262, x - 2 * k, 226, 2.4, -6 * k); // prettier-ignore
      // the shovel has the day off
      p.bar(160, 372, 146, 262, 5, 5).bar(132, 264, 158, 262, 6).poly([[136, 350], [180, 344], [184, 392], [144, 398]], 0); // prettier-ignore
      p.type('BY NOON', 716, 410, 62, { gap: 3 });
    });
    s.print('red', (p) => {
      p.blob([[432, 318], [440, 302], [450, 314], [462, 296], [472, 314], [484, 302], [494, 318], [462, 324]]); // prettier-ignore
      p.limb(330, 398 - 168 * 0.96, 330, 398 - 168 * 0.985, 10, 8);
    });
  },

  cloudy(s) {
    const cloud = [[150, 248], [104, 224], [112, 176], [166, 158], [200, 108], [282, 84], [352, 104], [410, 66], [502, 58], [578, 98], [650, 98], [710, 140], [764, 152], [800, 196], [772, 240], [700, 252], [450, 256]]; // prettier-ignore
    s.print('gold', (p) => {
      p.rays(706, 122, 74, 250, 26, { share: 0.42, uneven: 0.3 }).disc(706, 122, 62);
      p.away(() => p.blob(cloud));
    });
    s.print('sky', (p) => {
      p.box(L, L, R, H);
      p.away(() => {
        p.blob(cloud);
        mitten(p, 332, 332, 0.86);
        p.rays(706, 122, 72, 254, 26, { share: 0.46, uneven: 0.3 }).disc(706, 122, 64);
        for (const [x, y] of [[70, 70], [120, 104], [62, 150], [96, 268], [158, 284], [232, 272], [62, 312]]) p.furrow(x, y, x - 8, y + 24, 3); // prettier-ignore
      });
    });
    s.print('ice', (p) => {
      p.blob([[150, 236], [300, 232], [450, 238], [620, 230], [776, 204], [770, 238], [700, 250], [450, 256], [190, 250]]); // prettier-ignore
      p.furrow(206, 122, 280, 96, 6, -6).furrow(420, 82, 500, 70, 6, -5).furrow(588, 112, 648, 110, 5, -5);
    });
    s.print('denim', (p) => p.type('PARTLY CLOUDY', 454, 206, 86, { gap: 3, wide: 580 }));
    s.print('ink', (p) => {
      p.ground([[L, 404], [260, 398], [540, 404], [R, 396]]); // prettier-ignore
      for (const y of [350, 376]) p.line([[L, y], [180, y - 3], [330, y + 4], [520, y], [700, y - 4], [R, y + 2]], 5, { smooth: false }); // prettier-ignore
      for (const x of [70, 200, 330, 520, 700, 838]) p.bar(x, 410, x + 2, x === 330 ? 326 : 336, 11, 10);
    });
    s.print('red', (p) => mitten(p, 332, 332, 0.86));
  },

  roadwork(s) {
    const cone = (p, x, y, k, part) =>
      p.at(
        x,
        y,
        () => {
          p.poly([[-10, -100], [10, -100], [34, -8], [-34, -8]], 0).poly([[-46, -10], [46, -10], [50, 2], [-50, 2]], 0); // prettier-ignore
          if (part === 'cone') {
            p.away(() => p.poly([[-16.5, -78], [16.5, -78], [22, -56], [-22, -56]], 0).poly([[-26, -40], [26, -40], [30.5, -22], [-30.5, -22]], 0)); // prettier-ignore
          }
        },
        { k },
      );
    const cones = (p, part) => {
      for (const [x, y, k] of [[78, 414, 0.92], [396, 412, 0.86], [518, 416, 0.98], [650, 412, 0.88], [784, 416, 1]]) cone(p, x, y, k, part); // prettier-ignore
    };
    const sign = (p, r) => p.poly([[232, 190 - r], [232 + r, 190], [232, 190 + r], [232 - r, 190]], 0); // prettier-ignore
    s.print('sky', (p) => {
      p.box(L, L, R, 404);
      p.away(() => {
        cones(p);
        p.chatter(L, 40, W, 230, { n: 40, long: [80, 260], thick: [2, 5] });
        sign(p, 166);
        p.type('ROAD', 622, 168, 150, { gap: 6 }).type('WORK', 622, 296, 150, { gap: 6 });
      });
    });
    s.print('gold', (p) => {
      sign(p, 160);
    });
    s.print('ink', (p) => {
      p.type('ROAD', 622, 168, 150, { gap: 6 }).type('WORK', 622, 296, 150, { gap: 6 });
      sign(p, 150);
      p.away(() => sign(p, 139));
      // everybody knows this sign. Around here it looks like this
      dig(p, 226, 232);
      p.bar(232, 350, 232, 440, 14);
      p.ground([[L, 404], [300, 398], [600, 404], [R, 398]]); // prettier-ignore
      p.away(() => cones(p));
    });
    s.print('rust', (p) => cones(p, 'cone'));
  },

  heater(s) {
    const snow = [[150, 214], [172, 146], [256, 98], [370, 84], [470, 90], [552, 122], [598, 180], [612, 220], [560, 212], [470, 206], [376, 204], [270, 208], [196, 218]]; // prettier-ignore
    const body = (p) => p.blob([[150, 326], [142, 262], [170, 214], [260, 196], [380, 190], [500, 196], [590, 214], [622, 262], [612, 326], [500, 340], [260, 340]]); // prettier-ignore
    s.print('night', (p) => {
      p.box(L, L, R, H);
      p.away(() => {
        p.blob(snow);
        body(p);
        p.ground([[L, 350], [220, 344], [480, 352], [R, 340]]); // prettier-ignore
        for (let i = 0; i < 70; i++) p.disc(p.r.range(L, R), p.r.range(L, 330), p.r.range(1.6, 4.4));
      });
      p.type('FROZEN', 754, 150, 74, { gap: 3, wide: 214 });
      p.away(() => p.type('FROZEN', 754, 146, 80, { gap: 2, wide: 216 }).type('BLOCK', 754, 222, 80, { gap: 2, wide: 216 }).type('HEATER', 754, 298, 80, { gap: 2, wide: 216 })); // prettier-ignore
    });
    s.print('red', (p) => {
      body(p);
      p.away(() => {
        for (const x of [222, 540]) p.disc(x, 262, 36);
        p.blob([[296, 246], [466, 246], [474, 300], [288, 300]]); // prettier-ignore
        p.blob(snow);
      });
    });
    s.print('ice', (p) => {
      p.blob([[172, 206], [240, 180], [380, 172], [520, 180], [600, 206], [606, 220], [470, 206], [270, 208], [180, 218]]); // prettier-ignore
      for (let i = 0; i < 17; i++) {
        const x = 186 + i * 24.6,
          l = 18 + 30 * Math.abs(sin(i * 2.4));
        p.poly([[x - 6, 208], [x + 6, 208], [x + 1, 208 + l]], 0); // prettier-ignore
      }
      p.ground([[L, 392], [300, 384], [620, 394], [R, 382]]); // prettier-ignore
      p.blob([[270, 372], [420, 366], [560, 374], [600, 384], [420, 390], [260, 386]]); // prettier-ignore
    });
    s.print('ink', (p) => {
      // two eyes that would rather not
      for (const x of [222, 540]) {
        p.disc(x, 262, 37);
        p.away(() => p.disc(x, 262, 30));
        p.poly([[x - 34, 262], [x - 30, 240], [x, 226], [x + 30, 240], [x + 34, 262]], 0); // prettier-ignore
        p.away(() => p.furrow(x - 28, 258, x + 28, 258, 1.6));
        p.disc(x + 4, 272, 8);
      }
      p.blob([[296, 246], [466, 246], [474, 300], [288, 300]]); // prettier-ignore
      p.away(() => range(9, (i) => p.bar(310 + i * 18, 252, 309 + i * 18.4, 294, 5)));
      p.box(150, 318, 470, 14).box(176, 330, 60, 40).box(530, 330, 60, 40);
      // the cord hangs out like a tongue, and does nothing
      p.line([[380, 300], [384, 332], [404, 366], [446, 380], [494, 372], [530, 384]], 8); // prettier-ignore
      p.poly([[526, 374], [560, 380], [560, 398], [526, 394]], 0).bar(560, 383, 580, 386, 4).bar(560, 393, 578, 396, 4); // prettier-ignore
    });
  },

  deerfoot(s) {
    const V = [566, 176],
      rows = [[1, 392], [0.66, 306], [0.45, 256], [0.31, 226], [0.21, 206], [0.14, 192]]; // prettier-ignore
    const car = (p, x, y, k, part, kind) =>
      p.at(
        x,
        y,
        () => {
          const tall = kind === 1;
          if (part === 'body') {
            p.blob([[-74, 0], [-78, -44], [-62, -58], [-46, tall ? -112 : -96], [0, tall ? -116 : -102], [46, tall ? -112 : -96], [62, -58], [78, -44], [74, 0], [0, 4]]); // prettier-ignore
            p.box(-62, -4, 26, 16).box(36, -4, 26, 16);
          } else if (part === 'cut') {
            p.poly([[-46, -60], [-36, tall ? -100 : -86], [36, tall ? -100 : -86], [46, -60]], 0); // prettier-ignore
            p.box(-18, -26, 36, 13);
            for (const a of [-60, 60]) p.disc(a, -36, 16, 11);
          } else for (const a of [-60, 60]) p.disc(a, -36, 13, 9);
        },
        { k },
      );
    const all = (p, part, only) =>
      rows.forEach(([k, y], j) => {
        if (only != null && only !== j) return;
        [-1.5, -0.5, 0.5, 1.5].forEach((lane, i) => car(p, V[0] + lane * 178 * k + (j ? 0 : 6), y, k, part, (i + j * 2) % 3));
      });
    s.print('gold', (p) => {
      p.box(L, L, R, 160);
      p.away(() => p.rays(V[0], 176, 60, 700, 40, { share: 0.36, from: PI, to: 2 * PI }));
    });
    s.print('rose', (p) => p.box(L, 128, R, 60));
    s.print('sand', (p) => {
      p.box(L, 190, R, H);
      p.away(() => {
        p.poly([[V[0] - 34, 180], [V[0] + 34, 180], [R + 90, H], [200, H]], 0); // prettier-ignore
        all(p, 'lamps');
      });
    });
    s.print('sky', (p) => {
      p.poly([[V[0] - 34, 180], [V[0] + 34, 180], [R + 90, H], [200, H]], 0); // prettier-ignore
      p.away(() => all(p, 'lamps'));
    });
    s.print('red', (p) => all(p, 'lamps'), { thin: 0 });
    s.print('ink', (p) => {
      p.ground([[L, 178], [300, 172], [V[0] - 30, 180], [V[0] - 60, 196]], { foot: 196, smooth: false }).poly([[V[0] + 30, 180], [R, 172], [R, 196], [V[0] + 50, 196]], 0); // prettier-ignore
      for (let j = rows.length - 1; j >= 0; j--) {
        p.away(() => all(p, 'body', j));
        all(p, 'body', j);
        p.away(() => all(p, 'cut', j));
      }
      p.type('DEERFOOT AT FIVE', 450, 104, 84, { gap: 3, wide: 800 });
      goose(p, 82, 412, 122);
      goose(p, 186, 392, 98);
      goose(p, 60, 296, 66);
    });
  },
};

/** Hands and hats of a whole stand. */
function crowd(p) {
  const r = [0.1, 0.6, 0.35, 0.9, 0.2, 0.75, 0.5, 0.05, 0.85, 0.4, 0.65, 0.25, 0.95];
  range(13, (i) => {
    const x = 60 + i * 65,
      up = r[i] > 0.45;
    figure(p, x, 520 + r[(i * 5) % 13] * 26, 176, up ? { ...GREET, hand2: [-0.21, 1.04], elbow2: [-0.2, 0.82] } : { ...GREET, hand2: [-0.1, 0.55] }, { wear: i % 3 ? '' : 'hat', flip: i % 2 === 1 }); // prettier-ignore
  });
}
/** A mitten that has lost its owner, on top of a post. */
function mitten(p, x, y, k) {
  p.at(
    x,
    y,
    () => {
      p.blob([[-20, 12], [-24, -22], [-20, -58], [0, -72], [20, -58], [24, -28], [20, 12], [0, 15]]); // prettier-ignore
      p.blob([[16, -10], [34, -30], [46, -44], [38, -54], [24, -44], [14, -34]]); // prettier-ignore
      p.away(() => p.box(-21, -4, 42, 4).furrow(-10, -26, 10, -26, 2).furrow(-10, -40, 10, -40, 2).furrow(-10, -52, 8, -52, 2)); // prettier-ignore
    },
    { k, turn: 0.1 },
  );
}
/** The sign: somebody digs, with their nose down and their tail up. */
function dig(p, x, y) {
  p.at(x, y, () => {
    p.blob([[46, -58], [22, -68], [-10, -54], [-34, -30], [-40, -10], [-26, -6], [-6, -18], [18, -26], [44, -30], [56, -42]]); // prettier-ignore
    p.poly([[-26, -34], [-44, -26], [-62, -4], [-70, 12], [-62, 15], [-46, 2], [-28, -8]], 0); // prettier-ignore
    p.poly([[-36, -30], [-30, -56], [-20, -36]], 0).poly([[-46, -22], [-46, -48], [-34, -30]], 0); // prettier-ignore
    p.limb(-14, -24, -30, 8, 8, 5).limb(-30, 8, -46, 16, 5, 4).limb(-4, -24, -14, 10, 8, 5).limb(-14, 10, -28, 20, 5, 4); // prettier-ignore
    p.limb(40, -40, 48, -10, 11, 6).limb(48, -10, 42, 18, 6, 4.5).limb(28, -36, 30, -8, 11, 6).limb(30, -8, 22, 18, 6, 4.5); // prettier-ignore
    p.blob([[46, -58], [62, -78], [66, -104], [76, -106], [80, -84], [70, -60], [54, -46]]); // prettier-ignore
    // and what comes out of the hole
    for (const [a, b, q] of [[70, -20, 5], [84, -34, 4], [92, -14, 6], [80, 2, 4], [100, -30, 3]]) p.disc(a, b, q); // prettier-ignore
    p.blob([[-92, 24], [-70, 20], [-40, 24], [40, 22], [70, 12], [92, 22], [84, 27], [-90, 28]]); // prettier-ignore
  });
}
/** A goose who walks, and gets there first. */
function goose(p, x, y, h) {
  p.at(
    x,
    y,
    () => {
      p.blob([[-0.42, -0.4], [-0.2, -0.54], [0.08, -0.5], [0.24, -0.36], [0.12, -0.2], [-0.16, -0.18], [-0.36, -0.28]]); // prettier-ignore
      p.line([[0.14, -0.4], [0.25, -0.56], [0.2, -0.74], [0.26, -0.9]], 0.09); // prettier-ignore
      p.disc(0.27, -0.92, 0.085, 0.07).poly([[0.33, -0.95], [0.48, -0.9], [0.33, -0.87]], 0); // prettier-ignore
      p.limb(-0.02, -0.22, 0.1, -0.02, 0.03, 0.02).limb(-0.1, -0.22, -0.2, -0.02, 0.03, 0.02).bar(0.08, -0.01, 0.22, 0, 0.035).bar(-0.22, -0.01, -0.08, 0, 0.035); // prettier-ignore
      p.away(() => p.bar(0.24, -0.84, 0.3, -0.92, 0.05).furrow(-0.3, -0.38, 0.06, -0.34, 0.02, 0.02));
    },
    { k: h },
  );
}

const pause = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 90 }) : setTimeout(r, 24)));
let last = { key: '', it: null };
const press = (rank, width) => new Press(width, `card ${rank}`, { w: W, h: H, margin: M });
/** At once, for whoever cannot wait. */
export function proof(rank, width = 900) {
  const s = press(rank, width);
  PICTURES[rank]?.(s);
  return s.el;
}
/** One ink at a time. The canvas of today's card is kept, and everybody gets a copy. */
export async function picture(rank, width = 1100) {
  const key = `${rank} ${width}`;
  if (last.key !== key) {
    const s = press(rank, width);
    s.jobs = [];
    PICTURES[rank]?.(s);
    last = { key, it: s.proof(pause) };
  }
  const from = await last.it,
    c = Object.assign(document.createElement('canvas'), { width: from.width, height: from.height });
  c.getContext('2d').drawImage(from, 0, 0);
  return c;
}
/** All his cards look the same from behind. */
export function back(width = 800) {
  const s = new Press(width, 'back of a card', { w: W, h: H, margin: 30 });
  s.print('red', (p) => {
    p.box(0, 0, W, H);
    p.away(() => {
      for (let y = 0; y < 9; y++) for (let x = 0; x < 17; x++) if (Math.hypot((x + (y % 2) * 0.5) * 54 - 450, y * 52 - 214) > 176) p.star((x + (y % 2) * 0.5) * 54 + 6, y * 52 + 12, 4, 11, 4, y % 2 ? -90 : -45); // prettier-ignore
      p.disc(450, 225, 150);
    });
    p.disc(450, 225, 138);
    p.away(() => {
      p.disc(450, 225, 129);
    });
  });
  s.print('ink', (p) => {
    hat(p, 450, 208, 178);
    p.arch('THE OLD ANNOUNCER', 450, 225, 103, 26, { gap: 3 });
    p.type('ONE CARD A DAY', 450, 292, 25, { gap: 2 });
    for (const x of [404, 450, 496]) twinkle(p, x, 320, 7);
  });
  return s.el;
}
export async function faces(rank) {
  const front = await picture(rank);
  await pause();
  return { front, back: back(), ratio: W / H };
}
export const FRONTS = Object.keys(PICTURES);
