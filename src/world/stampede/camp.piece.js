// The camp where the Elbow meets the Bow: three plain tipis, a fire, a pot, and people who sit and talk. Nothing here is a show. It is an evening among neighbours,
// and there is always room for one more.
//
// The tipis and what stands about are the piece's one mesh. The people, the flames, the pot, the cups and the dog are a second one (Puppets with a Cast).
// Everything is placed in map axes about the anchor, see camp.js.
//
// The secret 'elbow-camp': after dark somebody comes near. A neighbour moves over, sweeps the snow from the log and puts a hot cup there.
import { Matrix4, Sphere, Vector3 } from 'three';
import { compose } from '../../core/kit.js';
import { TAU, clamp, damp, lerp, noise3, rng, smoothstep } from '../../core/random.js';
import { MOVES } from '../people/moves.js';
import { Puppets, onBone } from './lib/puppets.js';
import { place3, turn3 } from './lib/parts.js';
import { Cast } from './lib/cast.js';
import { peg } from './lib/bystanders.js';
import {
  CHAIR,
  DOG,
  FIRE,
  HOOK,
  LOGS,
  NECK,
  SEAT,
  TIPIS,
  TONGUES,
  cup,
  dog,
  dogHead,
  kettle,
  ladle,
  regions,
  site,
  spark,
  tongue,
} from './camp.js';

const { sin, cos, PI, max, min, abs, atan2, hypot } = Math;
const _s = [1, 1, 1],
  size3 = (x, y, z) => {
    _s[0] = x;
    _s[1] = y;
    _s[2] = z;
    return _s;
  };
/** Somebody on a log, so far along from its middle. */
const on = (i, along) => {
  const {
    at: [u, v],
    turn,
  } = LOGS[i];
  return { u: u + cos(turn) * along, v: v - sin(turn) * along, h: turn, seat: SEAT };
};
const TELLER = 1,
  NEIGHBOUR = 3,
  COOK = 4,
  STAY = -0.035, //          where the neighbour sits on his log, and where he sits when somebody has come
  MOVED = 0.118,
  FREE = -0.055;
const WHO = [
  { u: CHAIR.at[0], v: CHAIR.at[1], h: CHAIR.h, seat: CHAIR.seat, seed: 71, as: 'winter', hat: 'toque', hatColor: 'wine', top: 'coat', topColor: 'turquoise', scarf: 'amber', glasses: true, locks: 'silver', fine: true }, // prettier-ignore
  { ...on(0, 0.07), seed: 33, as: 'western', hat: 'cowboy', hatColor: 'ink', top: 'coat', topColor: 'leather', scarf: 'riverBlue' },
  { ...on(0, -0.076), seed: 12, as: 'winter', hat: 'toque', hatColor: 'signal', top: 'parka', topColor: 'riverBlue', scale: 0.7 },
  { ...on(1, STAY), seed: 58, as: 'winter', hat: 'toque', hatColor: 'pineLight', top: 'parka', topColor: 'ember', fine: true },
  {
    u: FIRE[0] + sin(0.78) * 0.25,
    v: FIRE[1] + cos(0.78) * 0.25,
    h: 0.78 + PI,
    seat: 0,
    seed: 40,
    as: 'winter',
    hat: 'toque',
    hatColor: 'canvas',
    top: 'parka',
    topColor: 'pine',
  },
];
const N = WHO.length,
  SPARKS = 9,
  P = Cast.count(N),
  B = { flame: P, spark: P + TONGUES.length, pot: 0, ladle: 0, cup: 0, dog: 0, head: 0, all: 0 };
B.pot = B.spark + SPARKS;
B.ladle = B.pot + 1;
B.cup = B.pot + 2; //        grandmother's, the child's, the neighbour's
B.dog = B.cup + 3;
B.head = B.dog + 1;
B.all = B.head + 1;
const CUPS = ['felt', 'pineLight', 'riverBlue'];

