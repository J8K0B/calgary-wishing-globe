// Everybody's day. For the dance everyone has brought a rug from home, and together they are the dance floor. Stalls with striped awnings stand round it, a choir sings
// on the steps, and at the doors the science fair is about to go off.
//
// Floor plan, seen from the doors: the choir at the far end, eight stalls left and right, the fair in front on the left, on the right a post with a lost mitten. People
// walk round between the stalls and the rugs.
import { TAU, clamp, rng } from '../../../core/random.js';
import { css } from '../../../core/palette.js';
import { HAND, SHOW, fitText } from '../../../core/ink.js';
import { toWorld } from '../shape.js';
import { S, Y, bake, boards, mix, seat, slab, spot } from './kitchen/craft.js';
import { TABLE, bead, cells, crate, disc, festoon, prism, stool } from './kitchen/pantry.js';
import { CHAIR, bag, balloon, cane, floss, flowers, headscarf, join, stroller, turban, wheelchair } from './kitchen/neighbours.js';
import { faced, guest, owned, put, soul } from './kitchen/people.js';
import { Things } from './kitchen/things.js';
import { choir, conduct, cross, looks, now, point, pushes, smooth, tiptoe, waltz } from './kitchen/moves.js';
import { Way, ring } from './kitchen/ways.js';
import { MOVES } from '../../people/moves.js';
import { Spray } from './lib/spray.js';

const { sin, cos, PI, abs, max, floor, hypot } = Math;
const DANCE = 0.78, // how far the rugs reach
  RING = 1.27, // where the stalls stand
  AWNING = 0.36, // how high their awnings are over the floor
  STALLS = [
    { a: 0.98, color: 'signal', sells: 'bread' },
    { a: 1.41, color: 'riverBlue', sells: 'honey' },
    { a: 1.84, color: 'amber', sells: 'flowers' },
    { a: 2.27, color: 'pineLight', sells: 'greens' },
    { a: -0.98, color: 'turquoise', sells: 'pots' },
    { a: -1.41, color: 'signal', sells: 'mittens' },
    { a: -1.84, color: 'riverBlue', sells: 'books' },
    { a: -2.27, color: 'amber', sells: 'toys' },
  ],
  FAIR = [-0.47, 1.2, -0.47], // x, z, heading
  VOLCANO = { x: 0, y: 0, z: 0 },
  POST = { x: 0.5, z: 1.2 };
{
  // where on the first table of the fair the mountain stands, in the building
  const [x, z, h] = FAIR;
  VOLCANO.x = x + S * (cos(h) * -0.17);
  VOLCANO.z = z + S * (-sin(h) * -0.17);
  VOLCANO.y = Y + S * TABLE;
}
const SHAWL = { chest: (k, b) => k.lathe([[0.062, 0.244], [0.058, 0.275], [0.04, 0.322], [0.026, 0.332]], { scale: [1.1, 1, 0.9], seg: 13, crease: 2, kind: 'wool', color: 'wine', snow: 0, ...b }) }; // prettier-ignore

