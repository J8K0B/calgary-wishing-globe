// The sign on the plaza: a box of light on a trailer, with letters that somebody puts up by hand, and an arrow full of bulbs that points at the hat. By itself it
// counts the days to New Year in Calgary; on other days it says what is on.
//
//   ctx.marquee.say(['THANK YOU', 'RILEY'], 24)     one to three lines for so many seconds; say(null) gives it back at once
import { Matrix4 } from 'three';
import { compose } from '../../core/kit.js';
import { ANCHORS } from '../../core/layout.js';
import { css } from '../../core/palette.js';
import { READ } from '../../core/ink.js';
import { extend } from '../../core/services.js';
import { hashString, makeRng } from '../../core/random.js';
import { buildStage } from './hat-shape.js';

const { sin, cos, PI, max, min } = Math;
const BOX = { w: 1.3, h: 0.53, d: 0.105, y: 0.635 }, // the middle of the box
  FACE = { w: 1.2, h: 0.43 };

/** What is on, when there is nothing to count. */
const DAILY = [
  ['OPEN SKATE', '7 PM'],
  ['HOT CHOCOLATE', 'AT THE DOORS'],
  ['COME ON IN', 'IT IS WARM'],
  ['CHINOOK DUE', 'HANG ON TO', 'YOUR HAT'],
  ['GO FLAMES GO'],
  ['TOQUES', 'ENCOURAGED'],
  ['MIND THE', 'JACKRABBITS'],
  ['SKATES', 'SHARPENED', 'WHILE YOU WAIT'],
  ['PANCAKES', 'TILL NOON'],
  ['TWO STEP', 'TONIGHT'],
  ['SLEDS PARK', 'FREE'],
  ['PEROGIES', 'ARE READY'],
];
/** What it says to somebody who taps it. */
const ASIDES = [
  ['HOWDY', 'NEIGHBOUR'],
  ['LOOKING GOOD', 'TODAY'],
  ['PUT IT IN', 'THE HAT'],
  ['WAVE BACK'],
  ['STILL SNOWING', 'IN HERE'],
  ['NICE BOOTS'],
];