const arm = (b, side, out, fwd, bend, turn = 0) => {
  const s = side === 'L' ? 1 : -1;
  b[`arm${side}`].rz = s * out;
  b[`arm${side}`].rx = -fwd;
  b[`arm${side}`].ry = s * turn;
  b[`fore${side}`].rx = -bend;
};
/** By the fire. o.look: how far the head is turned; talk, laugh, warm: 0..1; swing: a child's legs do not reach the ground */
function sitting(b, t, { h, seed, look = 0, nod = 0, talk = 0, laugh = 0, warm = 0, swing = 0, lean = 0 }) {
  MOVES.sit(b, t, { h, seed });
  const w = t * 1.15 + seed * 20;
  b.chest.y += 0.0045 * laugh * abs(sin(t * 8 + seed * 5));
  b.chest.rx = 0.05 + 0.12 * warm - 0.15 * laugh + 0.05 * talk * sin(w * 0.9);
  b.chest.ry = look * 0.3;
  b.chest.rz = lean;
  b.head.ry = look * 0.7 + 0.05 * sin(t * 0.5 + seed * 20);
  b.head.rx = nod + 0.05 - 0.28 * laugh + 0.08 * talk * sin(w * 2) * sin(w * 0.7);
  b.head.rz = 0.06 * sin(t * 0.27 + seed * 11) + 0.1 * talk * sin(w * 0.6);
  for (const s of ['L', 'R']) {
    const u = 0.06 * sin(t * 0.8 + seed * 7 + (s === 'L' ? 0 : 2)),
      // hands that talk: one of them always a little more than the other
      v = talk * (0.55 + 0.45 * sin(w * (s === 'L' ? 1.3 : 1.7) + (s === 'L' ? 0 : 2)) * sin(w * 0.41));
    arm(
      b,
      s,
      0.08 - 0.05 * warm + 0.28 * v,
      lerp(0.55, 0.95 + u, warm) + 0.45 * v,
      lerp(0.5, 0.4, warm) + 0.75 * v,
      -0.12 * warm - 0.25 * v,
    );
    if (swing) b[`shin${s}`].rx = 1.2 + 0.35 * swing * sin(t * 2.3 + (s === 'L' ? 0 : 2.4)) * smoothstep(-0.2, 0.4, sin(t * 0.21));
  }
}
/** Over the pot. The arm with the ladle finds its own way (Cast). */
function cooking(b, t, { look = 0, nod = 0.3, talk = 0, laugh = 0 }) {
  b.chest.y = 0.0012 * sin(t * 1.7) + 0.0045 * laugh * abs(sin(t * 8));
  b.chest.rx = 0.12 - 0.15 * laugh;
  b.chest.ry = look * 0.25;
  b.hips.x = 0.004 * sin(t * 0.7);
  b.head.ry = look * 0.75;
  b.head.rx = nod - 0.25 * laugh + 0.07 * talk * sin(t * 2.4);
  arm(b, 'L', 0.16 + 0.2 * talk, 0.1 + 0.5 * talk * (0.6 + 0.4 * sin(t * 1.9)), 0.35 + 0.8 * talk);
}