export default {
  id: 'community',
  house: 0.78,
  crowd: 0.85,
  board: ['EVERYBODY', 'IS HERE'],
  rise: true,
  sound: [['crowd.murmur', 0.55]],
  lod: [3.6, 14],
  write(ctx) {
    const say = (id, w, h, text, color, font, weight, paper) =>
      ctx.ink.region(id, w, h, (c) => {
        if (paper) {
          c.fillStyle = css(paper);
          c.fillRect(0, 0, w, h);
        }
        c.fillStyle = css(color);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        fitText(c, text, w * 0.88, h * 0.78, font, weight);
        c.fillText(text, w / 2, h * 0.54);
      });
    say('fair', 512, 96, 'SCIENCE FAIR', 'crimson', SHOW, 400);
    say('found', 160, 96, 'found!', 'ink', HAND, 700);
    for (const [id, paint] of Object.entries(WOVEN)) ctx.ink.region(`rug:${id}`, 144, 208, (c, { w, h }) => paint(c, w, h));
    // what a poster says: a headline, a drawing, a curve that goes up
    ctx.ink.region('poster', 256, 160, (c, { w, h }) => {
      c.fillStyle = css('crimson');
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      fitText(c, 'WHY IT GOES WHOOSH', w * 0.92, 26, SHOW);
      c.fillText('WHY IT GOES WHOOSH', w / 2, 18);
      c.strokeStyle = css('ink');
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(20, 140);
      c.lineTo(60, 62);
      c.lineTo(76, 62);
      c.lineTo(116, 140);
      c.moveTo(60, 62);
      c.quadraticCurveTo(44, 36, 30, 46);
      c.moveTo(76, 62);
      c.quadraticCurveTo(96, 34, 108, 48);
      c.moveTo(146, 60);
      c.lineTo(146, 140);
      c.lineTo(236, 140);
      c.stroke();
      c.strokeStyle = css('signal');
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(150, 134);
      c.quadraticCurveTo(200, 128, 230, 66);
      c.stroke();
    });
  },

  static(k, ctx) {
    const R = rng('community');
    boards(k, {
      w: 0.1,
      long: 0.9,
      color: mix('board', 'canvas', 0.5),
      dark: 'cedarwood',
      tones: 0.32,
      skip: (x, z) => hypot(x, z) < DANCE - 0.2,
    });
    rugs(k, ctx);
    STALLS.forEach((s, i) => seat(k, s.a, RING, 0, () => stall(k, s, i)));
    steps(k, R);
    fair(k, ctx);
    post(k, ctx);
    // bulbs across, from awning to awning
    for (const [a, b] of [[1.2, 1.2 + PI], [-1.2, PI - 1.2], [0.72, 0.72 + PI], [-0.72, PI - 0.72]]) // prettier-ignore
      festoon(k, [sin(a) * 1.12, Y + 0.72, cos(a) * 1.12], [sin(b) * 1.12, Y + 0.72, cos(b) * 1.12], { n: k.d ? 17 : 11, sag: 0.07, r: k.d === 2 ? 0.0105 : 0.013, colors: ['lantern', 'amber', 'lantern', 'window'] }); // prettier-ignore
    for (const a of [1.2, -1.2, 0.72, -0.72, 1.2 + PI, PI - 1.2, 0.72 + PI, PI - 0.72]) k.tube([[sin(a) * 1.12, Y, cos(a) * 1.12], [sin(a) * 1.12, Y + 0.73, cos(a) * 1.12]], 0.0075, { straight: true, steps: 1, seg: 6, caps: false, kind: 'wood', color: 'felt', snow: 0 }); // prettier-ignore
    // customers
    STALLS.forEach((s, i) => {
      const who = [[-0.07, 0.0, 0.2], [0.075, 0.02, -0.25]]; // prettier-ignore
      who.forEach(([side, far, turn], j) => {
        if ((i * 2 + j) % 5 === 4) return;
        const r = RING - 0.2 - far * 0.6,
          x = sin(s.a) * r + cos(s.a) * side,
          z = cos(s.a) * r - sin(s.a) * side;
        guest(k, {
          at: [x, z],
          h: s.a + turn,
          seed: 2100 + i * 10 + j * 3,
          as: ['winter', 'plain', 'western'][(i + j) % 3],
          move: j ? 'stand' : point,
          t: i * 3 + j,
          o: { up: 0.8, seed: i / 8 },
          rank: j ? 0.25 : 0.75,
          scale: (i + j) % 4 === 1 ? 0.72 : 1,
          ...EXTRA[(i * 2 + j) % EXTRA.length],
        });
      });
    });
    const lamps = [];
    for (let i = 0; i < 8; i++)
      lamps.push({
        at: [sin((i / 8) * TAU + 0.2) * 0.62, Y + 0.6, cos((i / 8) * TAU + 0.2) * 0.62],
        color: 'lantern',
        power: 0.16,
        radius: 0.9,
      });
    for (const s of STALLS)
      lamps.push({ at: [sin(s.a) * (RING - 0.02), Y + 0.3, cos(s.a) * (RING - 0.02)], color: 'lantern', power: 0.4, radius: 0.36 });
    bake(k, { house: 0.78, lamps });
  },

  setup(ctx, h) {
    const people = [
      // four couples
      {
        seed: 400,
        as: 'plain',
        top: 'shirt',
        topColor: 'canvas',
        legColor: 'wine',
        hair: 0xe4e0d8,
        locks: 'bun',
        glasses: true,
        skin: 0xe2b592,
        carry: SHAWL,
        size: 0.92,
      }, // a grandmother
      {
        seed: 407,
        as: 'winter',
        top: 'shirt',
        topColor: 'signal',
        hat: 'cap',
        hatColor: 'ink',
        scarf: '',
        legColor: 'denim',
        skin: 0xd4a07a,
        size: 0.98,
      }, // who has been asked by her grandson
      {
        seed: 411,
        as: 'plain',
        top: 'coat',
        topColor: 'turquoise',
        locks: 'bald',
        hat: '',
        beard: 'full',
        carry: turban('amber'),
        skin: 0x9a6645,
      },
      { seed: 417, as: 'plain', top: 'shirt', topColor: 'wine', locks: 'braids', hat: '', skin: 0x9a6645, legColor: 'wine' },
      {
        seed: 423,
        as: 'plain',
        top: 'coat',
        topColor: 'riverBlue',
        locks: 'bald',
        hat: '',
        beard: '',
        carry: headscarf(mix('turquoise', 'canvas', 0.45)),
        skin: 0xbd8460,
      },
      { seed: 431, as: 'western', top: 'shirt', topColor: 'amber', skin: 0x50301f, hatColor: 'felt' },
      { seed: 437, as: 'plain', top: 'shirt', topColor: 'pineLight', hat: '', carry: wheelchair('signal') }, // on wheels one turns best
      { seed: 443, as: 'plain', top: 'coat', topColor: 'ember', locks: 'curls', hat: '', skin: 0x74472e, carry: flowers('felt') },
      { seed: 449, as: 'plain', top: 'coat', topColor: 'ink', legColor: 'ink', hat: '', carry: { foreR: baton } }, // the conductor
      // round and round
      { seed: 455, as: 'winter', carry: stroller('amber') },
      { seed: 461, as: 'winter', hat: '', hair: 0xe4e0d8, locks: 'short', beard: 'full', carry: join(cane, bag('barn')) },
      { seed: 467, as: 'winter', carry: balloon('signal') },
      {
        seed: 473,
        as: 'plain',
        top: 'parka',
        topColor: 'wine',
        locks: 'bald',
        hat: '',
        beard: '',
        carry: join(headscarf('ink'), bag('canvas')),
      },
      { seed: 479, as: 'fan', carry: floss() },
      {
        seed: 485,
        as: 'winter',
        top: 'coat',
        topColor: 'denim',
        locks: 'bald',
        hat: '',
        beard: 'full',
        carry: join(turban('signal'), bag('paper', -1)),
        skin: 0xbd8460,
      },
      { seed: 491, as: 'western', carry: stroller('riverBlue') },
      { seed: 497, as: 'winter', carry: balloon('turquoise', 1) },
      { seed: 503, as: 'winter', top: 'parka', topColor: 'pineLight' }, // two at the fair
      { seed: 509, as: 'plain', top: 'vest', topColor: 'felt', glasses: true },
    ];
    const cast = h.folk(people.map(faced), { near: 5.2, faces: 2 }), // with the set, the crowd and the things that is five draw calls
      own = owned(people),
      things = new Things(ctx, h, 'community', [mitten, planets]),
      lava = new Spray(ctx, h, { most: 60, shape: 'spark' });
    for (let i = 0; i < 8; i++) own[i].lead = i % 2 && i !== 7 ? -1 : 1;
    own[18].up = 0.9;
    h.spot({ at: [0, Y + 0.95, 0], color: 'lantern', power: 0.75, reach: 0.9 });
    const stage = h.spot({
      at: [0, Y + 1.25, -0.45],
      to: [0, Y + 0.2, -1.2],
      color: 'window',
      power: 1.3,
      angle: 0.62,
      soft: 0.8,
      reach: 1.6,
    });
    const glow = h.spot({ at: [VOLCANO.x, VOLCANO.y + 0.14, VOLCANO.z], color: 'ember', power: 0, reach: 0.3 });
    h.spot({ at: [POST.x + 0.12, Y + 0.42, POST.z + 0.26], color: 'window', power: 0.55, reach: 0.5 }); // so that its owner finds it
    const MOUTH = [VOLCANO.x, VOLCANO.y + 0.07, VOLCANO.z],
      HOT = ['ember', 'signal', 'amber'],
      UP = [[0, 0.5, 0], [0, 0.62, 0], [0, 0.78, 0]]; // prettier-ignore
    let time = 0,
      next = 0,
      beats = 0,
      wags = 0,
      burst = -99,
      waved = -99,
      high = -99;
    h.touch({
      id: 'volcano',
      name: 'The volcano',
      meaning: 'Papier-mâché, vinegar and a great deal of baking soda.',
      at: [VOLCANO.x, VOLCANO.y + 0.05, VOLCANO.z],
      r: 0.08,
      order: 60,
      focus: { dist: 0.8, az: 0.3, el: 0.5 }, // over the heads of the first row
      act() {
        if (time - burst < 4) return;
        burst = time;
        h.play('pop', { at: [VOLCANO.x, 0, VOLCANO.z], gain: 0.8, caption: 'a very small volcano goes off' });
        h.play('whoop', { at: [VOLCANO.x, 0, VOLCANO.z], gain: 0.5, delay: 0.5, caption: '' });
        ctx.vapour.puff({
          at: toWorld([VOLCANO.x, VOLCANO.y + 0.09, VOLCANO.z]),
          count: 9,
          size: 0.03,
          spread: 0.22,
          color: 'canvas',
          seconds: 2.4,
          opacity: 0.6,
        });
      },
    });
    h.touch({
      id: 'lost-mitten',
      name: 'A lost mitten',
      meaning: 'Somebody put it where its owner will see it. That is how it is done here.',
      at: [POST.x, Y + 0.2, POST.z],
      r: 0.07,
      order: 61,
      focus: { dist: 0.68, az: -0.07, el: 0.42 },
      act() {
        waved = time;
        h.play('chime', { at: [POST.x, 0, POST.z], gain: 0.6 });
      },
    });
    h.touch({
      id: 'neighbours-choir',
      name: 'The neighbours’ choir',
      meaning: 'Nobody had to sing for a place in it.',
      at: [0, Y + 0.24, -1.24],
      r: 0.3,
      order: 62,
      focus: { dist: 1.7, az: 0.1, el: 0.22 },
      act() {
        high = time;
        h.play('choir', { at: [0, 0, -1.2], gain: 0.8, caption: 'the choir gives it everything' });
      },
    });
    return {
      update(dt, t) {
        time = t;
        // the couples turn on the rugs, each round itself and all round the middle
        for (let c = 0; c < 4; c++) {
          const a = t * 0.17 + (c / 4) * TAU + 0.12 * sin(t * 0.23 + c),
            r = 0.4 + 0.05 * sin(t * 0.31 + c * 2),
            x = sin(a) * r,
            z = cos(a) * r,
            q = t * (0.8 + 0.07 * c) * (c % 2 ? 1 : -1) + c,
            wheels = c === 3,
            d = wheels ? 0.062 : 0.036;
          const beat = t * 0.72 + c * 0.31;
          put(cast, c * 2, x + sin(q) * d, z + cos(q) * d, q + PI, wheels ? turning : waltz, beat, own[c * 2], Y + 0.013);
          put(cast, c * 2 + 1, x - sin(q) * d, z - cos(q) * d, q, waltz, beat, own[c * 2 + 1], Y + 0.013);
        }
        const loud = swing((t - high) / 7);
        beats += dt * (1 + 0.35 * loud);
        stage.set({ power: 1.3 + 0.9 * loud });
        put(cast, 8, 0, -0.86, PI, conduct, beats, own[8], Y + 0.035);
        // the walk between the stalls and the rugs
        for (let i = 0; i < 8; i++) {
          const [way, after, gait, size] = STROLL[i],
            p = way.at(t + after * way.long, 0, STEP.get(gait) * size),
            o = own[9 + i];
          o.k = p.k;
          o.u = p.stands;
          put(cast, 9 + i, p.x, p.z, p.h, gait, p.step, o, Y, size);
        }
        const [fx, fz, fh] = FAIR,
          back = clamp((t - burst) * 3) * clamp((burst + 3.4 - t) * 1.2);
        own[17].w = smooth(back);
        put(cast, 17, VOLCANO.x - 0.085, VOLCANO.z + 0.1 + 0.05 * back, PI - 0.5, hails, t, own[17], Y, 0.7);
        put(cast, 18, fx - sin(fh) * 0.12 - 0.02, fz - cos(fh) * 0.12, fh, point, t, own[18]);
        // the mitten waves at whoever goes by
        const w = clamp((t - waved) * 4) * clamp((waved + 2.8 - t) * 2),
          idle = now(t, 9.4, 1.6, 3);
        wags += dt * (6 + 2 * w);
        things.put(0, POST.x, Y + 0.183, POST.z, 0, 0.25, (0.42 * w + 0.12 * idle) * sin(wags));
        things.put(1, fx + S * (cos(fh) * 0.2), VOLCANO.y + S * 0.13, fz - S * (sin(fh) * 0.2), 0, t * 0.21, 0);
        const age = t - burst;
        glow.set({ power: 0.12 + 0.05 * sin(t * 1.7) + (age < 3 ? 1.5 * max(0, 1 - age / 3) : 0) });
        // three breaths of it, each smaller than the one before
        if (age < 1.6 && t > next) {
          next = t + 0.12;
          const how = age < 0.6 ? 1 : age < 1.1 ? 0.75 : 0.5;
          lava.burst({
            at: MOUTH,
            n: 5,
            go: UP[floor(how * 4) - 2],
            spread: 0.22,
            color: HOT,
            size: 0.0075,
            life: 1.3,
            fall: 1.35,
            drag: 0.4,
          });
        }
        lava.update();
        things.update();
      },
      dispose: () => things.dispose(),
    };
  },
};
// Between the stalls and the rugs there are two lanes, one for each direction. Both make room for the back of the conductor. Outside one stops at the stalls, inside
// to hear the choir and to watch the dancers
const aside = (r, by) => (a) => r - by * smooth(1 - abs(a - PI) / 0.95),
  OUTSIDE = new Way(ring(aside(0.952, 0.222), [[0.98, 4.4, 1], [1.84, 4.8, 1], [4.42, 4.2, 1], [5.33, 5, 1]]), { pace: 0.095 }), // prettier-ignore
  INSIDE = new Way(ring(aside(0.85, 0.215), [[0.5, 5, -1], [PI, 6.5, 1]], -1), { pace: 0.085 }),
  gait = (move) => (b, t, o) => {
    move(b, t, o);
    looks(b, o.u);
  },
  strolls = gait(MOVES.walk),
  hails = (b, t, o) => cross(b, t, tiptoe, MOVES.cheer, o.w, o),
  wheels = gait(pushes),
  canes = gait(hobble),
  STEP = new Map([[strolls, 1], [wheels, 0.8], [canes, 0.352]]), // prettier-ignore
  STROLL = [[OUTSIDE, 0, wheels, 1], [OUTSIDE, 0.17, canes, 1], [INSIDE, 0, strolls, 0.7], [OUTSIDE, 0.33, strolls, 1], [OUTSIDE, 0.48, strolls, 0.7], [INSIDE, 0.46, strolls, 1], [OUTSIDE, 0.67, wheels, 1], [OUTSIDE, 0.83, strolls, 0.7]]; // prettier-ignore
