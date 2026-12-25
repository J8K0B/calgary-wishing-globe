// Breakfast on the Stampede grounds: a chuckwagon turned kitchen, a griddle with a dozen pancakes, a cook in a white hat, and a line of people with plates.
// The wagon, the griddle and the bales are the piece's one mesh. The people, the pancakes, their plates and the cook's tools are a second one (Puppets with a Cast).
//
// The cook has always something to do: he pours, flips, and tosses what is done to whoever has the emptiest plate.
//   h.api.toss()        all twelve go up at once (a touch on the griddle). While they are in the air they sink like snowflakes, and a shake of the globe steers
//                       every one of them home: onto plates, onto hats, and one onto the horse. That is the secret 'pancakes'. Without a shake the cook shrugs
import { Matrix4, Sphere, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { TAU, clamp, damp, lerp, rng, smoothstep } from '../../core/random.js';
import { Puppets, onBone } from './lib/puppets.js';
import { groundOf, place3, turn3 } from './lib/parts.js';
import { Cast } from './lib/cast.js';
import { peg } from './lib/bystanders.js';
import {
  APRON,
  BALES,
  CAKE,
  GRIDDLE,
  PIPE,
  POT,
  REACH,
  SLOTS,
  bubble,
  griddle,
  jug,
  pancake,
  plate,
  regions,
  spatula,
  stream,
  wagon,
  yard,
} from './breakfast.js';

const { sin, cos, PI, max, min, abs, atan2, asin, hypot, floor } = Math,
  SEAT = 0.095,
  on = (i, along) => {
    // somebody who sits on bale i, so far from its middle
    const [x, z, turn, up] = BALES[i];
    return { x: x + cos(turn) * along + sin(turn) * 0.012, z: z - sin(turn) * along + cos(turn) * 0.012, h: turn, seat: SEAT + up };
  };
const COOK = 0,
  HOLD = [1, 2, 3, 4, 5, 6, 7]; //  who has a plate
const WHO = [
  {
    x: 0,
    z: 0.216,
    h: 0,
    seed: 1912,
    as: 'western',
    hat: 'cowboy',
    hatColor: 'felt',
    top: 'shirt',
    topColor: 'denim',
    legColor: 'ink',
    beard: 'moustache',
    scarf: 'signal',
    fine: true,
  },
  { x: 0.385, z: 0.46, h: -1.42, seed: 24, as: 'western', hatColor: 'leather', topColor: 'canvasDark' },
  { x: 0.545, z: 0.56, h: -1.75, seed: 63, as: 'winter', hat: 'toque', hatColor: 'amber', topColor: 'pineLight' },
  { x: 0.67, z: 0.485, h: -1.4, seed: 8, as: 'winter', hat: 'toque', scale: 0.68 },
  { x: 0.8, z: 0.59, h: -1.8, seed: 45, as: 'fan' },
  { ...on(0, -0.056), seed: 31, as: 'winter' },
  { ...on(0, 0.058), seed: 52, as: 'western', topColor: 'ember' },
  { ...on(2, 0.02), seed: 17, as: 'winter', hat: 'toque', scale: 0.7 },
];
const CAKES = 24,
  BUBBLES = 9,
  FIRST = 0, //                  bones: the people first
  P = Cast.count(WHO.length),
  B = { plate: P, cake: P + 7, bubble: P + 7 + CAKES, spatula: P + 7 + CAKES + BUBBLES, jug: 0, stream: 0, all: 0 };
B.jug = B.spatula + 1;
B.stream = B.spatula + 2;
B.all = B.spatula + 3;

const AIR = 3.4, //             seconds they stay up
  RISE = 0.5,
  HOT = GRIDDLE.y + CAKE.t + 0.0006,
  LAYER = CAKE.t * 1.94;
/** Behind the griddle. o.look: how far the head turns and nods; o.lean; o.shrug, o.gape: 0..1 */
function cooking(b, t, { look = 0, nod = 0.3, lean = 0, shrug = 0, gape = 0 } = {}) {
  b.chest.y = 0.0012 * sin(t * 1.7) + 0.009 * shrug;
  b.chest.rx = 0.06 + lean;
  b.hips.x = 0.003 * sin(t * 0.9);
  b.head.ry = look;
  b.head.rx = lerp(nod, -0.55, gape) - 0.1 * shrug;
  b.head.rz = 0.24 * shrug;
  for (const s of [-1, 1]) {
    const a = s > 0 ? b.armL : b.armR,
      f = s > 0 ? b.foreL : b.foreR;
    a.rz = s * lerp(0.2, 0.42, shrug);
    a.rx = lerp(-0.35, -0.3, shrug);
    f.rx = lerp(-0.9, -1.25, shrug);
    f.rz = s * 1.0 * shrug;
  }
}
const fork = (k, b) =>
  k.d && k.box(0.0035, 0.0035, 0.05, { at: [-0.066, 0.176, 0.02], bevel: 0, kind: 'metal', color: 'silver', snow: 0, ...b });

export default {
  id: 'breakfast',
  anchor: 'breakfast',
  lod: [2.6, 11],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      ink = regions(ctx);
    wagon(k, ink, ground);
    griddle(k, ground);
    yard(k, ink, ground);
    if (!k.d) for (const { x, z, h: turn, seat, seed, as, scale, fine, ...look } of WHO) peg(k, { at: [x, ground(x, z), z], h: turn, seed, as, scale, move: seat ? 'sit' : 'stand', o: { h: seat && seat / (scale ?? 1) }, ...look }); // prettier-ignore
  },

  setup(ctx, h) {
    const ground = groundOf(ctx, h),
      world = (p, out = new Vector3()) => h.world(p, out);
    regions(ctx);
    const cast = new Cast(() => p, FIRST, WHO.map(({ x, z, h: _, seat, ...who }, i) => ({ ...who, carry: i ? { foreR: fork } : APRON }))); // prettier-ignore
    const p = new Puppets(ctx, {
      name: 'breakfast:life',
      bones: B.all,
      sphere: new Sphere(world([0.05, 0.4, 0.4]), 1.35),
      build(k) {
        cast.build(k);
        if (!k.d) return; // from the desk nobody counts pancakes
        for (let i = 0; i < 7; i++) onBone(k, B.plate + i, () => plate(k));
        for (let i = 0; i < CAKES; i++) onBone(k, B.cake + i, () => pancake(k, i));
        for (let i = 0; i < BUBBLES; i++) onBone(k, B.bubble + i, () => bubble(k));
        onBone(k, B.spatula, () => spatula(k));
        onBone(k, B.jug, () => jug(k));
        onBone(k, B.stream, () => stream(k));
      },
    });
    const M = new Matrix4(),
      L = new Matrix4(),
      v = new Vector3(),
      w = new Vector3(),
      /** Put a bone somewhere, in the frame of the piece. */
      set = (bone, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => {
        compose(place3(x, y, z), turn3(rx, ry, rz), s, L);
        p.move(bone, M.multiplyMatrices(h.matrix, L));
      },
      dice = rng('breakfast'),
      back = h.matrix.clone().invert(),
      snd = (name, at, o) => ctx.audio.play(name, { at: world(at, w).toArray(), ...o });

    // ---- the pancakes --------------------------------------------------------------------------------------------------------------------
    // where: 'none' | 'slot' (on the griddle) | 'fly' (from one place to another) | 'up' (all of them) | 'plate' | 'hat' | 'horse' | 'snow'
    const cakes = Array.from({ length: CAKES }, (_, i) => ({ i, where: 'none', slot: -1, age: 0, brown: false, size: 1, x: 0, y: 0, z: 0, rx: 0, ry: dice() * TAU, rz: 0, vx: 0, vy: 0, vz: 0, t: 0, of: 0, layer: 0 })); // prettier-ignore
    const places = SLOTS.map(() => null),
      plates = HOLD.map((who) => ({ who, load: [], bite: 9 + dice() * 20, dip: 0, glad: 0, at: new Vector3() }));
    const spare = () => cakes.find((c) => c.where === 'none');
    function lay(c, slot) {
      c.where = 'slot';
      c.slot = slot;
      places[slot] = c;
      [c.x, c.z] = SLOTS[slot];
      c.y = HOT;
      c.rz = 0;
      c.rx = c.brown ? PI : 0;
      c.size = 1;
    }
    SLOTS.forEach((_, i) => {
      const c = cakes[i];
      c.brown = [0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0][i] === 1;
      lay(c, i);
      c.age = 6 + dice() * 34;
    });
    // a few have been served before the visitor came
    [
      [0, 1],
      [2, 1],
      [4, 2],
      [5, 1],
      [6, 1],
    ].forEach(([q, n]) => {
      // prettier-ignore
      for (let j = 0; j < n; j++) {
        const c = spare();
        Object.assign(c, { where: 'plate', of: q, layer: plates[q].load.length, brown: true, size: 1 });
        plates[q].load.push(c);
      }
    });
    /** Off to somewhere: `end` says where it lands, afterwards it belongs there. */
    function fly(c, { long, high, turns = 0, end, done }) {
      if (c.where === 'slot') places[c.slot] = null;
      Object.assign(c, { where: 'fly', t: 0, long, high, turns, end, done, fx: c.x, fy: c.y, fz: c.z, frx: c.rx });
    }

    // ---- the cook ------------------------------------------------------------------------------------------------------------------------------
    const cook = {
      x: 0,
      lean: 0,
      look: 0,
      nod: 0.3,
      shrug: 0,
      gape: 0,
      joy: 0,
      task: null,
      rest: 1.5,
      hand: [-0.07, 0.24, 0.32],
      tip: [-0.03, HOT + 0.03, 0.36],
      pour: 0,
      off: 0,
    };
    const NEEDS = { pour: 2.5, flip: 1.3, serve: 1.45 };
    function nextTask() {
      const empty = places.findIndex((c) => !c);
      if (empty >= 0 && spare()) return { kind: 'pour', slot: empty };
      let best = null;
      for (const c of places) if (c && !c.brown && c.age > 24 && (!best || c.age > best.age)) best = c;
      if (best) return { kind: 'flip', slot: best.slot };
      const hungry = plates.reduce((a, b) => (b.load.length < a.load.length ? b : a));
      if (hungry.load.length > 2) return null;
      for (const c of places) if (c?.brown && c.age > 20 && (!best || c.age > best.age)) best = c;
      return best && { kind: 'serve', slot: best.slot, to: plates.indexOf(hungry) };
    }
    /** The place on plate q where the next one lies, in the frame of the piece. */
    const onPlate = (q, layer, out) =>
      out
        .copy(plates[q].at)
        .applyMatrix4(back)
        .add(v.set(0, 0.0055 + LAYER * (layer + 0.5), 0));
    const near3 = new Vector3();
    function work(dt, t) {
      const c = cook;
      let bx = c.x,
        tx = 0,
        tz = 0,
        tipY = HOT + 0.024 + 0.006 * sin(t * 1.3),
        pitch = 0;
      const idle = air || c.shrug > 0.05 || c.joy > 0;
      if (!c.task && !idle && (c.rest -= dt) < 0) {
        c.task = nextTask();
        c.rest = 1.1 + dice() * 2.6;
        if (c.task) c.task.t = 0;
      }
      const k = c.task;
      c.pour = damp(c.pour, k?.kind === 'pour' ? 1 : 0, 5, dt);
      p.hide(B.stream);
      if (k && idle && k.t < 0.4 * NEEDS[k.kind])
        c.task = null; // interrupted
      else if (k) {
        const was = k.t / NEEDS[k.kind];
        k.t += dt * (ctx.calm ? 0.75 : 1);
        const u = min(1, k.t / NEEDS[k.kind]),
          [sx, sz] = SLOTS[k.slot],
          at = (q) => was < q && u >= q;
        bx = clamp(sx * 0.82 + (k.kind === 'pour' ? -0.055 : 0.035), -0.16, 0.17);
        if (k.kind === 'pour') {
          const run = smoothstep(0.3, 0.36, u) * (1 - smoothstep(0.76, 0.82, u));
          if (at(0.32)) {
            const n = spare();
            if (n) {
              n.brown = false;
              n.age = 0;
              lay(n, k.slot);
              n.size = 0.02;
              n.ry = dice() * TAU;
              k.cake = n;
            }
          }
          if (k.cake) k.cake.size = lerp(0.12, 1, smoothstep(0.34, 0.92, u) ** 0.6);
          k.run = run;
        } else {
          const cake = places[k.slot];
          const under = smoothstep(0.16, 0.36, u) * (1 - smoothstep(0.5, 0.74, u)),
            flick = smoothstep(0.38, 0.47, u) * (1 - smoothstep(0.5, 0.68, u));
          tx = lerp(bx - 0.03, sx, under);
          tz = lerp(0.36, sz - 0.012, under);
          tipY = lerp(tipY, HOT + 0.001, smoothstep(0.1, 0.3, u) * (1 - smoothstep(0.55, 0.8, u))) + 0.05 * flick;
          pitch = -0.42 * flick;
          c.off = under;
          if (at(0.44) && cake) {
            snd('flapjack', [sx, HOT, sz], { gain: 0.35, rate: 0.95 + dice() * 0.15 });
            if (k.kind === 'flip')
              fly(cake, { long: 0.62, high: 0.2 + dice() * 0.12, turns: 1.5, end: { slot: k.slot }, done: () => ((cake.brown = true), (cake.age = 0)) }); // prettier-ignore
            else fly(cake, { long: 0.85, high: 0.2, turns: 1, end: { plate: k.to }, done: () => (plates[k.to].glad = 1.6) });
          }
        }
        if (u >= 1) c.task = null;
      }
      // he goes where the work is, a step to the left, a step to the right
      c.x = damp(c.x, idle && !air ? c.x : bx, 4.5, dt);
      const busy = !!c.task && !idle;
      if (!busy) {
        tx = c.x - 0.045 + 0.02 * sin(t * 0.7);
        tz = 0.372 + 0.012 * sin(t * 0.53);
      }
      const ease = 1 - Math.exp(-(busy ? 16 : 6) * dt);
      c.tip[0] += (tx - c.tip[0]) * ease;
      c.tip[1] += (tipY - c.tip[1]) * ease;
      c.tip[2] += (tz - c.tip[2]) * ease;
      const focus = busy ? SLOTS[k.slot] : [c.tip[0], c.tip[2]];
      c.look = damp(c.look, idle ? 0 : clamp(atan2(focus[0] - c.x, focus[1] - 0.2) * 0.9, -0.7, 0.7), 5, dt);
      c.lean = damp(c.lean, busy ? 0.12 + max(0, focus[1] - 0.42) * 1.8 : 0.03, 5, dt);
      c.gape = damp(c.gape, air ? 1 : 0, 5, dt);
      c.shrugs = max(0, (c.shrugs ?? 0) - dt);
      c.shrug = damp(c.shrug, c.shrugs > 0.35 ? 1 : 0, 7, dt);
      c.joy = max(0, c.joy - dt);

      // the hand, from where the blade is
      const s = cast.people[COOK].size,
        dx = c.x - 0.05 - c.tip[0],
        dz = WHO[COOK].z - c.tip[2],
        run = hypot(dx, dz) || 1,
        rise = 0.3 - pitch,
        flat = REACH * cos(rise);
      c.hand[0] = c.tip[0] + (dx / run) * flat;
      c.hand[1] = c.tip[1] + REACH * sin(rise);
      c.hand[2] = c.tip[2] + (dz / run) * flat;
      const g = ground(c.x, WHO[COOK].z),
        free = c.shrug > 0.02 || c.joy > 0;
      const R = free ? null : [(c.hand[0] - c.x) / s, (c.hand[1] - g) / s, (c.hand[2] - WHO[COOK].z) / s];
      // the left hand has the jug: at the hip, or over the griddle
      const slot = k?.kind === 'pour' ? SLOTS[k.slot] : null,
        jx = lerp(0.075, slot ? slot[0] - c.x + 0.004 : 0.02, c.pour),
        jy = lerp(0.2, 0.355, c.pour),
        jz = lerp(0.055, slot ? min(0.125, slot[1] - WHO[COOK].z - 0.09) : 0.11, c.pour);
      const Lh = free ? null : [jx / s, jy / s, jz / s];
      world([c.x, g, WHO[COOK].z], v);
      const mood = c.joy > 0 ? 'cheer' : cooking;
      cast.put(COOK, { x: v.x, y: v.y, z: v.z, h: h.at.h + WHO[COOK].h, move: mood, t, o: { look: c.look, nod: c.nod, lean: c.lean, shrug: c.shrug, gape: c.gape }, R, L: Lh }); // prettier-ignore
      if (free) {
        // what he holds goes up with his hands
        const a = cast.point(COOK, 'foreR', [-0.069, 0.178, 0.006], near3).applyMatrix4(back);
        set(B.spatula, a.x, a.y, a.z, -1.05, -0.5, 0);
        const b = cast.point(COOK, 'foreL', [0.069, 0.178, 0.006], near3).applyMatrix4(back);
        set(B.jug, b.x, b.y, b.z, 0, 0.5, 0);
      } else {
        const yaw = atan2(c.tip[0] - c.hand[0], c.tip[2] - c.hand[2]);
        L.makeRotationY(yaw).multiply(M.makeRotationX(asin(clamp((c.hand[1] - c.tip[1]) / REACH, -1, 1)))); // prettier-ignore
        L.setPosition(c.hand[0], c.hand[1], c.hand[2]);
        p.move(B.spatula, M.multiplyMatrices(h.matrix, L));
        const tilt = k?.kind === 'pour' ? (k.run ?? 0) * 0.95 : 0,
          hx = c.x + jx,
          hy = g + jy,
          hz = WHO[COOK].z + jz;
        set(B.jug, hx, hy, hz, tilt, 0, 0);
        if (slot && k.run > 0.02) {
          // the spout is 57 thousandths in front of the hand, and goes down as the jug tips
          const lz = hz + 0.026 + 0.031 * cos(tilt) - 0.012 * sin(tilt),
            ly = hy - 0.022 - 0.031 * sin(tilt) + 0.034 * cos(tilt);
          L.makeScale(1, max(0.01, ly - HOT), max(0.012, slot[1] - lz)).setPosition(hx, ly, lz);
          p.move(B.stream, M.multiplyMatrices(h.matrix, L));
        }
      }
    }

    // ---- everybody with a plate -------------------------------------------------------------------------------------------------------------------
    function eat(dt, t) {
      plates.forEach((q, i) => {
        const who = WHO[q.who],
          s = cast.people[q.who].size,
          seat = who.seat ? who.seat / s : 0,
          low = seat ? seat - 0.165 : 0,
          dy = 0.004 * sin(t * 0.8 + i * 2) - 0.02 * q.dip;
        q.dip = damp(q.dip, 0, 9, dt);
        q.glad = max(0, q.glad - dt);
        q.hope = damp(q.hope ?? 0, air ? 1 : 0, 4, dt);
        world([who.x, ground(who.x, who.z), who.z], v);
        const bob = q.glad > 0 && !seat ? 0.02 * abs(sin(t * 9 + i)) * min(1, q.glad) : 0,
          up = q.hope * 0.05;
        const gx = v.x,
          gy = v.y + bob,
          gz = v.z;
        cast.put(q.who, {
          x: gx,
          y: gy,
          z: gz,
          h: h.at.h + who.h,
          move: hungry,
          t: t + i * 5,
          o: { h: seat, look: q.hope, chew: q.load.length ? 1 : 0, glad: min(1, q.glad) },
          L: [0.052, 0.213 + low + dy + up, 0.094],
        });
        // the plate lies on the hand, level
        const a = h.at.h + who.h,
          px = 0.03 * s,
          pz = 0.122 * s;
        q.at.set(gx + cos(a) * px + sin(a) * pz, gy + (0.222 + low + dy + up) * s, gz - sin(a) * px + cos(a) * pz);
        compose(place3(q.at.x, q.at.y, q.at.z), turn3(0.03 * sin(t + i), a, 0.03 * cos(t * 0.8 + i * 3)), 1, L);
        p.move(B.plate + i, L);
        // a plate is empty some time
        if (q.load.length && !air && (q.bite -= dt) < 0) {
          q.bite = 16 + dice() * 22;
          q.eaten = q.load.at(-1);
        }
        if (q.eaten) {
          q.eaten.size -= dt * 0.16;
          if (q.eaten.size < 0.3) {
            q.eaten.where = 'none';
            q.load = q.load.filter((c) => c !== q.eaten);
            q.eaten = null;
          }
        }
      });
    }

    // ---- all twelve at once ---------------------------------------------------------------------------------------------------------------------------
    let air = null,
      tries = 0;
    function toss() {
      if (air) return false;
      for (let i = 0; i < places.length; i++)
        if (!places[i]) {
          const c = spare() ?? plates.find((q) => q.load.length)?.load.pop();
          if (!c) continue;
          c.brown = true;
          lay(c, i);
        }
      for (const c of cakes) if (c.where === 'fly') Object.assign(c, { where: 'none' });
      cook.task = null;
      air = { t: 0, all: places.filter(Boolean), caught: 0, landed: 0 };
      air.all.forEach((c, i) => {
        c.where = 'up';
        c.t = -0.018 * i;
        c.hx = c.x;
        c.hz = c.z;
        c.high = 0.42 + 0.3 * dice();
        c.away = [(c.x - GRIDDLE.x) * 0.45 + dice.range(-0.05, 0.05), (c.z - GRIDDLE.z) * 0.6 + 0.05 + dice.range(-0.05, 0.06)];
        c.spin = dice.range(1.5, 3.4) * dice.sign();
        c.side = dice() * TAU;
        c.frx = c.rx;
      });
      places.fill(null);
      snd('whoosh', [GRIDDLE.x, HOT, GRIDDLE.z], { gain: 0.35, rate: 1.3, caption: 'A dozen pancakes go up' });
      for (let i = 0; i < 4; i++) snd('flapjack', [GRIDDLE.x, HOT, GRIDDLE.z], { gain: 0.35, rate: 0.9 + 0.12 * i, delay: 0.05 * i });
      ctx.vapour.puff({ at: world([GRIDDLE.x, HOT + 0.05, GRIDDLE.z]).toArray(), count: 8, size: 0.05, spread: 0.16, color: 'canvas', seconds: 1.3, opacity: 0.45 }); // prettier-ignore
      return true;
    }
    /** Somebody shook the globe while they were up there: now each of them knows where it belongs. */
    function catchAll() {
      air.caught = 0.001;
      const goals = [...HOLD.map((_, i) => ({ plate: i })), { hat: COOK }, { hat: 1 }, { hat: 6 }, { hat: 2 }, { horse: true }];
      // whoever is near takes it
      const left = [...goals];
      air.all.forEach((c, i) => {
        const at = goals.length - 1 === i ? left.length - 1 : floor(dice() * left.length),
          goal = left.splice(min(at, left.length - 1), 1)[0] ?? { plate: 0 };
        Object.assign(c, { where: 'home', goal, t: 0, long: 1.05 + 0.13 * i, fx: c.x, fy: c.y, fz: c.z, frx: c.rx, frz: c.rz });
      });
      for (const q of plates) q.load.splice(1).forEach((c) => (c.where = 'none')); // room for one more
      plates.forEach((q) => (q.next = q.load.length));
      ctx.audio.play('whoosh', { at: h.world([0, 0.5, 0.4], w).toArray(), gain: 0.3, rate: 0.8 });
    }
    const goalAt = (goal, out) => {
      if (goal.plate != null) return onPlate(goal.plate, plates[goal.plate].next ?? 0, out);
      if (goal.hat != null) return cast.point(goal.hat, 'head', hatTop(goal.hat), out).applyMatrix4(back);
      const { at, present } = ctx.horse;
      if (present && at && (ctx.horse.perch || ctx.systems?.horse))
        return (ctx.horse.perch?.(out) ?? out.set(at[0], at[1] + 0.44, at[2])).applyMatrix4(back);
      return out.set(-0.075, 0.79, -0.23); // no horse today: then the pancake on the roof gets one more
    };
    const hatTop = (i) =>
      cast.people[i].look.hat === 'cowboy' ? [0, 0.4335, 0] : cast.people[i].look.hat ? [0, 0.4315, -0.004] : [0, 0.418, 0];
    function arrive(c) {
      const { goal } = c;
      snd('flapjack', [c.x, c.y, c.z], { gain: 0.42, rate: 0.85 + 0.05 * air.landed });
      if (goal.plate != null) {
        const q = plates[goal.plate];
        Object.assign(c, { where: 'plate', of: goal.plate, layer: q.load.length, size: 1, brown: true });
        q.load.push(c);
        q.dip = 1;
        q.glad = 3.5;
        q.bite = 14 + dice() * 20;
      } else Object.assign(c, { where: goal.hat != null ? 'hat' : 'horse', t: 0, stay: 26 + dice() * 16, flat: true });
      if (goal.horse && ctx.horse.present) ctx.horse.nicker?.();
      if (++air.landed < air.all.length) return;
      air = null;
      cook.joy = 4;
      cook.rest = 5;
      for (const q of plates) q.glad = 4;
      ctx.audio.play('whoop', { at: h.world([0, 0.4, 0.3], w).toArray(), gain: 0.7, caption: 'Every single one lands. Everybody cheers' });
      ctx.audio.play('applause', { at: h.world([0.3, 0.3, 0.5], w).toArray(), gain: 0.45, delay: 0.25 });
      ctx.discover('pancakes');
    }
    /** Nobody shook. Most of them come down where they went up. */
    function fallBack() {
      const free = SLOTS.map((_, i) => i).sort(() => dice() - 0.5);
      air.all.forEach((c, i) => {
        const lost = i % 5 === 3; // two or three miss
        if (!lost && free.length) {
          const slot = free.pop();
          c.brown = dice() < 0.6;
          c.age = 8 + dice() * 20;
          const { x, z, rz } = c;
          lay(c, slot);
          Object.assign(c, { x: lerp(c.x, x, 0.35), z: clamp(lerp(c.z, z, 0.35), 0.33, 0.55), rz: 0.16 * sin(rz * 3), y: HOT + 0.004 + 0.004 * (i % 3), tidy: 1 }); // prettier-ignore
        } else {
          const g = ground(c.x, c.z + 0.12);
          Object.assign(c, { where: 'snow', z: c.z + 0.12, y: g + 0.008, t: 0, rx: 0.12 * sin(i), rz: 0.1 * cos(i * 2) });
          world([c.x, 0, c.z], v);
          ctx.snow.stamp({ x: v.x, z: v.z, r: 0.04, depth: 0.7 });
        }
        snd('flapjack', [c.x, c.y, c.z], { gain: 0.3, rate: 0.7 + 0.05 * (i % 6), delay: 0.05 * i });
      });
      air = null;
      cook.shrugs = 2.4;
      cook.rest = 3;
      tries++;
      ctx.audio.play('pop', {
        at: h.world([0, 0.3, 0.3], w).toArray(),
        gain: 0.1,
        delay: 0.7,
        caption: 'Most of them come down on the griddle. The cook shrugs',
      });
      if (tries === 2) ctx.say?.('They need a little help while they are up there. The globe is in your hands.', { seconds: 6 });
    }

    // ---- where every pancake is just now ---------------------------------------------------------------------------------------------------------------
    const goal3 = new Vector3();
    function flyAll(dt, t) {
      if (air) {
        air.t += dt;
        if (!air.caught && air.t > 0.12 && ctx.shaker.energy > 0.3) catchAll();
        else if (!air.caught && air.t > AIR) fallBack();
      }
      for (const c of cakes) {
        const bone = B.cake + c.i;
        if (c.where === 'none') {
          p.hide(bone);
          continue;
        }
        if (c.where === 'slot') {
          c.age += dt;
          if (c.tidy) {
            // the cook puts them in order again
            const [x, z] = SLOTS[c.slot],
              q = 1 - Math.exp(-(cook.shrugs > 0 ? 0 : 1.6) * dt);
            c.x += (x - c.x) * q;
            c.z += (z - c.z) * q;
            c.y += (HOT - c.y) * q;
            c.rz *= 1 - q;
            if (abs(c.x - x) + abs(c.z - z) < 0.001) c.tidy = 0;
          }
          const puff = c.brown ? 1 : 1 + 0.018 * sin(t * 2.1 + c.i * 1.7) * smoothstep(3, 9, c.age);
          set(bone, c.x, c.y, c.z, c.rx, c.ry, c.rz, c.size * puff);
        } else if (c.where === 'fly') {
          c.t += dt;
          const q = min(1, c.t / c.long);
          if (c.end.slot != null) goal3.set(SLOTS[c.end.slot][0], HOT, SLOTS[c.end.slot][1]);
          else onPlate(c.end.plate, plates[c.end.plate].load.length, goal3);
          c.x = lerp(c.fx, goal3.x, q);
          c.z = lerp(c.fz, goal3.z, q);
          c.y = lerp(c.fy, goal3.y, q) + 4 * c.high * q * (1 - q);
          c.rx = c.frx - TAU * c.turns * (q * 1.12 - 0.12 * q * q);
          set(bone, c.x, c.y, c.z, c.rx, c.ry, 0);
          if (q < 1) continue;
          c.done?.();
          if (c.end.slot != null) {
            const { age } = c;
            lay(c, c.end.slot);
            c.age = age;
            snd('steam', [c.x, c.y, c.z], { gain: 0.1, rate: 1.7 });
          } else {
            const at = plates[c.end.plate];
            Object.assign(c, { where: 'plate', of: c.end.plate, layer: at.load.length });
            at.load.push(c);
            at.dip = 0.8;
            snd('flapjack', [c.x, c.y, c.z], { gain: 0.25, rate: 1.2 });
          }
        } else if (c.where === 'up') {
          // up they go, and then they sink as flakes do
          c.t += dt;
          const T = max(0, c.t);
          if (T < RISE) c.y = HOT + c.high * (1 - (1 - T / RISE) ** 2);
          else c.y = HOT + c.high * (1 - clamp((T - RISE) / (AIR - RISE)) ** 1.75);
          const out = smoothstep(0, 1.1, T),
            sway = 0.022 * smoothstep(0.4, 1, T) * (1 - smoothstep(AIR - 0.7, AIR, T));
          c.x = c.hx + c.away[0] * out + sway * sin(T * 2.6 + c.side);
          c.z = c.hz + c.away[1] * out + sway * cos(T * 2.2 + c.side);
          const roll = T < RISE ? (T / RISE) * 0.6 : 0.6 + 0.4 * smoothstep(RISE, AIR * 0.8, T);
          c.rx = c.frx + TAU * c.spin * roll * (ctx.calm ? 0.4 : 1);
          c.rz = 0.5 * sin(T * 2.6 + c.side) * smoothstep(0.2, 0.8, T);
          set(bone, c.x, c.y, c.z, c.rx, c.ry, c.rz);
        } else if (c.where === 'home') {
          c.t += dt;
          const q = min(1, c.t / c.long),
            e = q * q * (3 - 2 * q);
          goalAt(c.goal, goal3);
          const over = 0.12 + 0.16 * hypot(goal3.x - c.fx, goal3.z - c.fz);
          c.x = lerp(c.fx, goal3.x, e);
          c.z = lerp(c.fz, goal3.z, e);
          c.y = lerp(c.fy, goal3.y, e * e) + over * 4 * e * (1 - e) * (1 - 0.3 * e);
          c.rx = lerp(c.frx, PI * Math.round(c.frx / PI + 1), e);
          c.rz = c.frz * (1 - e);
          set(bone, c.x, c.y, c.z, c.rx, c.ry, c.rz);
          if (q >= 1) arrive(c);
        } else if (c.where === 'plate') {
          c.rx = PI;
          const q = plates[c.of],
            layer = q.load.indexOf(c);
          onPlate(c.of, max(0, layer), goal3);
          set(bone, goal3.x + 0.002 * sin(c.i * 3), goal3.y, goal3.z + 0.002 * cos(c.i * 5), PI, c.ry, 0, c.size);
        } else if (c.where === 'hat' || c.where === 'horse') {
          c.t += dt;
          goalAt(c.goal, goal3);
          c.size = 1 - 0.75 * smoothstep(c.stay - 3, c.stay, c.t);
          set(
            bone,
            goal3.x,
            goal3.y + 0.003 + 0.004 * max(0, 1 - c.t * 4),
            goal3.z,
            PI + 0.06 * sin(c.i),
            c.ry,
            0.09 * cos(c.i * 2),
            c.size,
          );
          if (c.t > c.stay) c.where = 'none';
        } else if (c.where === 'snow') {
          c.t += dt;
          set(bone, c.x, c.y - 0.012 * smoothstep(10, 26, c.t), c.z, c.rx, c.ry, c.rz, 1);
          if (c.t > 27) c.where = 'none';
        }
      }
      // batter bubbles
      for (let i = 0; i < BUBBLES; i++) {
        const b = pops[i];
        b.t += dt;
        if (b.t > b.long || !b.on) {
          const c = places[floor(dice() * places.length)];
          b.on = c && !c.brown && c.age > 2.5 ? c : null;
          b.t = 0;
          b.long = 0.45 + dice() * 0.8;
          const a = dice() * TAU,
            q = Math.sqrt(dice()) * CAKE.r * 0.72;
          b.x = sin(a) * q;
          b.z = cos(a) * q;
          b.s = 0.5 + dice() * 0.7;
        }
        if (b.on?.where === 'slot') {
          const u = b.t / b.long,
            s = b.s * (u < 0.85 ? Math.sqrt(u / 0.85) : 1.12 * (1 - (u - 0.85) / 0.15));
          set(B.bubble + i, b.on.x + b.x, b.on.y + CAKE.t * 0.85, b.on.z + b.z, 0, 0, 0, max(0.01, s));
        } else p.hide(B.bubble + i);
      }
    }
    const pops = Array.from({ length: BUBBLES }, () => ({ t: 9, long: 0, on: null, x: 0, z: 0, s: 1 }));

    // ---- steam, light, sound, solids ------------------------------------------------------------------------------------------------------------------------
    const steam = ctx.vapour.plume({ at: world([GRIDDLE.x, HOT + 0.03, GRIDDLE.z]).toArray(), rise: 0.4, size: 0.034, rate: 7, color: 'canvas', opacity: 0.075, spread: 0.2, area: 0.19 }), // prettier-ignore
      smoke = ctx.vapour.plume({ at: world([PIPE[0], PIPE[1] + 0.03, PIPE[2]]).toArray(), rise: 0.95, size: 0.055, rate: 4, color: 'snowShade', opacity: 0.32, spread: 0.24 }), // prettier-ignore
      pot = ctx.vapour.plume({ at: world([POT[0] + 0.035, POT[1] + 0.075, POT[2] + 0.02]).toArray(), rise: 0.2, size: 0.018, rate: 3, color: 'canvas', opacity: 0.22, spread: 0.14 }), // prettier-ignore
      fry = ctx.audio.loop('griddle', { at: world([GRIDDLE.x, HOT, GRIDDLE.z]).toArray(), gain: 0.4 });
    h.lamp({ at: [0, 0.42, 0.2], color: 'lantern', power: 1.5, radius: 1.05 });
    h.lamp({ at: [-0.62, 0.5, 0.4], color: 'amber', power: 0.8, radius: 0.8 });
    h.solid({ type: 'box', at: [-0.06, 0, -0.25], size: [0.86, 0.6, 0.36] });
    h.solid({ type: 'box', at: [GRIDDLE.x, 0, GRIDDLE.z], size: [GRIDDLE.w, GRIDDLE.y, GRIDDLE.d] });
    h.solid({ type: 'cyl', at: [0, 0, WHO[COOK].z], r: 0.07, h0: 0, h1: 0.45 });

    Object.assign(h.api, { toss, catch: () => air && !air.caught && catchAll() });
    // ---- to touch ----------------------------------------------------------------------------------------------------------------------------------------------
    h.touch({
      id: 'griddle',
      name: 'The griddle',
      meaning: 'Breakfast is on the house. It has been since a wagon driver shared his pancakes downtown in 1923.',
      at: [GRIDDLE.x, GRIDDLE.y + 0.03, GRIDDLE.z],
      r: 0.21,
      order: 26,
      focus: { dist: 1.38, az: h.at.h + 0.2, el: 0.24, aim: world([0, 0.35, 0.36]).toArray(), clear: 0.4 },
      act: toss,
    });
    h.touch({
      id: 'cook',
      name: 'The cook',
      meaning: 'He has never dropped one. He says.',
      at: [0, 0.38, WHO[COOK].z],
      r: 0.1,
      order: 27,
      focus: { dist: 0.95, az: h.at.h + 0.15, el: 0.1 },
      act() {
        // one for the gallery: as high as the hat on the pole, and three times round
        const c = places.find((q) => q && q.age > 1) ?? null;
        if (!c || air || cook.task) return;
        const { slot } = c;
        cook.task = { kind: 'flip', slot, t: 0 };
        show = c;
      },
    });
    h.touch({
      id: 'coffee',
      name: 'The coffee pot',
      meaning: 'Hot, black, and never quite empty.',
      at: [POT[0], POT[1] + 0.045, POT[2]],
      r: 0.05,
      focus: { dist: 0.62, az: h.at.h - 0.05, el: 0.16 },
      act() {
        ctx.audio.play('steam', { at: world(POT, w).toArray(), gain: 0.4, caption: 'The coffee pot lets off steam' });
        ctx.vapour.puff({ at: world([POT[0] + 0.03, POT[1] + 0.08, POT[2] + 0.02]).toArray(), count: 7, size: 0.024, spread: 0.07, color: 'canvas', seconds: 1.5, opacity: 0.6 }); // prettier-ignore
      },
    });
    let show = null;
    const offs = [
      ctx.bus.on('shake', () => {
        if (air && !air.caught && air.t > 0.05) catchAll();
      }),
    ];
    ctx.eggs.define('pancakes', async () => {
      await ctx.rig.focusOn('griddle', { seconds: 3.2 });
      if (toss()) air.help = 1.25;
    });

    let settled = false;
    const live = (dt, t) => {
      // people first: plates and hats have to be in place before anything lands on them
      eat(dt, t);
      work(dt, t);
      if (show?.where === 'fly') {
        Object.assign(show, { long: 1.25, high: 0.62, turns: 3.5 });
        show = null;
      }
      flyAll(dt, t);
      if (air?.help && air.t > air.help) {
        air.help = 0;
        ctx.shake(0.7, { how: 'egg' });
      }
    };
    return {
      update(dt, t) {
        const d = h.hidden ? -1 : (h.shown ?? 0),
          near = d >= 1;
        const want = near || air ? max(1, d) : -1;
        if (p.detail !== want) p.show(want);
        if (near || air) {
          settled = true;
          live(dt, t);
        } else if (!settled) {
          settled = true;
          live(0, t);
        }
      },
      dispose() {
        for (const off of offs) off?.();
        steam.stop();
        smoke.stop();
        pot.stop();
        fry.stop();
        p.dispose();
      },
    };
  },
};

/** Somebody with a plate: eats when there is something on it, looks up when it flies. */
function hungry(b, t, { h = 0, seed = 0, look = 0, chew = 1, glad = 0 } = {}) {
  const u = chew * (1 - look) * (1 - glad) * max(0, sin(t * 0.9 + seed * 9) * sin(t * 0.37 + seed * 4)) ** 2;
  b.chest.y = 0.0012 * sin(t * 1.7 + seed * 9);
  b.head.ry = 0.3 * sin(t * 0.31 + seed * 20) * sin(t * 0.17 + seed * 7) * (1 - look);
  b.head.rx = lerp(0.16 - 0.1 * u, -0.42, look);
  if (h) {
    b.hips.y = h - 0.165;
    for (const s of ['L', 'R']) {
      b[`leg${s}`].rx = -1.5;
      b[`leg${s}`].rz = s === 'L' ? 0.08 : -0.08;
      b[`shin${s}`].rx = 1.45 + 0.1 * sin(t * 1.1 + seed * 9 + (s === 'L' ? 0 : 2));
    }
  } else b.hips.x = 0.004 * sin(t * 0.4 + seed * 12);
  // the right arm: the fork, or up in the air
  b.armR.rz = lerp(-0.14, -2.5, glad);
  b.armR.rx = lerp(-(0.35 + 0.35 * u), -0.1, glad);
  b.armR.ry = 0.35 * (1 - glad);
  b.foreR.rx = lerp(-(1.0 + 1.15 * u), -0.3, glad);
  b.foreR.rz = 0.4 * glad * sin(t * 9 + seed * 8);
}
