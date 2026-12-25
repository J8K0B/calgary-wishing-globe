// The midway: a carousel, a high striker, a ring toss, mini donuts and prizes round a small court, as one mesh (midway.js, carousel.js).
// What moves is a second one while somebody is near, and the people are a third.
//   ctx.stage.get('midway').api
//     prize            { at, normal, r }: where the middle globe on the shelf of the prize booth belongs, in the world. Its place is left empty (see eggs/globelet)
//     strike(0..1)     somebody swings the mallet that hard. Without a number it climbs to the hour
//     cheer(seconds)   everybody in the court
import { Matrix4, Sphere, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { TAU, clamp, damp, lerp, rng, smoothstep } from '../../core/random.js';
import { Folk } from '../people/folk.js';
import { MOVES } from '../people/moves.js';
import { Puppets, onBone } from './lib/puppets.js';
import { groundOf, place3, turn3 } from './lib/parts.js';
import { bystanders } from './lib/bystanders.js';
import { donut, glassOf } from './lib/goods.js';
import { Glass } from './lib/glass.js';
import { CAROUSEL, foot, mount, pictures, rise, seatOf, turning } from './carousel.js';
import { BOTTLES, COUNTER, DONUTS, EAVE, PRIZE, RINGS, SMALL, SPOTS, STRIKER, TOSS, bell, court, donuts, from, mallet, prizes, puck, striker, toss, tossRing } from './midway.js'; // prettier-ignore

const { sin, cos, PI, min, max, abs, floor } = Math,
  FLOAT = 7; // donuts in the oil
/** The bones of the moving mesh. */
const B = { top: 0, mount: 1, puck: 9, bell: 10, ring: 11, donut: 14, all: 14 + FLOAT };

/** Who is there: [booth, x, z in its frame, heading in it, look]. role: who does something of their own. */
const CROWD = [
  { in: 'prize', x: -0.2, z: 0.035, h: 0.35, seed: 11, as: 'plain', top: 'vest', topColor: 'crimson', hat: 'cowboy', hatColor: 'straw', beard: 'moustache', role: 'prizes', far: false }, // prettier-ignore
  {
    in: 'donuts',
    x: 0.055,
    z: 0.0,
    h: 0.05,
    seed: 27,
    as: 'chef',
    hat: 'cap',
    hatColor: 'wine',
    topColor: 'canvas',
    role: 'baker',
    far: false,
  },
  { in: 'striker', x: -0.29, z: 0.16, h: PI / 2, seed: 6, as: 'western', hat: 'cowboy', top: 'vest', topColor: 'leather', beard: 'full', scale: 1.1, role: 'strong' }, // prettier-ignore
  { in: 'toss', x: 0.16, z: 0.46, h: PI + 0.28, seed: 38, as: 'winter', topColor: 'turquoise', role: 'thrower' },
  { in: 'toss', x: -0.13, z: 0.43, h: PI - 0.3, seed: 60, as: 'winter', topColor: 'ember', scale: 0.66 },
  { in: 'toss', x: -0.31, z: -0.26, h: 0.85, seed: 72, as: 'western', far: false },
  { in: 'striker', x: 0.36, z: 0.36, h: -2.4, seed: 83, as: 'fan', role: 'watcher' },
  { in: 'striker', x: 0.24, z: 0.52, h: -2.9, seed: 94, as: 'winter', topColor: 'wine', scale: 0.7, role: 'watcher', far: false },
  { in: 'carousel', x: -0.16, z: 0.72, h: PI - 0.1, seed: 102, as: 'winter', topColor: 'riverBlue', role: 'parent' },
  { in: 'donuts', x: -0.12, z: 0.36, h: PI + 0.15, seed: 113, as: 'western', topColor: 'amber' },
  { in: 'donuts', x: 0.08, z: 0.44, h: PI - 0.2, seed: 131, as: 'winter', topColor: 'crimson', scale: 0.72, role: 'eater', far: false },
];

/** The blow, u from 0 to 1: up over the shoulder, down at HIT, and upright again. */
const HIT = 0.5;
function swing(b, u, o = {}) {
  const t = o.now ?? 0;
  MOVES.stand(b, t, o);
  const up = smoothstep(0, 0.36, u) * (1 - smoothstep(0.42, HIT, u)),
    down = smoothstep(0.42, HIT, u) * (1 - smoothstep(0.62, 0.95, u)),
    arms = 0.04 + up * 2.75 + down * 1.02;
  b.armR.rx = -arms;
  b.foreR.rx = -0.15 - up * 1.05 - down * 0.12;
  b.armR.rz = -0.12 * (1 - up);
  b.armL.rx = -arms * (up || down ? 1 : 0.5);
  b.foreL.rx = -0.2 - up * 1.2 - down * 0.25;
  b.armL.rz = 0.1 - 0.42 * max(up, down);
  b.chest.rx = -0.22 * up + 0.52 * down;
  b.hips.y = -0.012 * down;
  b.legL.rx = -0.2 * down;
  b.shinL.rx = 0.4 * down;
}
/** One arm forward and up, then open: a ring leaves the hand at u = 0.5. */
function throwing(b, u, o = {}) {
  MOVES.stand(b, o.now ?? 0, o);
  const back = smoothstep(0, 0.35, u) * (1 - smoothstep(0.35, 0.52, u)),
    fore = smoothstep(0.35, 0.52, u) * (1 - smoothstep(0.6, 1, u));
  b.armR.rx = 0.5 * back - 1.35 * fore;
  b.foreR.rx = -0.3 - 0.9 * back - 0.1 * fore;
  b.chest.rx = 0.12 * fore;
  b.chest.ry = 0.25 * back - 0.2 * fore;
}

export default {
  id: 'midway',
  anchor: 'midway',
  lod: [2.5, 11.5],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      stand = (s, fn) => k.at([s.x, ground(s.x, s.z), s.z], [0, s.h, 0], fn),
      inside = (s) => (x, z) => {
        const p = from(s, [x, 0, z]);
        return ground(p[0], p[2]) - ground(s.x, s.z);
      };
    stand(SPOTS.prize, () => prizes(k, ctx));
    stand(SPOTS.donuts, () => donuts(k, ctx));
    stand(SPOTS.toss, () => toss(k, ctx));
    stand(SPOTS.striker, () => striker(k, ctx));
    stand(SPOTS.carousel, () => foot(k, inside(SPOTS.carousel)));
    ctx.ink.region('midway:drum', 512, 64, pictures);
    court(k, ctx, ground);
    if (k.d) return;
    // from the desk nothing here moves
    stand(SPOTS.carousel, () => {
      turning(k);
      for (let i = 0; i < CAROUSEL.n; i++) {
        const p = seatOf(i, 0.2);
        k.at([p.x, CAROUSEL.deck + rise(i, 0.1), p.z], [0, p.h, 0], () => mount(k, i, false));
      }
    });
    bystanders(
      k,
      CROWD.map(({ in: s, x, z, h: turn, role, ...who }) => ({ ...who, at: from(SPOTS[s], [x, 0, z]), h: SPOTS[s].h + turn })),
      ground,
    );
  },

  setup(ctx, h) {
    const ground = groundOf(ctx, h),
      base = (s) => new Matrix4().multiplyMatrices(h.matrix, compose([s.x, ground(s.x, s.z), s.z], [0, s.h, 0], 1, new Matrix4())),
      F = Object.fromEntries(Object.entries(SPOTS).map(([n, s]) => [n, base(s)])),
      world = (n, p) => new Vector3(...p).applyMatrix4(F[n]);
    const drum = ctx.ink.region('midway:drum', 512, 64, pictures);
    const works = new Puppets(ctx, {
      name: 'midway:works',
      bones: B.all,
      sphere: new Sphere(h.world([0, 0.6, 0]), 1.7),
      build(k) {
        onBone(k, B.top, () => turning(k, drum));
        for (let i = 0; i < CAROUSEL.n; i++) onBone(k, B.mount + i, () => mount(k, i));
        onBone(k, B.puck, () => puck(k));
        onBone(k, B.bell, () => bell(k));
        RINGS.forEach((_, i) => onBone(k, B.ring + i, () => tossRing(k, i)));
        if (k.d) for (let i = 0; i < FLOAT; i++) onBone(k, B.donut + i, () => donut(k, [0, 0, 0], null, 0.015));
      },
    });
    const M = new Matrix4(),
      L = new Matrix4(),
      v = new Vector3(),
      set = (bone, frame, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => {
        compose(place3(x, y, z), turn3(rx, ry, rz), s, L);
        works.move(bone, M.multiplyMatrices(F[frame], L));
      };

    // ---- the people ------------------------------------------------------------------------------------------------------------
    const folk = new Folk(ctx, {
      name: 'midway:folk',
      centre: h.world([0, 0.2, 0]).toArray(),
      radius: 1.35,
      near: 3.4,
      far: 15,
      people: CROWD.map(({ in: _, x, z, h: __, role, far, scale, ...who }) => ({ ...who, ...(role === 'strong' ? { carry: { foreR: mallet } } : null) })), // prettier-ignore
    });
    const cast = CROWD.map((c, i) => {
      const p = world(c.in, [c.x, 0, c.z]),
        inBooth = c.role === 'prizes' || c.role === 'baker';
      return {
        i,
        role: c.role,
        put: { x: p.x, y: (inBooth ? p.y : ctx.terrain.heightAt(p.x, p.z)) + 0.008, z: p.z, h: h.at.h + SPOTS[c.in].h + c.h, scale: c.scale ?? 1, move: 'stand', t: 0, o: {} }, // prettier-ignore
      };
    });
    const who = (role) => cast.find((c) => c.role === role);
    let joy = 0; // how long everybody cheers

    // ---- the high striker --------------------------------------------------------------------------------------------------------
    const top = world('striker', [0, STRIKER.bell, STRIKER.z]).toArray();
    const hit = { u: 1, long: 1.15, goal: 0, y: 0, v: 0, up: false, rung: false, queue: [], wait: 21, tell: false };
    const ringing = { a: 0, v: 0 };
    const hourNow = () => ((floor(ctx.clock.hours()) + 11) % 12) + 1;
    /** strength 0..1 of the whole tower; without a number it climbs to the hour. */
    function strike(strength, { quiet = false } = {}) {
      if (hit.u < 1) return false;
      hit.u = 0;
      hit.goal = strength == null ? hourNow() : clamp(strength) * 12.6;
      hit.tell = !quiet;
      return true;
    }
    function land() {
      ctx.audio.play('wood.knock', { at: world('striker', STRIKER.pad).toArray(), gain: 0.6, rate: 0.5 });
      ctx.audio.play('rope', { at: top, gain: 0.2 });
      hit.up = true;
      hit.y = 0;
      hit.from = 0;
      hit.t = 0;
      hit.rung = false;
      if (hit.tell && hit.goal < 12) {
        const n = max(1, Math.round(hit.goal));
        ctx.audio.play('pop', { at: top, gain: 0.12, delay: 0.4, caption: `The puck climbs to ${n}` });
      }
    }
    function ringBell(loud = 1) {
      ringing.v += 9 * loud;
      ctx.audio.play('midway.bell', { at: top, gain: 0.7 * loud, caption: 'The bell at the top rings' });
      if (loud > 0.6) {
        joy = 3.2;
        ctx.vapour.puff({ at: top, count: 5, size: 0.03, spread: 0.08, color: 'snow', seconds: 1.1, opacity: 0.4 });
      }
    }
    function runStriker(dt) {
      if (hit.u < 1) {
        const was = hit.u;
        hit.u = min(1, hit.u + dt / hit.long);
        if (was < HIT && hit.u >= HIT) land();
      }
      if (hit.up) {
        // up like a shot, a moment at the top, and down again as things fall
        hit.t += dt;
        const n = min(hit.goal, 12),
          rise = 0.13 + 0.032 * n,
          q = hit.t / rise;
        if (q < 1) hit.y = n * (1 - (1 - q) ** 2.2);
        else {
          if (hit.goal >= 12 && !hit.rung) {
            hit.rung = true;
            ringBell(1);
          }
          const f = max(0, hit.t - rise - (hit.goal >= 12 ? 0.02 : 0.06));
          hit.y = max(0, n - 34 * f * f);
          if (hit.y <= 0) hit.up = false;
        }
      }
      ringing.v += (-ringing.a * 190 - ringing.v * 1.9) * dt;
      ringing.a = clamp(ringing.a + ringing.v * dt, -0.7, 0.7);
      set(B.puck, 'striker', 0, lerp(STRIKER.low, STRIKER.high, hit.y / 12), STRIKER.z + 0.022);
      set(B.bell, 'striker', 0, STRIKER.bell + 0.026, STRIKER.z, 0, 0, ringing.a);
    }

    // ---- the ring toss ---------------------------------------------------------------------------------------------------------------
    const dice = rng('midway:toss'),
      aim = { u: 1, left: 0, wait: 9, n: 0 },
      flying = RINGS.map((_, i) => ({ t: 9, long: 1, from: [0, 0, 0], to: [0, 0, 0], on: false, spin: i, gone: 0 }));
    const throwRings = (n = 3) => {
      aim.left = max(aim.left, n);
    };
    function letGo() {
      const r = flying[aim.n++ % flying.length],
        c = CROWD.find((q) => q.role === 'thrower'),
        [bx, by, bz, s] = BOTTLES[floor(dice() * BOTTLES.length)],
        on = dice() < 0.42;
      r.t = 0;
      r.on = on;
      r.long = 0.62 + dice() * 0.12;
      r.from = [c.x - 0.02, 0.3, c.z - 0.13];
      r.to = on ? [bx, by + s * 0.62, bz] : [bx + dice.range(-0.05, 0.05), by + 0.004, bz + dice.range(-0.05, 0.05)];
      r.gone = 0;
      ctx.audio.play('whoosh', { at: world('toss', r.from).toArray(), gain: 0.05, rate: 2.2 });
    }
    function runToss(dt) {
      aim.wait -= dt;
      if (aim.wait < 0) {
        throwRings(1 + floor(dice() * 3));
        aim.wait = 17 + dice() * 22;
      }
      if (aim.u < 1) {
        const was = aim.u;
        aim.u = min(1, aim.u + dt / 0.85);
        if (was < 0.5 && aim.u >= 0.5) letGo();
      } else if (aim.left > 0) {
        aim.left--;
        aim.u = 0;
      }
      flying.forEach((r, i) => {
        if (r.t > 8) return void works.hide(B.ring + i);
        const was = r.t;
        r.t += dt;
        const q = min(1, r.t / r.long);
        if (was < r.long && r.t >= r.long) ctx.audio.play('coin.land', { at: world('toss', r.to).toArray(), gain: r.on ? 0.3 : 0.16, rate: r.on ? 1.35 : 0.9, caption: r.on ? 'A ring finds its bottle' : undefined }); // prettier-ignore
        const settle = max(0, 1 - (r.t - r.long) * 3),
          wob = q < 1 ? 0.25 * sin(r.t * 14 + i) : 0.2 * settle * sin(r.t * 30),
          end = smoothstep(7.4, 8, r.t);
        set(B.ring + i, 'toss', lerp(r.from[0], r.to[0], q), lerp(r.from[1], r.to[1], q) + 0.17 * 4 * q * (1 - q) + (r.on ? 0.02 * settle * (q < 1 ? 0 : 1) : 0), lerp(r.from[2], r.to[2], q), wob, r.t * 5 * (1 - q), wob * 0.6, 1 - end); // prettier-ignore
      });
    }

    // ---- the donuts ------------------------------------------------------------------------------------------------------------------------
    const { trough: T } = DONUTS;
    let oil = 0,
      jump = 0;
    function runDonuts(dt, t) {
      oil += dt * (ctx.calm ? 0.02 : 0.045) * (jump > 0 ? 6 : 1);
      jump = max(0, jump - dt);
      for (let i = 0; i < FLOAT; i++) {
        const u = (oil + i / FLOAT) % 1,
          into = smoothstep(0, 0.05, u),
          out = smoothstep(0.92, 1, u),
          x = T.x - T.w / 2 + 0.028 + (T.w - 0.03) * clamp(u / 0.92) + out * 0.045,
          turn = PI * smoothstep(0.47, 0.53, u),
          flip = sin(turn) * 0.02,
          bob = 0.0012 * sin(t * 3 + i * 2);
        set(B.donut + i, 'donuts', x, T.y + 0.0165 + bob + flip + (1 - into) * 0.05 - out * 0.004, T.z + 0.012 * sin(i * 2.4) * (1 - out), 0, i * 1.3 + u * 3, turn + out * 0.4, into * (1 - smoothstep(0.985, 1, u))); // prettier-ignore
      }
    }

    // ---- the carousel ------------------------------------------------------------------------------------------------------------------------
    const round = { a: 0.2, v: TAU / 23, boost: 0 };
    function runCarousel(dt) {
      round.boost = max(0, round.boost - dt);
      round.v = damp(round.v, (TAU / 23) * (ctx.calm ? 0.42 : 1) * (round.boost > 0 ? 2.1 : 1), 0.7, dt);
      round.a = (round.a + round.v * dt) % (TAU * 60);
      const e = ctx.shaker.energy * (ctx.calm ? 0.2 : 1);
      set(B.top, 'carousel', 0, 0, 0, 0, round.a, 0);
      for (let i = 0; i < CAROUSEL.n; i++) {
        const p = seatOf(i, round.a);
        set(
          B.mount + i,
          'carousel',
          p.x,
          CAROUSEL.deck + rise(i, (round.a / TAU) * 3) + 0.012 * e * abs(sin(round.a * 40 + i * 2)),
          p.z,
          0,
          p.h,
          0,
        );
      }
    }

    // ---- light, sound, steam, solids -----------------------------------------------------------------------------------------------------------
    const lampAt = (n, p, o) => h.lamp({ at: from(SPOTS[n], p, ground), ...o });
    lampAt('carousel', [0, 0.5, 0.1], { color: 'amber', power: 1.5, radius: 1.25 });
    lampAt('prize', [0, 0.4, 0.22], { color: 'lantern', power: 1.15, radius: 0.85 });
    lampAt('donuts', [0, 0.4, 0.2], { color: 'amber', power: 1.15, radius: 0.85 });
    lampAt('toss', [0, 0.42, 0.05], { color: 'lantern', power: 1.05, radius: 0.8 });
    lampAt('striker', [0, 0.6, 0.12], { color: 'lantern', power: 0.75, radius: 0.7 });
    const box = (n, p, size) => h.solid({ type: 'box', at: from(SPOTS[n], p, ground), size, h: SPOTS[n].h });
    box('prize', [0, 0, -0.12], [PRIZE.w, 0.6, 0.12]);
    // over the counter of the prizes one can lean in, under the fringe
    h.gap({
      at: from(SPOTS.prize, [0, COUNTER + 0.02, PRIZE.d / 2 + 0.055], ground),
      size: [0.44, EAVE - COUNTER - 0.02, 0.13],
      h: SPOTS.prize.h,
    });
    box('donuts', [0, 0, 0], [DONUTS.w, 0.6, DONUTS.d]);
    box('striker', [0, 0, STRIKER.z], [0.16, 1.2, 0.06]);
    const c = from(SPOTS.carousel, [0, 0, 0], ground);
    h.solid({ type: 'cyl', at: c, r: CAROUSEL.eave, h0: 0, h1: 0.95 });
    const o = from(SPOTS.toss, [0, 0, 0], ground);
    h.solid({ type: 'cyl', at: o, r: TOSS.r, h0: 0, h1: 0.24 });
    const steam = ctx.vapour.plume({ at: world('donuts', [T.x, T.y + 0.03, T.z]).toArray(), rise: 0.42, size: 0.045, rate: 5, color: 'canvas', opacity: 0.16, spread: 0.24, area: 0.05 }); // prettier-ignore
    const calliope = ctx.audio.loop('calliope', { at: world('carousel', [0, 0.6, 0]).toArray(), gain: 0.32 }),
      murmur = ctx.audio.loop('crowd.murmur', { at: h.world([0, 0.3, 0.2]).toArray(), gain: 0.22 }),
      fry = ctx.audio.loop('griddle', { at: world('donuts', [T.x, T.y, T.z]).toArray(), gain: 0.12 });

    // glass over the small globes; the middle of the shelf stays empty for the one of eggs/globelet
    const glass = new Glass(ctx, { name: 'midway:glass', balls: SMALL.map(([x, z, r]) => ({ at: world('prize', glassOf([x, PRIZE.shelf, z], r)).toArray(), r })), flakes: 36 }); // prettier-ignore
    const at = world('prize', PRIZE.at),
      n = v.set(sin(h.at.h + SPOTS.prize.h), 0, cos(h.at.h + SPOTS.prize.h)).toArray();
    Object.assign(h.api, {
      prize: { at: at.toArray(), normal: n, r: PRIZE.r, h: h.at.h + SPOTS.prize.h, shelf: at.y - PRIZE.at[1] + PRIZE.shelf },
      strike,
      cheer: (seconds = 3) => (joy = max(joy, seconds)),
      throwRings,
      round,
    });

    // ---- to touch -------------------------------------------------------------------------------------------------------------------------------
    const spot = (n, p) => from(SPOTS[n], p, ground),
      az = (n) => h.at.h + SPOTS[n].h;
    h.touch({
      id: 'carousel',
      name: 'The carousel',
      meaning: 'Seven horses and one magpie. The magpie is always ahead.',
      at: spot('carousel', [0, 0.36, 0]),
      r: 0.44,
      order: 32,
      focus: { dist: 2.1, az: az('carousel') + 0.15, el: 0.16, clear: 0.55 },
      act() {
        round.boost = 9;
        ctx.audio.play('chime', { at: world('carousel', [0, 0.6, 0]).toArray(), gain: 0.35, caption: 'The carousel picks up speed' });
      },
    });
    const lever = h.touch({
      id: 'high-striker',
      name: 'The high striker',
      meaning: 'It climbs to the hour. At twelve it rings the bell. Pull down and let go to try it yourself.',
      at: spot('striker', [0, 0.52, 0]),
      r: 0.27,
      order: 33,
      pull: true,
      focus: { dist: 1.95, az: az('striker') + 0.55, el: 0.1, clear: 0.3 }, // past the spruce
      act: () => strike(),
    });
    h.touch({
      id: 'ring-toss',
      name: 'Ring toss',
      meaning: 'Three rings, eleven bottles. It looks easy from here.',
      at: spot('toss', [0, 0.24, 0]),
      r: 0.24,
      order: 34,
      focus: { dist: 1.25, az: az('toss') - 0.22, el: 0.24, clear: 0.55 },
      act: () => throwRings(3),
    });
    h.touch({
      id: 'mini-donuts',
      name: 'Mini donuts',
      meaning: 'A dozen is one serving. Nobody has ever stopped at one serving.',
      at: spot('donuts', [0, 0.42, 0.1]),
      r: 0.25,
      order: 35,
      focus: { dist: 0.95, az: az('donuts') - 0.12, el: 0.3, clear: 0.5 },
      act() {
        jump = 2.4;
        ctx.vapour.puff({
          at: world('donuts', [T.x, T.y + 0.05, T.z]).toArray(),
          count: 9,
          size: 0.05,
          spread: 0.1,
          seconds: 1.8,
          opacity: 0.45,
        });
        ctx.audio.play('flapjack', {
          at: world('donuts', [T.x, T.y, T.z]).toArray(),
          gain: 0.35,
          rate: 1.4,
          caption: 'Hot oil hisses, sugar falls',
        });
      },
    });
    h.touch({
      id: 'prizes',
      name: 'The prize booth',
      meaning: 'Bears, bears, and snow globes. Have a look at the one in the middle.',
      at: spot('prize', [-0.16, 0.3, 0.08]),
      r: 0.2,
      order: 36,
      focus: { dist: 0.92, az: az('prize'), el: 0.12, clear: 0.5 },
      act() {
        hello = 3;
        glass.stir(1);
        ctx.audio.play('spark', { at: at.toArray(), gain: 0.2 });
      },
    });
    let hello = 0,
      hourSeen = floor(ctx.clock.hours()),
      auto = 24;
    /** Whoever pulls down on it draws the mallet back; letting go is the blow. */
    const pull = { on: false, y0: 0, k: 0 };
    const offs = [
      ctx.bus.on('hold:start', (e) => {
        if (ctx.touch.hover !== lever || hit.u < 1) return;
        pull.on = true;
        pull.y0 = e.y;
        pull.k = 0;
      }),
      ctx.bus.on('hold:move', (e) => {
        if (pull.on) pull.k = clamp((e.y - pull.y0) / (ctx.engine.cssH * 0.22));
      }),
      ctx.bus.on('hold:end', () => {
        if (!pull.on) return;
        pull.on = false;
        if (pull.k > 0.06) strike(pull.k);
      }),
      ctx.bus.on('shake', ({ strength = 0.8 } = {}) => {
        ringing.v += 5 * strength;
        if (!ctx.calm) joy = max(joy, 1.6 * strength);
      }),
    ];
    // on the hour the bell counts
    function theHour(dt) {
      const now = floor(ctx.clock.hours());
      if (now !== hourSeen) {
        hourSeen = now;
        if (!ctx.view.photo) hit.queue = Array.from({ length: hourNow() }, (_, i) => 0.6 + i * 1.5);
      }
      if (hit.queue.length && (hit.queue[0] -= dt) < 0) {
        hit.queue.shift();
        if (hit.queue.length) hit.queue[0] = 1.5;
        ringBell(0.55);
      }
      auto -= dt;
      if (auto < 0) {
        auto = 38 + dice() * 44;
        strike(0.25 + dice() * 0.8, { quiet: true });
      }
    }

    const { put: strong } = who('strong'),
      { put: thrower } = who('thrower'),
      { put: seller } = who('prizes'),
      { put: baker } = who('baker'),
      { put: parent } = who('parent');
    const blow = (b, _, o) => swing(b, pull.on ? 0.36 * pull.k : hit.u, o),
      cast2 = (b, _, o) => throwing(b, aim.u, o);
    strong.move = blow;
    thrower.move = cast2;
    baker.move = 'work';

    function people(t) {
      for (const { i, role, put } of cast) {
        put.t = t + i * 3.7;
        put.o.now = put.t;
        if (role === 'watcher') put.move = joy > 0 ? 'cheer' : hit.u < 1 ? 'clap' : 'stand';
        else if (!role) put.move = joy > 1 ? 'clap' : 'stand';
        else if (role === 'eater') put.move = 'eat';
      }
      seller.move = hello > 0 ? 'wave' : 'stand';
      // a parent waves whenever their own child comes by
      const a = (((round.a + TAU * 0.125 * 7) % TAU) + TAU) % TAU;
      parent.move = a > TAU - 0.9 || a < 0.7 || round.boost > 0 ? 'wave' : 'stand';
      for (const { i, put } of cast) folk.put(i, put);
      return folk.update();
    }

    works.show(-1);
    const run = (dt, t) => {
      runCarousel(dt);
      runStriker(dt);
      runToss(dt);
      runDonuts(dt, t);
    };
    run(0, 0);
    let near = 2,
      awake = 1;
    /** The organ rests between two and seven in the morning, and the few who are still there keep their voices down. */
    const hush = () => {
      const now = ctx.clock.hours(),
        up = now >= 2 && now < 7 ? 0.18 : now >= 23 || now < 9 ? 0.6 : 1;
      if (up === awake) return;
      awake = up;
      calliope?.set?.({ gain: 0.32 * (up < 0.5 ? 0 : up) });
      murmur?.set?.({ gain: 0.22 * up });
      fry?.set?.({ gain: 0.12 * up });
    };
    hush();
    return {
      update(dt, t) {
        const d = h.hidden ? -1 : (h.shown ?? 0),
          on = d >= 1;
        theHour(dt);
        hush();
        joy = max(0, joy - dt);
        hello = max(0, hello - dt);
        if (works.detail !== (on ? d : -1)) works.show(on ? d : -1);
        glass.show(d === 2);
        if (d === 2) glass.update(dt);
        if (on) {
          run(dt, t);
          people(t);
        } else {
          if (hit.u < 1 || hit.up) runStriker(dt);
          folk.show(false);
        }
        const q = on ? 1 : 0;
        if (q !== near) {
          near = q;
          steam.set({ rate: q ? 5 : 2.2 });
        }
      },
      dispose() {
        for (const off of offs) off?.();
        for (const s of [steam, calliope, murmur, fry]) s?.stop?.();
        works.dispose();
        glass.dispose();
        folk.dispose();
      },
    };
  },
};