/** From 0 to 1 and back while u goes from 0 to 1. */
const swing = (u) => (u > 0 && u < 1 ? sin(u * PI) : 0);
/** Not everybody dresses alike. */
const EXTRA = [
  { carry: bag('barn') },
  { locks: 'bald', hat: '', beard: '', carry: headscarf('wine') },
  {},
  { hat: '', hair: 0xa8a49d, carry: cane },
  { carry: balloon('amber') },
  { locks: 'bald', hat: '', beard: 'full', carry: turban('riverBlue') },
  { carry: join(bag('canvasDark'), bag('turquoise', -1)) },
];
const baton = (k, b) => k.tube([[-0.069, 0.175, 0.006], [-0.071, 0.1, 0.012]], 0.0016, { straight: true, steps: 1, seg: 4, kind: 'wood', color: 'felt', snow: 0, ...b }); // prettier-ignore
/** Somebody who dances sitting: hands out to the other. */
function turning(b, t) {
  waltz(b, t, { lead: 1 });
  b.hips.y = CHAIR - 0.165;
  for (const s of ['L', 'R']) {
    b[`leg${s}`].rx = -1.35;
    b[`shin${s}`].rx = 1.05;
  }
  b.armR.rx = -1.0;
  b.armL.rz = 1.0;
}
/** With a cane: small steps, and the arm on it stays where it is. */
function hobble(b, t, { k = 1 } = {}) {
  pushes(b, t * 0.8, { k: 0.55 * k });
  b.armL.rx = 0.1 * sin(t * TAU * 0.8);
  b.foreL.rx = -0.2;
  b.armR.rx = -0.32 + 0.1 * sin(t * TAU * 0.8);
  b.foreR.rx = -0.25;
  b.chest.rx = 0.2;
  b.head.rx = -0.1;
}