export default {
  id: 'camp',
  anchor: 'camp',
  lod: [2.6, 11],
  static(k, ctx, h) {
    const base = h.at.y,
      ground = (u, v) => ctx.terrain.heightAt(h.at.x + u, h.at.z + v) - base,
      ink = regions(ctx);
    k.at([0, 0, 0], [0, -h.at.h, 0], () => {
      site(k, ground, ink);
      if (!k.d) for (const { u, v, h: turn, seat, seed, as, scale = 1, fine, ...look } of WHO) peg(k, { at: [u, ground(u, v), v], h: turn, seed, as, scale, move: seat ? 'sit' : 'stand', o: { h: seat && seat / scale }, ...look }); // prettier-ignore
    });
  },

  setup(ctx, h) {
    const { x: X, y: Y, z: Z, h: H } = h.at,
      ground = (u, v) => ctx.terrain.heightAt(X + u, Z + v) - Y,
      /** From map axes about the anchor into the world, and into the frame of the piece. */
      world = (u, y, v, out = new Vector3()) => out.set(X + u, Y + y, Z + v),
      here = (u, y, v) => [u * cos(H) - v * sin(H), y, u * sin(H) + v * cos(H)],
      G = ground(...FIRE),
      fire = world(FIRE[0], G + 0.1, FIRE[1]);
    regions(ctx);
    const cast = new Cast(() => p, 0, WHO.map(({ u, v, h: _, seat, ...who }) => who)); // prettier-ignore
    const p = new Puppets(ctx, {
      name: 'camp:life',
      bones: B.all,
      sphere: new Sphere(world(FIRE[0], 0.2, FIRE[1]), 0.62),
      build(k) {
        cast.build(k);
        if (!k.d) return;
        TONGUES.forEach((_, i) => onBone(k, B.flame + i, () => tongue(k, i)));
        for (let i = 0; i < SPARKS; i++) onBone(k, B.spark + i, () => spark(k));
        onBone(k, B.pot, () => kettle(k));
        onBone(k, B.ladle, () => ladle(k));
        CUPS.forEach((c, i) => onBone(k, B.cup + i, () => cup(k, c)));
        onBone(k, B.dog, () => dog(k));
        onBone(k, B.head, () => dogHead(k));
      },
    });
    const M = new Matrix4(),
      v = new Vector3(),
      w = new Vector3(),
      wind = new Vector3(),
      dice = rng('camp'),
      set = (bone, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => p.move(bone, compose(place3(x, y, z), turn3(rx, ry, rz), s, M)),
      snd = (name, at, o) => ctx.audio.play(name, { at: at.toArray(), ...o });

    // ---- the talk ----------------------------------------------------------------------------------------------------------------------------
    // One of them talks and the others look at him. Then somebody else has something to say. Now and then they all laugh.
    const folk = WHO.map((who, i) => ({
      ...who,
      i,
      at: world(who.u, ground(who.u, who.v), who.v),
      look: 0,
      nod: 0,
      talk: 0,
      laugh: 0,
      to: null,
      turn: 0,
      warm: 0,
      sip: 0,
      next: 4 + i * 5,
    }));
    let speaker = TELLER,
      word = 12,
      joke = 30,
      fun = 0;
    const head = (f, out) => out.set(f.at.x, f.at.y + (f.seat ? f.seat + 0.19 : 0.34) * (f.scale ?? 1), f.at.z);
    function talk(dt, t) {
      if ((word -= dt) < 0) {
        const others = [TELLER, 0, TELLER, COOK, NEIGHBOUR, 2].filter((i) => i !== speaker);
        speaker = others[Math.floor(dice() * others.length)];
        word = speaker === TELLER ? 14 + dice() * 14 : 5 + dice() * 8;
      }
      if ((joke -= dt) < 0) {
        joke = 38 + dice() * 45;
        fun = 2.6;
        word = max(word, 4);
      }
      fun = max(0, fun - dt);
      for (const f of folk) {
        const talks = f.i === speaker && !fun ? 1 : 0;
        // whom does he look at? The one who talks, and sometimes the fire. Whoever talks looks round
        if ((f.turn -= dt) < 0) {
          f.turn = talks ? 1.8 + dice() * 2.6 : 3 + dice() * 5;
          const some = folk[Math.floor(dice() * N)];
          f.to = guest.is > 0 && guest.t < 7 ? 'guest' : talks ? (some === f ? null : some) : dice() < 0.3 ? null : folk[speaker];
        }
        if (f.to === f) f.to = null;
        if (f.to === 'guest') v.copy(ctx.camera.position);
        else if (f.to) head(f.to, v);
        else v.copy(fire);
        head(f, w);
        const dx = v.x - w.x,
          dz = v.z - w.z,
          a = atan2(dx, dz) - f.h;
        f.look = damp(f.look, clamp(atan2(sin(a), cos(a)), -1.25, 1.25), 3, dt);
        f.nod = damp(f.nod, clamp(-atan2(v.y - w.y, hypot(dx, dz)) * 0.8, -0.35, 0.5), 3, dt);
        f.talk = damp(f.talk, talks, 2.5, dt);
        f.laugh = damp(f.laugh, fun > 0.35 + 0.12 * f.i && fun < 2.4 ? 1 : 0, 5, dt);
        // now and then a sip
        if ((f.next -= dt) < 0) f.next = 13 + dice() * 19;
        f.sip = damp(f.sip, f.next < 1.5 && !talks && !fun ? 1 : 0, 4, dt);
      }
    }

    // ---- somebody comes across the bridge ----------------------------------------------------------------------------------------------------
    /** is: 0 nobody, 1 there is room. t: since when. Then the neighbour's cup stands where you sit. */
    const guest = { is: 0, t: 0, near: 0, away: 0, shift: 0, set: 0, asked: false };
    const dark = () => ctx.u.uLamp.value > 0.5;
    function welcome() {
      Object.assign(guest, { is: 1, t: 0, away: 0 });
      for (const f of folk) f.turn = 0.12 * f.i;
      word = max(word, 6);
      fun = 0;
    }
    function visit(dt) {
      const far = ctx.camera.position.distanceTo(fire);
      if (!guest.is) {
        guest.near = far < 1.75 && dark() && h.shown > 0 ? guest.near + dt : max(0, guest.near - 2 * dt);
        guest.shift = damp(guest.shift, 0, 1.5, dt);
        guest.set = damp(guest.set, 0, 3, dt);
        if (guest.near > 0.9) welcome();
        return;
      }
      const was = guest.t,
        at = (q) => was < q && guest.t >= q;
      guest.t += dt;
      guest.shift = smoothstep(0.7, 2.5, guest.t);
      guest.set = smoothstep(4.1, 5, guest.t);
      if (at(0.8)) snd('step.snow', folk[NEIGHBOUR].at, { gain: 0.4, caption: 'Somebody moves over. There is room by the fire' });
      if (at(3.1)) {
        const [u, y, q] = free(0.02);
        ctx.vapour.puff({
          at: world(u, y, q, v).toArray(),
          count: 7,
          size: 0.018,
          spread: 0.07,
          color: 'snow',
          seconds: 1.1,
          opacity: 0.7,
        });
        snd('brush', v, { gain: 0.35 });
      }
      if (at(2.6)) ctx.discover('elbow-camp');
      if (at(5)) {
        snd('wood.knock', folk[NEIGHBOUR].at, { gain: 0.16, rate: 1.5 });
        snd('spark', fire, { gain: 0.3 });
        blaze = max(blaze, 1.5);
      }
      warmth.set({ rate: guest.t > 5 && h.shown > 0 ? 3 : 0 });
      // when you have been gone for a while the log looks as it did before
      guest.away = far > 5 || !dark() ? guest.away + dt : 0;
      if (guest.away > 20) {
        guest.is = guest.near = 0;
        warmth.set({ rate: 0 });
      }
    }
    /** The free place on the log, so high above it. */
    const free = (up = 0) => {
      const s = on(1, FREE);
      return [s.u, ground(s.u, s.v) + SEAT + up, s.v];
    };

    // ---- everybody ------------------------------------------------------------------------------------------------------------------------------
    const hold = [0, 0.186, 0.082];
    function people(dt, t) {
      for (const f of folk) {
        const s = cast.people[f.i].size,
          seat = f.seat / s,
          low = f.seat ? seat - 0.165 : 0,
          o = { h: seat, look: f.look, nod: f.nod, talk: f.talk, laugh: f.laugh, seed: (f.seed * 0.618) % 1 };
        let R = null,
          L = null,
          { x, y, z } = f.at,
          move = sitting;
        const mug = [0, null, 1, 2, null][f.i];
        if (mug != null) {
          // both hands round the cup, and up to the mouth
          const lift = f.sip,
            my = lerp(hold[1] + low + 0.035, 0.338 + low, lift),
            mz = lerp(hold[2], 0.064, lift);
          o.talk *= 0.25;
          o.nod = lerp(o.nod, -0.12, lift);
          R = [-0.018, my, mz];
          L = [0.018, my, mz];
          let cx = 0,
            cy = my - 0.013,
            cz = mz + 0.004,
            tip = -0.75 * lift;
          if (f.i === NEIGHBOUR) {
            // three little hops along the log
            const u = guest.shift,
              hop = guest.is ? abs(sin(u * PI * 3)) * 0.011 * (u < 1 ? 1 : 0) : 0,
              a = on(1, lerp(STAY, MOVED, u));
            f.at.set(X + a.u, Y + ground(a.u, a.v), Z + a.v);
            ({ x, y, z } = f.at);
            y += hop;
            o.lean = -0.12 * sin(u * PI) * guest.is;
            const sweep = guest.is ? smoothstep(2.5, 2.9, guest.t) * (1 - smoothstep(3.7, 4, guest.t)) : 0,
              give = guest.set;
            // where the free place is, seen from him: at his right hand
            const to = [(-(MOVED - FREE) * u) / s, seat + 0.012, 0.004];
            if (sweep > 0)
              R = [lerp(R[0], to[0] + 0.03 + 0.045 * sin(guest.t * 9), sweep), lerp(R[1], to[1] + 0.012, sweep), lerp(R[2], 0.02, sweep)];
            if (give > 0) {
              const back = smoothstep(5, 5.8, guest.t) * guest.is;
              const over = 0.05 * sin(PI * give);
              cx = lerp(0, to[0], give);
              cy = lerp(cy, to[1] - 0.012, give) + over;
              cz = lerp(cz, to[2], give);
              tip = 0;
              // the hand goes with the cup, and then back to the fire
              R = back < 1 ? [lerp(cx + 0.02, -0.05, back), lerp(cy + 0.016, 0.2 + low, back), lerp(cz + 0.01, 0.105, back)] : null;
              L = give < 0.5 ? L : null;
              o.warm = back;
            }
          }
          const m = cast.base[f.i];
          cast.put(f.i, { x, y, z, h: f.h, move, t, o: { ...o, swing: f.i === 2 ? 1 : 0 }, R, L });
          v.set(cx, cy, cz).applyMatrix4(m);
          set(B.cup + mug, v.x, v.y, v.z, tip, f.h, 0);
          continue;
        }
        if (f.i === COOK) {
          // the ladle goes round in the pot. Sometimes it has to be tasted
          const taste = cookTaste(dt),
            a = t * 1.3,
            px = 0.018 * sin(a),
            pz = 0.25 / s + 0.016 * cos(a),
            tip = [lerp(px, 0.002, taste), lerp(0.148, 0.336, taste), lerp(pz, 0.07, taste)],
            grip = [lerp(-0.03 + px * 0.4, -0.1, taste), lerp(0.262, 0.318, taste), lerp(pz - 0.075, 0.155, taste)];
          move = cooking;
          o.nod = lerp(max(o.nod, 0.12 + 0.22 * (1 - f.talk)), -0.05, taste);
          cast.put(f.i, { x, y, z, h: f.h, move, t, o, R: grip });
          // from the hand to the bowl
          const m = cast.base[f.i];
          v.set(...grip).applyMatrix4(m);
          w.set(...tip)
            .applyMatrix4(m)
            .sub(v);
          p.move(B.ladle, aimDown(M, w.normalize(), v));
          continue;
        }
        o.warm = 0.9 * (1 - f.talk) * smoothstep(-0.3, 0.5, sin(t * 0.13 + 1));
        cast.put(f.i, { x, y, z, h: f.h, move, t, o });
      }
    }
    const _y = new Vector3(),
      _x = new Vector3(),
      _z = new Vector3();
    /** A frame whose -y runs along `dir`. */
    function aimDown(out, dir, at) {
      _y.copy(dir).negate();
      _z.set(0, 1, 0).addScaledVector(_y, -_y.y).normalize();
      _x.crossVectors(_y, _z).normalize();
      return out.makeBasis(_x, _y, _z).setPosition(at);
    }
    const taster = { t: 0, next: 22 };
    function cookTaste(dt) {
      if ((taster.next -= dt) < 0) {
        taster.next = 40 + dice() * 40;
        taster.t = 0.0001;
      }
      if (!taster.t) return 0;
      taster.t += dt;
      if (taster.t > 3.4) {
        taster.t = 0;
        return 0;
      }
      return smoothstep(0, 0.8, taster.t) * (1 - smoothstep(2.4, 3.3, taster.t));
    }

    // ---- the fire --------------------------------------------------------------------------------------------------------------------------------
    let blaze = 1,
      light = null;
    const flies = Array.from({ length: SPARKS }, () => ({ t: 9, long: 1, x: 0, z: 0, sx: 0, sz: 0, high: 0 }));
    let ember = 1;
    const fly = (n) => {
      for (const s of flies) {
        if (n <= 0) return;
        if (s.t < s.long) continue;
        n--;
        const a = dice() * TAU;
        Object.assign(s, { t: -0.25 * dice(), long: 1.1 + dice() * 1.1, x: sin(a) * 0.025, z: cos(a) * 0.025, sx: dice.range(-0.06, 0.06), sz: dice.range(-0.06, 0.06), high: 0.22 + 0.25 * dice(), sway: dice() * TAU }); // prettier-ignore
      }
    };
    function burn(dt, t) {
      const q = t * (ctx.calm ? 0.8 : 1.5),
        e = ctx.shaker.energy;
      blaze = damp(blaze, 1 - 0.55 * min(1, e), blaze > 1 ? 0.35 : 2, dt);
      ctx.wind.at(fire.x, fire.y, fire.z, wind);
      const lx = clamp(wind.x * 0.12, -0.35, 0.35),
        lz = clamp(wind.z * 0.12, -0.35, 0.35);
      TONGUES.forEach(([x, z, , , lean], i) => {
        const n = noise3(q * 1.6 + i * 7.3, i * 3.1, 0.5),
          m = noise3(q * 1.1 + i * 2.7, 4.2, i * 1.9),
          s = i ? blaze * (0.62 + 0.72 * n) : min(1.15, blaze * (0.7 + 0.5 * n)),
          r = hypot(x, z) || 1;
        set(B.flame + i, fire.x + x, fire.y - 0.088, fire.z + z, lz + 0.3 * (m - 0.5) + (lean * z) / r, 0, -lx - 0.3 * (n - 0.5) - (lean * x) / r, size3(0.85 + 0.35 * m, s, 0.85 + 0.35 * m)); // prettier-ignore
      });
      if ((ember -= dt) < 0) {
        ember = 1.2 + dice() * 3;
        fly(1);
      }
      flies.forEach((s, i) => {
        s.t += dt;
        const u = s.t / s.long;
        if (u < 0 || u >= 1) return p.hide(B.spark + i);
        set(B.spark + i, fire.x + s.x + (s.sx + wind.x * 0.05) * u + 0.012 * sin(s.t * 6 + s.sway), fire.y + 0.02 + s.high * (1 - (1 - u) ** 1.7), fire.z + s.z + (s.sz + wind.z * 0.05) * u + 0.012 * cos(s.t * 5 + s.sway), 0, 0, 0, 0.35 + 0.65 * (1 - u)); // prettier-ignore
      });
      set(
        B.pot,
        fire.x,
        fire.y - 0.1 + HOOK,
        fire.z,
        0.03 * sin(t * 1.1) + 0.05 * e * sin(t * 5),
        0.25 * sin(t * 0.23),
        0.025 * sin(t * 0.9 + 1) + 0.05 * e * cos(t * 4.4),
      );
      // its light on faces and canvas. There are only four of these in the world: borrow one while somebody is here
      const near = h.shown > 0 && ctx.camera.position.distanceTo(fire) < 5.5;
      if (near) light ??= ctx.lights.glow();
      else if (light) light = void light.off() ?? null;
      const k = (0.18 + 0.82 * ctx.u.uLamp.value) * blaze * (0.82 + 0.3 * noise3(q * 1.3, 1.7, 0));
      light?.set(fire.x, fire.y + 0.07, fire.z, 0.72, 0.95 * k, 0.45 * k, 0.15 * k);
    }

    // ---- the dog ------------------------------------------------------------------------------------------------------------------------------------
    const pup = { up: 0, awake: 0, yaw: 0, ear: 0 },
      lair = world(DOG.at[0], ground(...DOG.at), DOG.at[1]);
    function sleep(dt, t) {
      pup.awake = max(0, pup.awake - dt);
      pup.up = damp(pup.up, pup.awake > 0.6 ? 1 : 0, 3.2, dt);
      const breath = 1 + 0.03 * sin(t * 1.25) * (1 - 0.5 * pup.up);
      set(B.dog, lair.x, lair.y, lair.z, 0, DOG.h, 0, size3(1, breath, 1));
      const [nx, ny, nz] = NECK,
        c = cos(DOG.h),
        s = sin(DOG.h),
        x = lair.x + nx * c + nz * s,
        z = lair.z - nx * s + nz * c,
        dx = ctx.camera.position.x - x,
        dz = ctx.camera.position.z - z,
        a = atan2(dx, dz) - DOG.h - 0.35;
      pup.yaw = damp(pup.yaw, pup.awake ? clamp(atan2(sin(a), cos(a)), -1.4, 1.4) : 0, 3, dt);
      // asleep the chin lies on the paw, and the head follows the round of the back
      set(
        B.head,
        x,
        lair.y + ny * breath + 0.017 * pup.up - 0.008,
        z,
        lerp(0.34, -0.3, pup.up),
        DOG.h + lerp(-0.55, 0.35 + pup.yaw, pup.up),
        lerp(0.18, 0.1 * sin(t * 0.9), pup.up),
      );
    }

    // ---- smoke, light, sound, solids ------------------------------------------------------------------------------------------------------------------
    const smokes = TIPIS.filter((q) => q.smoke).map(
        ({ at: [a, b], high, turn }) =>
        ctx.vapour.plume({ at: world(a - sin(turn) * 0.045, ground(a, b) + high + 0.05, b - cos(turn) * 0.045).toArray(), rise: 0.85, size: 0.05, rate: 2.6, color: 'snowShade', opacity: 0.26, spread: 0.22 }), // prettier-ignore
      ),
      reek = ctx.vapour.plume({
        at: world(FIRE[0], G + 0.24, FIRE[1]).toArray(),
        rise: 0.5,
        size: 0.028,
        rate: 2.2,
        color: 'snowShade',
        opacity: 0.12,
        spread: 0.2,
      }),
      warmth = ctx.vapour.plume({
        at: world(...free(0.03)).toArray(),
        rise: 0.12,
        size: 0.011,
        rate: 0,
        color: 'canvas',
        opacity: 0.3,
        spread: 0.1,
      }),
      crackle = ctx.audio.loop('fire', { at: fire.toArray(), gain: 0.5 });
    h.lamp({ at: here(FIRE[0], G + 0.12, FIRE[1]), color: 'ember', power: 1.35, radius: 0.95 });
    TIPIS.forEach(({ at: [a, b], r, turn }) =>
      h.lamp({ at: here(a + sin(turn) * r * 1.15, 0.12, b + cos(turn) * r * 1.15), color: 'amber', power: 0.75, radius: 0.6 }),
    );
    for (const f of folk) h.solid({ type: 'cyl', at: here(f.u, 0, f.v), r: 0.06, h0: 0, h1: 0.36 * (f.scale ?? 1) });

    const hearth = world(FIRE[0] + 0.04, G + 0.17, FIRE[1]).toArray(),
      ring = world(0.3, 0.36, 0).toArray(),
      porch = world(0.28, 0.42, 0.32).toArray();
    // ---- to touch ------------------------------------------------------------------------------------------------------------------------------------------
    h.touch({
      id: 'camp-fire',
      name: 'The fire',
      meaning: 'People met here, where the Elbow joins the Bow, long before there was a city.',
      at: here(FIRE[0], G + 0.1, FIRE[1]),
      r: 0.1,
      order: 28,
      // by day from the side of the glass; after dark as one comes from the bridge, with the free place on the log in sight
      focus: () => ({
        ...(dark() || guest.asked ? { dist: 1.35, az: 2.15, el: 0.42 } : { dist: 1.35, az: -0.35, el: 0.24 }),
        aim: hearth,
        clear: 0.5,
      }),
      act() {
        // somebody pokes it, and it answers
        blaze = 1.9;
        fly(SPARKS);
        snd('wood.knock', fire, { gain: 0.3, rate: 0.8 });
        snd('spark', fire, { gain: 0.5, delay: 0.08, caption: 'The fire crackles and sparks fly up' });
        for (const f of folk) Object.assign(f, { to: null, turn: 1.4 + 0.3 * f.i });
      },
    });
    h.touch({
      id: 'tipis',
      name: 'The tipis',
      meaning: 'Real designs belong to families, so these are left plain.',
      at: here(TIPIS[0].at[0], 0.42, TIPIS[0].at[1]),
      r: 0.24,
      order: 29,
      // from the river all three stand in a row; a narrow frame has room for one, so it gets the one with the open door
      focus: ({ camera }) =>
        camera.aspect < 0.8
          ? { dist: 1.05, az: -0.72, el: 0.12, aim: porch, clear: 0.6 }
          : { dist: 2.75, az: 2.4, el: 0.19, aim: ring, clear: 0.5 },
      act() {
        for (const { at: [a, b], high, turn } of TIPIS.filter((q) => q.smoke)) // prettier-ignore
          ctx.vapour.puff({ at: world(a - sin(turn) * 0.045, ground(a, b) + high + 0.06, b - cos(turn) * 0.045, v).toArray(), count: 6, size: 0.055, spread: 0.1, color: 'snowShade', seconds: 2.6, opacity: 0.4 }); // prettier-ignore
        ctx.audio.play('whoosh', { at: fire.toArray(), gain: 0.12, rate: 0.7, caption: 'Smoke rises from the tops of the tipis' });
      },
    });
    h.touch({
      id: 'camp-pot',
      name: 'The pot',
      meaning: 'There is enough for whoever comes across the little bridge.',
      at: here(FIRE[0], G + HOOK - 0.075, FIRE[1]),
      r: 0.045,
      focus: { dist: 0.85, az: -0.25, el: 0.42, clear: 0.3 },
      act() {
        if (!taster.t) taster.t = 0.0001;
        ctx.vapour.puff({
          at: world(FIRE[0], G + 0.18, FIRE[1], v).toArray(),
          count: 6,
          size: 0.024,
          spread: 0.07,
          color: 'canvas',
          seconds: 1.6,
          opacity: 0.45,
        });
        snd('steam', fire, { gain: 0.25, caption: 'The cook tastes the soup and nods' });
      },
    });
    h.touch({
      id: 'camp-dog',
      name: 'The dog by the fire',
      meaning: 'It has heard all the stories and still comes every night.',
      at: here(DOG.at[0], 0.035, DOG.at[1]),
      r: 0.06,
      focus: { dist: 0.6, az: 2.65, el: 0.5, clear: 0.25 },
      act() {
        pup.awake = 4.5;
        snd('hound.bark', lair, { gain: 0.12, rate: 0.9, caption: 'The dog lifts its head, looks at you, and goes back to sleep' });
      },
    });
    ctx.eggs.define('elbow-camp', async () => {
      if (!dark()) ctx.sky.shift(20.6, 3.5);
      guest.asked = true;
      await ctx.rig.focusOn('camp-fire', { seconds: 4 });
      guest.asked = false;
      if (!guest.is) welcome();
    });

    let settled = false;
    const live = (dt, t) => {
      visit(dt);
      talk(dt, t);
      people(dt, t);
      burn(dt, t);
      sleep(dt, t);
    };
    Object.assign(h.api, { welcome });
    return {
      update(dt, t) {
        const d = h.shown,
          near = d > 0;
        if (p.detail !== (near ? d : -1)) p.show(near ? d : -1);
        if (near) {
          settled = true;
          live(dt, t);
        } else if (!settled) {
          settled = true;
          live(0, t);
        } else if (light) light = void light.off() ?? null;
      },
      dispose() {
        for (const q of [...smokes, reek, warmth, crackle]) q.stop();
        light?.off();
        p.dispose();
      },
    };
  },
};