/** The sign by itself. */
export function count(clock) {
  const ms = clock.msToChangeover(),
    { month, day } = clock.monthDay();
  if (clock.turned) {
    if (month === 1 && day < 15) return ['HAPPY', 'NEW YEAR'];
  } else if (ms <= 3.6e6) {
    const s = Math.ceil(ms / 1000);
    return s >= 60 ? [`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, 'TO NEW YEAR'] : [String(s)];
  } else if (ms <= 864e5) {
    const n = Math.max(1, Math.round(ms / 3.6e6)); // the ticket in the corner says it to the minute, and the two should agree
    return [n === 1 ? '1 HOUR' : `${n} HOURS`, 'TO NEW YEAR'];
  } else if (ms <= 32 * 864e5) return [`${Math.ceil(ms / 864e5)} DAYS`, 'TO NEW YEAR'];
  const r = clock.daily('marquee');
  return DAILY[Math.floor(r() * DAILY.length)];
}

/** Letters on clear tiles in three rails, none of them quite straight. */
function paint(c, { w, h }, lines) {
  const n = lines.length,
    row = h / n;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  lines.forEach((raw, i) => {
    const s = String(raw).toUpperCase(),
      chars = [...s],
      size = min(row * (n === 1 ? 0.72 : 0.9), h * 0.6);
    c.font = `700 ${size}px ${READ}`;
    // every letter as wide as it is, plus its tile
    const wide = chars.map((q) => (q === ' ' ? size * 0.34 : c.measureText(q).width + size * 0.1)),
      all = wide.reduce((a, b) => a + b, 0),
      k = min(1, (w * 0.96) / all),
      r = makeRng(hashString(s)),
      y = row * (i + 0.5);
    c.fillStyle = 'rgba(70,58,48,.30)';
    c.fillRect(0, row * (i + 1) - 3, w, 2.5);
    let x = w / 2 - (all * k) / 2;
    chars.forEach((q, j) => {
      const cell = wide[j] * k;
      if (q !== ' ') {
        c.save();
        c.translate(x + cell / 2, y + size * 0.05 + (r() - 0.5) * size * 0.05);
        c.rotate((r() - 0.5) * 0.045);
        c.scale(k, 1);
        c.fillStyle = 'rgba(120,110,100,.12)';
        c.fillRect(-wide[j] / 2 + 1.5, -size * 0.5, wide[j] - 3, size * 0.98);
        c.fillStyle = css(n > 1 && i === 0 ? 'crimson' : 'ink');
        c.fillText(q, 0, 0);
        c.restore();
      }
      x += cell;
    });
  });
}

/** The middle line of the arrow: along the top from the left, round the corner, and down toward the hat. */
function sweep(n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    if (t < 0.7) {
      const u = t / 0.7;
      out.push([-0.72 + 1.28 * u, 0.925 + 0.075 * sin(u * PI * 0.62)]);
    } else {
      const a = ((t - 0.7) / 0.3) * PI * 0.56;
      out.push([0.56 + 0.115 * sin(a) * 1.25, 0.995 - 0.135 * (1 - cos(a)) - 0.035 * (t - 0.7)]);
    }
  }
  return out;
}

function build(k, ctx) {
  const { d } = k,
    red = { kind: 'lacquer', color: 'signal', snow: 0.7 },
    steel = { kind: 'metal', color: 'steel', snow: 0.4 },
    text = ctx.ink.region('marquee', 512, 184, null);
  // the box, and its two faces
  k.box(BOX.w, BOX.h, BOX.d, { at: [0, BOX.y, 0], ...red, bevel: d === 2 ? 0.01 : d ? 0.008 : 0 });
  for (const s of [1, -1])
    k.at([0, BOX.y, (s * BOX.d) / 2], [0, s < 0 ? PI : 0, 0], () => {
      if (d) k.box(FACE.w + 0.03, FACE.h + 0.03, 0.006, { at: [0, 0, 0.001], kind: 'metal', color: 'iron', snow: 0, bevel: 0 });
      k.quad(FACE.w, FACE.h, { at: [0, 0, 0.0055], kind: 'tent', color: 'canvas', aux: 0.42, snow: 0, ink: text, phase: 0.3 });
      if (d === 2)
        for (let i = 0; i < 4; i++)
          k.box(FACE.w, 0.004, 0.006, {
            at: [0, FACE.h / 2 - (i * FACE.h) / 3, 0.0075],
            kind: 'metal',
            color: 'silver',
            snow: 0,
            bevel: 0,
          });
      if (!d) return;
      // bulbs round the edge
      const nx = d === 2 ? 27 : 15,
        ny = d === 2 ? 10 : 6,
        put = (x, y) =>
          k.ball(d === 2 ? 0.0105 : 0.0115, {
            at: [x, y, 0.006],
            sub: d === 2 ? 1 : 0,
            kind: 'neon',
            color: 'lantern',
            snow: 0,
            phase: 0.3,
          });
      const [X, Y] = [BOX.w / 2 - 0.024, BOX.h / 2 - 0.024];
      for (let i = 0; i < nx; i++) for (const q of [-1, 1]) put(-X + (2 * X * i) / (nx - 1), q * Y);
      for (let i = 1; i < ny; i++) for (const q of [-1, 1]) put(q * X, -Y + (2 * Y * i) / ny);
    });
  // the arrow
  const line = sweep([10, 18, 40][d]),
    m = line.length,
    half = 0.042;
  const edge = (i, side) => {
    const a = line[max(0, i - 1)],
      b = line[min(m - 1, i + 1)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [line[i][0] - ((b[1] - a[1]) / l) * half * side, line[i][1] + ((b[0] - a[0]) / l) * half * side];
  };
  const tip = line[m - 1],
    into = [tip[0] - line[m - 2][0], tip[1] - line[m - 2][1]],
    l = Math.hypot(...into),
    [ux, uy] = [into[0] / l, into[1] / l],
    along = (f, s) => [tip[0] + ux * f - uy * s, tip[1] + uy * f + ux * s];
  const outline = [
    ...Array.from({ length: m }, (_, i) => edge(i, -1)),
    along(-0.01, -0.112),
    along(0.165, 0),
    along(-0.01, 0.112),
    ...Array.from({ length: m }, (_, i) => edge(m - 1 - i, 1)),
  ];
  k.extrude(outline, 0.06, { at: [0, 0, 0.012], kind: 'lacquer', color: 'amber', snow: 0.8, bevel: 0 });
  if (d) {
    for (const z of [0.044, -0.02]) {
      const step = d === 2 ? 2 : 1;
      for (let i = 1; i < m - 1; i += step)
        k.ball(0.0125, { at: [line[i][0], line[i][1], z], sub: d === 2 ? 1 : 0, kind: 'neon', color: 'window', snow: 0, phase: 0.3 });
      for (const [f, s] of [[0.022, -0.068], [0.022, 0.068], [0.066, -0.034], [0.066, 0.034], [0.112, 0], [0.03, 0]]) k.ball(0.0125, { at: [...along(f, s), z], sub: d === 2 ? 1 : 0, kind: 'neon', color: 'window', snow: 0, phase: 0.3 }); // prettier-ignore
    }
    for (const x of [-0.5, 0, 0.42]) k.cyl(0.008, 0.008, 0.1, { at: [x, 0.89, 0], base: true, seg: 7, open: true, ...steel });
  }
  // the trailer it came on
  for (const x of [-0.5, 0.5]) {
    k.box(0.036, BOX.y - BOX.h / 2 - 0.1, 0.036, { at: [x, 0.1, 0], base: true, ...steel, bevel: 0 });
    if (d) k.tube([[x, 0.11, -0.2], [x, 0.32, 0]], 0.01, { straight: true, seg: 6, ...steel }); // prettier-ignore
  }
  if (!d) {
    k.box(1.1, 0.03, 0.05, { at: [0, 0.1, 0], ...steel });
    return stage(k, ctx);
  }
  k.box(1.24, 0.03, 0.035, { at: [0, 0.1, 0.13], ...steel, color: 'iron', bevel: 0.003 });
  k.box(1.24, 0.03, 0.035, { at: [0, 0.1, -0.2], ...steel, color: 'iron', bevel: 0.003 });
  for (const x of [-0.6, -0.5, 0.5, 0.6]) k.box(0.03, 0.026, 0.35, { at: [x, 0.1, -0.035], ...steel, color: 'iron', bevel: 0.003 });
  // a hitch in front, and feet
  k.tube([[0.6, 0.1, 0.13], [0.86, 0.09, -0.035], [0.6, 0.1, -0.2]], 0.012, { straight: true, seg: 7, ...steel, color: 'iron' }); // prettier-ignore
  k.cyl(0.014, 0.014, 0.1, { at: [0.85, 0, -0.035], base: true, seg: 9, ...steel });
  for (const x of [-0.6, 0.6]) for (const z of [0.13, -0.2]) k.cyl(0.028, 0.01, 0.1, { at: [x, -0.005, z], base: true, seg: 10, ...steel });
  for (const z of [0.175, -0.245]) {
    // wheels, half in the snow
    k.cyl(0.082, 0.082, 0.042, {
      at: [-0.12, 0.062, z],
      rot: [PI / 2, 0, 0],
      seg: 36,
      bevel: 0.008,
      kind: 'cloth',
      color: 'ink',
      snow: 0.5,
    });
    k.cyl(0.045, 0.045, 0.045, {
      at: [-0.12, 0.062, z],
      rot: [PI / 2, 0, 0],
      seg: 24,
      bevel: 0.004,
      kind: 'metal',
      color: 'silver',
      snow: 0,
    });
    if (d === 2)
      for (let i = 0; i < 5; i++)
        k.cyl(0.0052, 0.0052, 0.05, {
          at: [-0.12 + sin((i / 5) * 2 * PI) * 0.024, 0.062 + cos((i / 5) * 2 * PI) * 0.024, z],
          rot: [PI / 2, 0, 0],
          seg: 6,
          kind: 'metal',
          color: 'iron',
          snow: 0,
        });
  }
  for (const z of [0.175, -0.245])
    // and mudguards
    k.sheet(
      (u, v) => [-0.12 - 0.112 * cos(PI * (0.06 + 0.88 * u)), 0.066 + 0.108 * sin(PI * (0.06 + 0.88 * u)), z + 0.033 - 0.066 * v],
      14,
      1,
      { thick: 0.006, two: true, kind: 'lacquer', color: 'signal', snow: 0.8 },
    );
  // a cable to the Dome, and a crate with spare letters
  if (d === 2) {
    k.tube([[-0.45, 0.37, -0.05], [-0.46, 0.12, -0.13], [-0.52, 0.012, -0.24], [-0.3, 0.008, -0.33], [0.1, 0.01, -0.36]], 0.0055, { steps: 30, seg: 6, kind: 'cloth', color: 'ink', snow: 0.4 }); // prettier-ignore
    k.at([0.34, 0, 0.27], [0, 0.35, 0], () => {
      const wood = { kind: 'wood', color: 'board', snow: 0.6, bevel: 0.002 };
      k.box(0.2, 0.01, 0.13, { at: [0, 0.01, 0], ...wood });
      for (const z of [-0.06, 0.06])
        for (const y of [0.03, 0.062]) k.box(0.2, 0.024, 0.008, { at: [0, y, z], ...wood, phase: 0.3 + y * 5 });
      for (const x of [-0.096, 0.096]) k.box(0.008, 0.07, 0.128, { at: [x, 0.04, 0], ...wood, phase: 0.8 });
      for (let i = 0; i < 9; i++)
        k.box(0.075, 0.1, 0.0035, {
          at: [(i % 2) * 0.05 - 0.025, 0.06 + 0.006 * (i % 3), -0.048 + i * 0.0115],
          rot: [-0.12, 0, (i % 3) * 0.03 - 0.03],
          kind: 'paper',
          color: i % 3 ? 'canvas' : 'felt',
          snow: 0,
          bevel: 0,
        });
    });
  }
  stage(k, ctx);
}

/** The hat's stage is drawn along with the sign, for one call less. */
function stage(k, ctx) {
  const at = (id) => {
    const a = ANCHORS[id];
    return compose([a.x, ctx.terrain.heightAt(a.x, a.z), a.z], [0, a.h, 0], 1, new Matrix4());
  };
  k.matrix(at('marquee').invert().multiply(at('hat')), () => buildStage(k));
}

export default {
  id: 'marquee',
  anchor: 'marquee',
  lod: [2.6, 10],
  static: build,
  setup(ctx, h) {
    let shown = null,
      word = null, // what somebody has asked it to say
      left = 0,
      wait = 0,
      aside = Math.floor(ctx.clock.daily('marquee:aside')() * ASIDES.length);
    ctx.ink.region('marquee', 512, 184, (c, size) => paint(c, size, shown ?? ['HOWDY']));
    const at = h.world([0, BOX.y, 0.06]).toArray();
    const show = (lines) => {
      const key = lines.join('|');
      if (key === shown?.join('|')) return false;
      shown = lines;
      ctx.ink.paint('marquee');
      ctx.ink.loadGlyphs(key, ['Zilla Slab']).then((late) => late && ctx.ink.paint('marquee'));
      return true;
    };
    extend(ctx.marquee, {
      at,
      say(lines, seconds = 20) {
        word = lines?.length ? [lines].flat().slice(0, 3).map(String) : null;
        left = seconds;
        wait = 0;
      },
    });
    h.lamp({ at: [0, 0.6, 0.45], color: 'window', power: 0.9, radius: 1.1 });
    h.solid({ type: 'box', size: [1.44, 1, 0.24], at: [0, 0, 0] });
    h.touch({
      id: 'marquee',
      name: 'The marquee',
      meaning: 'It counts the days to New Year. On other days it says what is on.',
      at: [0, BOX.y, 0.05],
      r: 0.6,
      order: 3,
      focus: { dist: 2.4, az: 0.2, el: 0.1 },
      act() {
        ctx.audio.play('creak', { at, gain: 0.35 });
        ctx.marquee.say(ASIDES[aside++ % ASIDES.length], 5);
      },
    });
    return {
      update(dt) {
        if (word && (left -= dt) <= 0) {
          word = null;
          wait = 0;
        }
        if ((wait -= dt) > 0) return;
        wait = 0.2;
        show(word ?? count(ctx.clock));
      },
    };
  },
};