// ---- the rugs --------------------------------------------------------------------------------------------------------------
/** What lies in people's living rooms: from Isfahan, from grandmother's rag bag, from the big shop at the ring road. */
const fill = (c, color, x, y, w, h) => ((c.fillStyle = css(color)), c.fillRect(x, y, w, h));
const oval = (c, color, x, y, a, b) => { c.fillStyle = css(color); c.beginPath(); c.ellipse(x, y, a, b, 0, 0, TAU); c.fill(); }; // prettier-ignore
const lozenge = (c, color, x, y, a, b) => { c.fillStyle = css(color); c.beginPath(); c.moveTo(x, y - b); c.lineTo(x + a, y); c.lineTo(x, y + b); c.lineTo(x - a, y); c.fill(); }; // prettier-ignore
/** Frames, one within the other. */
const hem = (c, w, h, list) => { let e = 0; for (const [color, wide] of list) { fill(c, color, e, e, w - 2 * e, h - 2 * e); e += wide; } return e; }; // prettier-ignore
const persian = (field, edge, light) => (c, w, h) => {
  hem(c, w, h, [[light, 4], [edge, 20], [light, 4], [field, 0]]); // prettier-ignore
  for (let i = 0; i < 10; i++) for (const y of [14, h - 14]) oval(c, i % 2 ? light : field, 14 + (i / 9) * (w - 28), y, 5, 5);
  for (let i = 1; i < 14; i++) for (const x of [14, w - 14]) oval(c, i % 2 ? light : field, x, 14 + (i / 14) * (h - 28), 5, 5);
  for (const [x, y] of [[28, 28], [w - 28, 28], [28, h - 28], [w - 28, h - 28]]) lozenge(c, edge, x, y, 26, 34); // prettier-ignore
  oval(c, light, w / 2, h / 2, 38, 58);
  oval(c, edge, w / 2, h / 2, 33, 52);
  oval(c, light, w / 2, h / 2, 20, 33);
  oval(c, field, w / 2, h / 2, 14, 25);
  for (let i = 0; i < 12; i++) oval(c, light, w / 2 + sin((i / 12) * TAU) * 26, h / 2 + cos((i / 12) * TAU) * 42, 3, 3);
};
const WOVEN = {
  red: persian('barn', 'night', 'straw'),
  blue: persian('riverBlue', 'wine', 'canvas'),
  /** Roses on black, as the prairies love them. */
  roses(c, w, h) {
    hem(c, w, h, [['ink', 7], ['signal', 5], ['ink', 0]]); // prettier-ignore
    for (const [x, y, r, color] of [
      [72, 104, 30, 'signal'],
      [40, 58, 19, 'wine'],
      [104, 58, 19, 'ember'],
      [40, 150, 19, 'ember'],
      [104, 150, 19, 'wine'],
      [72, 30, 11, 'amber'],
      [72, 178, 11, 'amber'],
    ]) {
      // prettier-ignore
      for (let i = 0; i < 5; i++) oval(c, 'pineLight', x + sin(i * 1.26 + 0.5) * r * 1.15, y + cos(i * 1.26 + 0.5) * r * 1.15, r * 0.36, r * 0.24);
      oval(c, color, x, y, r, r);
      oval(c, 'felt', x, y, r * 0.55, r * 0.55);
      oval(c, color, x + 1, y + 2, r * 0.42, r * 0.42);
    }
  },
  /** Everything that was once a shirt. */
  rag(c, w, h) {
    const tones = ['turquoise', 'canvas', 'signal', 'canvas', 'amber', 'denim', 'canvas', 'wine', 'pineLight', 'felt', 'ember'],
      R = rng('rag rug');
    for (let y = 0, i = 0; y < h; i++) {
      const s = 5 + 13 * R();
      fill(c, tones[floor(R() * tones.length)], 0, y, w, s);
      y += s;
    }
  },
  tartan(c, w, h) {
    fill(c, 'signal', 0, 0, w, h);
    const across = (color, at, wide, alpha) => { c.globalAlpha = alpha; for (let q = at; q < h; q += 52) { fill(c, color, 0, q, w, wide); if (q < w) fill(c, color, q, 0, wide, h); } c.globalAlpha = 1; }; // prettier-ignore
    across('pine', 8, 20, 0.62);
    across('night', 14, 8, 0.6);
    across('amber', 42, 3, 0.95);
  },
  medallion(c, w, h) {
    hem(c, w, h, [['night', 12], ['canvas', 4], ['night', 3], [mix('canvas', 'straw', 0.4), 0]]); // prettier-ignore
    for (const [r, color] of [[42, 'riverBlue'], [36, 'canvas'], [30, 'riverBlue'], [12, 'amber']]) oval(c, color, w / 2, h / 2, r, r); // prettier-ignore
    for (let i = 0; i < 8; i++) oval(c, 'canvas', w / 2 + sin((i / 8) * TAU) * 21, h / 2 + cos((i / 8) * TAU) * 21, 5, 5);
    for (const [x, y] of [[34, 38], [w - 34, 38], [34, h - 38], [w - 34, h - 38]]) oval(c, 'riverBlue', x, y, 13, 9); // prettier-ignore
  },
  /** Loops in all the colours that children want. */
  dots(c, w, h) {
    hem(c, w, h, [['felt', 7], ['turquoise', 0]]); // prettier-ignore
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) for (const [r, n] of [[17, 0], [9, 2]]) oval(c, ['amber', 'felt', 'signal', 'night'][(x + y * 2 + n) % 4], 30 + x * 42, 28 + y * 38, r, r); // prettier-ignore
  },
  waves(c, w, h) {
    fill(c, 'canvas', 0, 0, w, h);
    c.lineWidth = 9;
    for (let i = 0; i < 9; i++) {
      c.strokeStyle = css(['ember', 'amber', 'wine'][i % 3]);
      c.beginPath();
      for (let x = -4; x <= w + 4; x += 4) c.lineTo(x, 12 + i * 23 + 8 * sin((x / w) * TAU * 1.5 + i * 0.4));
      c.stroke();
    }
  },
};
/** [x, z, short side, long side, turned, which] on a grid that is itself turned a little. Laid down one after the other, the later over the earlier. */
const LAID = [
  [-0.27, -0.6, 0.27, 0.42, 1.53, 'rag'], [0.19, -0.62, 0.28, 0.42, 1.62, 'red'],
  [-0.62, -0.29, 0.29, 0.42, 0.06, 'medallion'], [-0.27, -0.3, 0.3, 0.4, 1.6, 'roses'], [0.13, -0.3, 0.29, 0.4, 1.52, 'waves'], [0.45, -0.27, 0.28, 0.4, 0.04, 'dots'], [0.72, -0.2, 0.25, 0.4, -0.05, 'blue'],
  [-0.36, 0.02, 0.28, 0.4, 0.05, 'tartan'], [0.33, 0.06, 0.29, 0.38, -0.04, 'medallion'], [-0.68, 0.16, 0.28, 0.42, -0.07, 'red'], [0.64, 0.22, 0.28, 0.42, 0.05, 'rag'],
  [-0.24, 0.31, 0.29, 0.4, 1.5, 'blue'], [0.18, 0.33, 0.3, 0.42, 1.63, 'tartan'],
  [-0.24, 0.63, 0.28, 0.42, 1.6, 'dots'], [0.22, 0.65, 0.28, 0.42, 1.53, 'roses'],
]; // prettier-ignore
const GRID = 0.21,
  PLAIN = {
    red: 'barn',
    blue: 'riverBlue',
    roses: 'ink',
    rag: 'amber',
    tartan: 'signal',
    medallion: 'canvas',
    dots: 'turquoise',
    waves: 'ember',
  };
function rugs(k, ctx) {
  const thick = 0.0042;
  k.at([0, Y, 0], [0, GRID, 0], () => {
    LAID.forEach(([x, z, w, l, turn, id], i) =>
      k.at([x, 0.001 + i * 0.0007, z], [0, turn, 0], () => {
        const base = { kind: 'cloth', color: PLAIN[id], snow: 0 };
        k.quad(w, l, { at: [0, thick, 0], rot: [-PI / 2, 0, 0], ink: k.d ? ctx.ink.region(`rug:${id}`) : undefined, ...base });
        if (k.d < 2) return;
        k.box(w, thick, l, { at: [0, thick / 2 - 0.0002, 0], ...base, bevel: 0 });
        if (id !== 'dots') for (const s of [-1, 1]) for (let j = 0; j < 13; j++) k.quad(0.008, 0.02, { at: [((j + 0.5) / 13 - 0.5) * w, 0.0012, s * (l / 2 + 0.009)], rot: [-PI / 2, 0, 0.3 * sin(j * 7 + i)], kind: 'cloth', color: 'canvas', snow: 0 }); // prettier-ignore
      }),
    );
    // grandmother's, in the middle: a plait of rags sewn round and round
    const tones = ['signal', 'canvas', 'riverBlue', 'amber', 'canvas', 'wine', 'turquoise', 'canvas', 'signal'],
      R = 0.205,
      n = k.d ? tones.length : 2,
      seg = [40, 36, 40][k.d];
    k.at([0, 0.0115, 0], null, () => {
      for (let i = 0; i < n; i++) k.lathe([[(R * (i + 1)) / n, k.d === 2 ? 0.0012 : 0.0025], ...(k.d === 2 ? [[(R * (i + 0.5)) / n, 0.0042]] : []), [(R * i) / n, k.d === 2 ? 0.0012 : 0.0025]], { seg, kind: 'wool', color: tones[i], snow: 0 }); // prettier-ignore
      if (k.d) k.lathe([[R + 0.001, -0.011], [R, 0.0012]], { seg, kind: 'wool', color: tones[n - 1], snow: 0 }); // prettier-ignore
    });
  });
}

// ---- the stalls -------------------------------------------------------------------------------------------------------------
/** Looks at the dance, along +z. */
function stall(k, { color, sells }, i) {
  const w = 0.66,
    d = 0.4,
    hi = AWNING / S,
    lo = hi - 0.1,
    pale = 'felt';
  // counter and its skirt
  slab(k, w, 0.014, 0.18, { at: [0, TABLE + 0.012, 0.07], kind: 'wood', color: 'board', snow: 0 });
  cells(k, k.d === 2 ? 12 : 6, 1, (u, v) => [(u - 0.5) * (w - 0.02), 0.006 + v * TABLE, 0.152], (j) => (j % 2 ? pale : color)); // prettier-ignore
  for (const s of k.d ? [-1, 1] : []) {
    const side = { at: [s * (w / 2 - 0.012), TABLE / 2 + 0.006, 0.07], kind: 'cloth', color, bevel: 0, snow: 0 };
    if (k.d === 2) k.box(0.006, TABLE, 0.16, side);
    else k.quad(0.16, TABLE, { ...side, rot: [0, (s * PI) / 2, 0] });
  }
  // four posts and the awning, which hangs a little between them
  for (const s of [-1, 1])
    for (const [z, y] of k.d ? [[-0.15, hi], [0.16, lo + 0.03]] : []) k.d === 2 ? k.box(0.014, y, 0.014, { at: [s * (w / 2 - 0.02), y / 2, z], kind: 'wood', color: 'cedarwood', bevel: 0, snow: 0 }) : k.tube([[s * (w / 2 - 0.02), 0, z], [s * (w / 2 - 0.02), y, z]], 0.0095, { straight: true, steps: 1, seg: 3, caps: false, kind: 'wood', color: 'cedarwood', snow: 0 }); // prettier-ignore
  const n = k.d ? 9 : 7,
    roof = (u, v) => [(u - 0.5) * (w + 0.08), lo + (hi - lo) * v - (k.d === 2 ? 0.016 * sin(v * PI) : 0), 0.26 - (d + 0.06) * v];
  cells(k, n, k.d === 2 ? 4 : 1, roof, (j) => (j % 2 ? pale : color));
  if (k.d) {
    // from below as well, and a frill in front
    cells(k, k.d === 2 ? n : 1, 1, (u, v) => { const p = roof(1 - u, v); p[1] -= 0.004; return p; }, (j) => (k.d < 2 ? mix(mix(pale, color, 0.5), 'ink', 0.25) : j % 2 ? mix(pale, 'ink', 0.25) : mix(color, 'ink', 0.25))); // prettier-ignore
    for (let j = 0; j < n; j++) {
      const x = ((j + 0.5) / n - 0.5) * (w + 0.08),
        q = (w + 0.08) / n / 2;
      k.emit({ p: [x - q, lo, 0.2605, x - q, lo - 0.03, 0.262, x, lo - 0.044, 0.2625, x + q, lo - 0.03, 0.262, x + q, lo, 0.2605], n: Array(5).fill([0, 0.2, 1]).flat(), g: Array(10).fill(0), i: [0, 1, 2, 0, 2, 3, 0, 3, 4] }, { kind: 'cloth', color: j % 2 ? pale : color, snow: 0 }); // prettier-ignore
    }
    cells(
      k,
      n,
      1,
      (u, v) => [(0.5 - u) * (w + 0.08), hi - 0.05 + 0.05 * v, -0.2],
      (j) => (j % 2 ? pale : color),
    ); // the back edge // prettier-ignore
  }
  if (k.d) k.at([0, TABLE + 0.019, 0.07], null, () => GOODS[sells](k, rng(`stall:${i}`), color));
  // whoever sells
  soul(k, { at: [0.05 * sin(i * 3), 0, -0.07], h: 0.2 * sin(i * 7), seed: 2300 + i * 7, as: ['chef', 'winter', 'plain', 'western'][i % 4], hat: i % 4 === 0 ? 'cap' : undefined, move: i % 3 ? 'work' : 'wave', t: i * 2.3, rank: i % 3 ? 0.5 : 0.75, ...(i === 1 ? { locks: 'bald', hat: '', beard: '', carry: headscarf('amber') } : {}) }); // prettier-ignore
}
const loaf = (k, x, z, s, turn, long) => k.ball(0.028 * s, { at: [x, 0.012 * s, z], rot: [0, turn, 0], scale: [long ? 2.1 : 1.25, 0.72, long ? 0.62 : 1], sub: k.d === 2 ? 2 : 1, kind: 'paint', color: mix('leather', 'straw', 0.35), rough: 0.7, snow: 0 }); // prettier-ignore
const GOODS = {
  bread(k, R) {
    const n = k.d === 2 ? 13 : 6;
    for (let i = 0; i < n; i++) loaf(k, ((i % 7) - 3) * 0.085 + 0.02 * R(), i < 7 ? 0.035 : -0.03, 0.9 + 0.3 * R(), R() * 0.8, i % 3 === 0);
    if (k.d === 2) k.at([0.22, 0, -0.035], null, () => { for (let i = 0; i < 5; i++) k.tube([[-0.03 + i * 0.013, 0, 0.01 * (i % 2)], [-0.045 + i * 0.02, 0.12, 0.008 * (i % 3)]], 0.0095, { straight: true, steps: 2, seg: 7, kind: 'paint', color: mix('leather', 'straw', 0.45), snow: 0 }); k.cyl(0.03, 0.036, 0.06, { at: [0, 0.03, 0], seg: 11, open: true, kind: 'straw', color: 'strawDark', snow: 0 }); }); // prettier-ignore
  },
  honey(k) {
    const m = k.d === 2 ? 1 : 2;
    for (let y = 0; y < 3; y += m) for (let i = 0; i < 9 - y; i += m) k.at([(i - (8 - y) / 2) * 0.06, y * 0.04, -0.03 + 0.012 * y], null, () => { prism(k, 0.019, 0.034, k.d === 2 ? 9 : 5, { kind: 'skin', color: mix('amber', 'ember', 0.25 * (i % 3)), rough: 0.15, glow: 0.05 }); if (k.d === 2) k.cyl(0.0195, 0.0195, 0.006, { at: [0, 0.036, 0], seg: 9, kind: 'metal', color: 'gold', snow: 0 }); }); // prettier-ignore
    if (k.d === 2)
      for (let i = 0; i < 4; i++)
        k.at([-0.2 + i * 0.13, 0, 0.045], null, () =>
          k.lathe(
            [
              [0.012, 0],
              [0.018, 0.012],
              [0.017, 0.026],
              [0, 0.034],
            ],
            { seg: 9, kind: 'paint', color: 'amber', rough: 0.5, snow: 0 },
          ),
        ); // candles of wax // prettier-ignore
  },
  flowers(k, R) {
    const tones = ['wine', 'amber', 'felt', 'signal', 0x8a5fb0, 0xf2a6bd];
    for (let i = 0; i < 6; i++)
      k.at([(i - 2.5) * 0.105, 0, i % 2 ? 0.025 : -0.02], null, () => {
        k.lathe([[0.02, 0], [0.028, 0.05], [0.025, 0.05]], { seg: k.d === 2 ? 11 : 10, kind: 'metal', color: 'steel', snow: 0 }); // prettier-ignore
        const n = k.d === 2 ? 9 : 4;
        for (let j = 0; j < n; j++) {
          const a = j * 2.4,
            r = 0.03 * Math.sqrt(j / n) + 0.004;
          bead(k, k.d === 2 ? 0.0132 : 0.019, {
            at: [sin(a) * r, 0.075 + 0.016 * R() - r * 0.3, cos(a) * r],
            kind: 'paint',
            color: tones[(i + (j % 4 === 0)) % tones.length],
            snow: 0,
          });
        }
        bead(k, 0.03, { at: [0, 0.056, 0], scale: [1, 0.6, 1], kind: 'leaf', color: 'pineLight', snow: 0 });
      });
  },
  greens(k, R) {
    const kinds = [['ember', 1.15, 0.8], ['pineLight', 1, 0.9], ['signal', 0.72, 0.9], ['amber', 0.8, 1], ['reed', 0.9, 0.9]]; // prettier-ignore
    for (let i = 0; i < 5; i++)
      k.at([(i - 2) * 0.125, 0, 0.004], [-0.16, 0, 0], () => {
        crate(k, { w: 0.115, h: 0.04, d: 0.13 });
        const [c, s, f] = kinds[i],
          n = k.d === 2 ? 9 : 3;
        for (let j = 0; j < n; j++) (k.d === 2 ? k.ball.bind(k) : (r, o) => bead(k, r, o))(0.017 * s * (k.d === 2 ? 1 : 1.7), { at: [((j % 3) - 1) * 0.034, 0.042 + 0.004 * R(), (floor(j / 3) - (k.d === 2 ? 1 : 0)) * 0.036], scale: [1, f, 1], sub: 1, kind: 'paint', color: mix(c, 'canvas', 0.12 * R()), rough: 0.5, snow: 0 }); // prettier-ignore
      });
  },
  pots(k, R) {
    for (let i = 0; i < 9; i++) {
      const s = 0.7 + 0.5 * R(),
        c = [mix('turquoise', 'canvas', 0.3), 'plaster', mix('riverBlue', 'canvas', 0.2), 'sandstone'][i % 4];
      if (k.d === 1 && i % 2) continue;
      k.lathe([[0.012 * s, 0], [0.026 * s, 0.018 * s], [0.024 * s, 0.038 * s], [0.013 * s, 0.05 * s], [0.016 * s, 0.06 * s]], { at: [(i - 4) * 0.066, 0, i % 2 ? 0.035 : -0.028], seg: k.d === 2 ? 13 : 10, kind: 'skin', color: c, rough: 0.24, snow: 0 }); // prettier-ignore
    }
  },
  mittens(k) {
    const tones = ['signal', 'riverBlue', 'amber', 'pineLight', 'felt', 'wine'];
    for (let i = 0; i < 6; i++) k.at([((i % 3) - 1) * 0.2 + (i < 3 ? 0 : 0.06), 0.008, i < 3 ? 0.035 : -0.035], [PI / 2, 0, 0.4 * sin(i * 3)], () => { for (const s of k.d === 2 ? [-1, 1] : [1]) k.at([s * 0.018, 0, 0], [0, 0, s * 0.12], () => mittenShape(k, tones[i % 6], s, 1.15)); }); // prettier-ignore
    // a line with more of them, over the counter
    if (k.d === 2) {
      k.tube([[-0.31, 0.26, 0.02], [0, 0.245, 0.02], [0.31, 0.26, 0.02]], 0.0016, { steps: 8, seg: 4, kind: 'straw', color: 'straw', snow: 0 }); // prettier-ignore
      for (let i = 0; i < 8; i++)
        k.at([-0.27 + i * 0.077, 0.217 - 0.006 * sin((i / 7) * PI), 0.02], [0, 0, PI + 0.1 * sin(i * 5)], () =>
          mittenShape(k, tones[(i * 5 + 1) % 6], i % 2 ? 1 : -1),
        );
    }
  },
  books(k, R) {
    const n = k.d === 2 ? 26 : 8;
    for (let i = 0; i < n; i++) {
      const h = 0.05 + 0.022 * R();
      k.box((0.56 / n) * 0.9, h, 0.044, {
        at: [((i + 0.5) / n - 0.5) * 0.56, h / 2, -0.035],
        rot: [0, 0, R() < 0.12 ? 0.18 : 0],
        kind: 'cloth',
        color: ['barn', 'riverBlue', 'pine', 'amber', 'turquoise', 'canvasDark', 'wine'][floor(R() * 7)],
        bevel: 0,
        snow: 0,
      });
    }
    for (let i = 0; i < 5; i++) k.at([(i - 2) * 0.115, 0, 0.035], [0, (R() - 0.5) * 0.7, 0], () => { for (let j = 0; j < 1 + ((i * 3) % (k.d === 2 ? 4 : 2)); j++) k.box(0.062, 0.012, 0.046, { at: [0, 0.006 + j * 0.0125, 0], rot: [0, 0.2 * sin(i + j * 2), 0], kind: 'cloth', color: ['signal', 'turquoise', 'canvas', 'denim'][(i + j) % 4], bevel: 0, snow: 0 }); }); // prettier-ignore
  },
  toys(k) {
    for (let i = 0; i < 5; i++)
      k.at([(i - 2) * 0.12, 0, i % 2 ? 0.03 : -0.015], [0, 0.5 * sin(i * 4), 0], () => {
        const c = {
          kind: 'lacquer',
          color: ['signal', 'riverBlue', 'amber', 'pineLight', 'felt'][i],
          snow: 0,
          bevel: k.d === 2 ? 0.003 : 0,
        };
        if (i % 2) {
          // a horse on wheels
          k.box(0.052, 0.022, 0.02, { at: [0, 0.042, 0], ...c });
          k.box(0.014, 0.034, 0.016, { at: [0.024, 0.06, 0], rot: [0, 0, -0.35], ...c });
          k.box(0.026, 0.013, 0.014, { at: [0.035, 0.074, 0], rot: [0, 0, -0.3], ...c });
          for (const x of [-0.018, 0.018]) k.box(0.008, 0.03, 0.018, { at: [x, 0.02, 0], ...c });
          if (k.d === 2) for (const x of [-0.02, 0.02]) for (const s of [-1, 1]) k.cyl(0.0085, 0.0085, 0.005, { at: [x, 0.0085, s * 0.013], rot: [PI / 2, 0, 0], seg: 9, kind: 'lacquer', color: 'ink', snow: 0 }); // prettier-ignore
        } else {
          for (let j = 0; j < (k.d === 2 ? 3 : 2); j++)
            k.box(0.03 - j * 0.004, 0.024, 0.03 - j * 0.004, {
              at: [0, 0.012 + j * 0.0245, 0],
              rot: [0, 0.4 * j, 0],
              ...c,
              color: ['amber', 'signal', 'turquoise', 'felt'][(i + j) % 4],
            });
        }
      });
  },
};
function mittenShape(k, color, s = 1, q = 1) {
  const wool = { kind: 'wool', color, snow: 0 };
  k.ball(0.0165 * q, { at: [0, 0.006 * q, 0], scale: [0.85, 1.32, 0.5], sub: 1, ...wool });
  if (k.d === 2) {
    k.ball(0.0078 * q, { at: [s * 0.0165 * q, -0.001, 0], scale: [0.75, 1.35, 0.75], rot: [0, 0, -s * 0.6], sub: 1, ...wool });
    k.cyl(0.0112 * q, 0.0118 * q, 0.012 * q, { at: [0, -0.017 * q, 0], scale: [1, 1, 0.62], seg: 9, ...wool, color: 'felt' });
  }
}

// ---- the choir ----------------------------------------------------------------------------------------------------------------
function steps(k) {
  const row = (i) => ({ r: 1.13 + i * 0.125, y: 0.03 + i * 0.075, n: 5 + i });
  const wide = 0.43;
  for (let i = 0; i < 3; i++) {
    const { r, y } = row(i),
      n = k.d === 2 ? 14 : k.d ? 8 : 4,
      at = (u, q) => { const a = PI + (0.5 - u) * 2 * wide * (1 - i * 0.03); return [sin(a) * q, cos(a) * q]; }; // prettier-ignore
    const wood = { kind: 'wood', color: mix('cedarwood', 'walnut', 0.15), snow: 0, exact: true };
    // tread and front
    k.sheet((u, v) => { const [x, z] = at(u, r - 0.062 + 0.125 * v); return [x, Y + y, z]; }, n, 1, wood); // prettier-ignore
    k.sheet((u, v) => { const [x, z] = at(u, r - 0.062); return [x, Y + (i ? row(i - 1).y : 0) + (y - (i ? row(i - 1).y : 0)) * v, z]; }, n, 1, { ...wood, color: i % 2 ? 'cedarwood' : 'barn', kind: 'lacquer' }); // prettier-ignore
    for (let j = 0; j < row(i).n; j++) {
      const u = (j + 0.5) / row(i).n,
        [x, z] = at(u, r),
        s = 4000 + i * 10 + j,
        h = Math.atan2(-x, -z - 0.86) * 0.7,
        rank = (i + j) % 4 === 1 && i < 2 ? 0.75 : (i * 3 + j) % 3 && i < 2 ? 0.5 : 0;
      // everyone in the same blue, and nobody the same
      guest(k, { at: [x, y, z], h, seed: s, as: 'plain', top: 'apron', topColor: 'riverBlue', trim: 'amber', legColor: 'riverBlue', footColor: 'ink', hat: '', scarf: 'amber', move: choir, t: 0.6 * j + i, o: { seed: ((s * 7) % 10) / 10 }, rank, scale: i === 0 ? 0.78 : 1, ...(s % 6 === 3 ? { locks: 'bald', beard: '', carry: join(songbook, headscarf('felt')) } : s % 7 === 5 ? { locks: 'bald', beard: 'full', carry: join(songbook, turban('felt')) } : { carry: songbook }) }); // prettier-ignore
      if (k.d === 1 && rank < 0.75) k.at([x, Y + y, z], [0, h, 0], () => k.quad(0.07, 0.046, { at: [0, 0.25, 0.075], rot: [-0.75, 0, 0], kind: 'paper', color: 'paper', snow: 0 }), S * (i ? 1 : 0.78)); // prettier-ignore
    }
  }
  // the box the conductor stands on, and a stand for the notes
  slab(k, 0.14, 0.035, 0.11, { at: [0, Y + 0.0175, -0.86], kind: 'wood', color: 'walnut', snow: 0 });
  if (k.d) {
    k.tube([[0, Y, -0.97], [0, Y + 0.13, -0.97]], 0.003, { straight: true, steps: 1, seg: 5, kind: 'metal', color: 'ink', snow: 0 }); // prettier-ignore
    k.box(0.07, 0.045, 0.003, { at: [0, Y + 0.142, -0.965], rot: [-0.9, 0, 0], kind: 'metal', color: 'ink', bevel: 0, snow: 0 });
    k.box(0.06, 0.038, 0.002, { at: [0, Y + 0.145, -0.962], rot: [-0.9, 0, 0], kind: 'paper', color: 'paper', bevel: 0, snow: 0 });
  }
}
const songbook = {
  chest: (k, b) => {
    for (const s of [-1, 1])
      k.box(0.033, 0.044, 0.0035, {
        at: [s * 0.0155, 0.262, 0.104],
        rot: [-0.75, s * 0.3, 0],
        kind: 'paper',
        color: 'paper',
        bevel: 0,
        snow: 0,
        ...b,
      });
  },
};

// ---- the science fair ------------------------------------------------------------------------------------------------------------
function fair(k, ctx) {
  const [x, z, h] = FAIR;
  spot(k, x, z, h, () => {
    const L = 0.8;
    slab(k, L, 0.012, 0.19, { at: [0, TABLE - 0.006, 0], kind: 'wood', color: 'board', snow: 0 });
    cells(k, k.d === 2 ? 10 : 5, 1, (u, v) => [(u - 0.5) * L, 0.05 + v * (TABLE - 0.052), 0.097], (j) => (j % 2 ? 'felt' : 'turquoise')); // prettier-ignore
    for (const s of [-1, 1])
      k.box(0.014, TABLE, 0.16, { at: [s * (L / 2 - 0.05), TABLE / 2 - 0.01, 0], kind: 'wood', color: 'weathered', bevel: 0, snow: 0 });
    if (k.d) k.quad(L * 0.74, 0.062, { at: [0, 0.127, 0.101], ink: ctx.ink.region('fair'), kind: 'paper', color: 'felt', snow: 0 });
    k.at([-0.17, TABLE, 0], null, () => volcano(k));
    if (!k.d) return;
    // boards that stand by themselves
    for (const [q, ink] of [
      [-0.17, 'poster'],
      [0.2, null],
    ])
      // prettier-ignore
      k.at([q, TABLE, -0.066], null, () => {
        k.quad(0.17, 0.12, { at: [0, 0.062, 0], ink: ink ? ctx.ink.region(ink) : undefined, kind: 'paper', color: ink ? 'paper' : mix('night', 'riverBlue', 0.4), snow: 0 });
        for (const s of [-1, 1]) k.box(0.06, 0.12, 0.003, { at: [s * 0.109, 0.062, 0.02], rot: [0, -s * 0.75, 0], kind: 'paper', color: ink ? 'amber' : 'riverBlue', bevel: 0, snow: 0 });
        k.box(0.17, 0.12, 0.003, { at: [0, 0.062, -0.0022], kind: 'paper', color: 'canvasDark', bevel: 0, snow: 0 });
      });
    // a potato that runs a clock
    k.at([0.02, TABLE, 0.045], null, () => {
      k.ball(0.014, { at: [-0.02, 0.009, 0], scale: [1.5, 0.9, 1], sub: 1, kind: 'paint', color: 'path', snow: 0 });
      k.box(0.034, 0.022, 0.012, { at: [0.022, 0.011, 0], kind: 'lacquer', color: 'signal', snow: 0 });
      k.box(0.026, 0.012, 0.002, { at: [0.022, 0.012, 0.0068], kind: 'neon', color: 'neonGreen', bevel: 0, snow: 0 });
      if (k.d === 2) k.tube([[-0.018, 0.02, 0], [0.0, 0.035, 0.004], [0.012, 0.018, 0]], 0.001, { steps: 6, seg: 3, kind: 'paint', color: 'signal', snow: 0 }); // prettier-ignore
    });
    k.at([0.33, TABLE, 0.02], null, () => { stool(k, { y: 0.02, r: 0.03 }); k.ball(0.02, { at: [0, 0.04, 0], sub: 2, kind: 'skin', color: 'riverBlue', rough: 0.3, tint: (x, y, z) => (sin(x * 190 + 1) * cos(z * 170) + sin(y * 160) > 0.35 ? 'pineLight' : 'riverBlue'), snow: 0 }); }); // prettier-ignore
  });
}
function volcano(k) {
  const n = k.d === 2 ? 20 : 9,
    m = k.d === 2 ? 7 : 3,
    shape = (u, v) => {
      const a = u * TAU,
        r = 0.075 * (1 - v) ** 1.25 + 0.014,
        lump = 1 + 0.16 * sin(a * 3 + v * 5) + 0.08 * sin(a * 7 + 2);
      return [sin(a) * r * lump, 0.118 * v ** 0.9, cos(a) * r * lump];
    };
  k.sheet(shape, n, m, { exact: true, kind: 'paper', snow: 0, tint: (x, y, z) => (y > 0.1 ? 'signal' : y > 0.045 + 0.02 * sin(Math.atan2(x, z) * 5) && sin(Math.atan2(x, z) * 4 + 1) > 0.45 ? 'ember' : y < 0.03 ? mix('pineLight', 'moss', 0.4) : mix('redrock', 'soil', 0.4)) }); // prettier-ignore
  k.at([0, 0.112, 0], null, () => disc(k, 0.0135, 9, { kind: 'flame', color: 'ember' }));
  if (k.d === 2) for (let i = 0; i < 6; i++) k.at([sin(i * 1.05 + 0.4) * 0.082, 0, cos(i * 1.05 + 0.4) * 0.082], null, () => k.lathe([[0.009, 0], [0, 0.024]], { seg: 6, kind: 'leaf', color: 'pine', snow: 0 })); // prettier-ignore
}
/** Balls on wires that go round a lamp. */
function planets(k) {
  k.ball(0.0095, { sub: 1, kind: 'flame', color: 'amber', snow: 0 });
  for (const [i, r, s, c] of [
    [0, 0.019, 0.0034, 'steel'],
    [2.1, 0.028, 0.005, 'amber'],
    [4.2, 0.037, 0.0052, 'riverBlue'],
    [5.4, 0.045, 0.0042, 'signal'],
  ]) {
    // prettier-ignore
    k.tube([[0, 0, 0], [sin(i) * r, 0.002, cos(i) * r]], 0.0007, { straight: true, steps: 1, seg: 3, kind: 'metal', color: 'silver', snow: 0 }); // prettier-ignore
    k.ball(s, { at: [sin(i) * r, 0.002, cos(i) * r], sub: 1, kind: 'skin', color: c, snow: 0 });
  }
}

// ---- found -------------------------------------------------------------------------------------------------------------------------------
function post(k, ctx) {
  k.box(0.022, 0.185, 0.022, { at: [POST.x, Y + 0.0925, POST.z], kind: 'wood', color: 'aspen', bevel: 0.003, snow: 0 });
  if (!k.d) return;
  k.box(0.05, 0.012, 0.05, { at: [POST.x, Y + 0.006, POST.z], kind: 'wood', color: 'walnut', bevel: 0.002, snow: 0 });
  k.at([POST.x, Y + 0.132, POST.z + 0.0125], [0, 0, -0.06], () =>
    k.quad(0.06, 0.036, { ink: ctx.ink.region('found'), kind: 'paper', color: 'paper', snow: 0 }),
  );
}
/** Red, with a white cuff, and a thumb. Pivot at the top of the post. */
function mitten(k) {
  k.at([0, 0.012, 0], null, () => {
    const wool = { kind: 'wool', color: 'signal', snow: 0 };
    k.ball(0.019, { at: [0, 0.022, 0], scale: [0.85, 1.3, 0.55], sub: 2, ...wool });
    k.ball(0.009, { at: [0.0185, 0.012, 0], scale: [0.75, 1.4, 0.75], rot: [0, 0, -0.65], sub: 2, ...wool });
    k.cyl(0.0125, 0.0138, 0.015, { at: [0, -0.005, 0], scale: [1, 1, 0.66], seg: 14, kind: 'wool', color: 'felt', snow: 0 });
  });
}
