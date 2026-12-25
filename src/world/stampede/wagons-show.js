import { Matrix4, Quaternion, Euler, Sphere, Vector3 } from 'three';
import { ANCHORS, DOME, GROUND } from '../../core/layout.js';
import { Kit } from '../../core/kit.js';
import { TAU, angleDelta, clamp, damp, lerp, smoothstep } from '../../core/random.js';
import { sight } from '../../core/sight.js';
import { flags } from '../../core/flags.js';
import { Bodies, Joints } from '../creatures/lib/crowd.js';
import { MOVES } from '../people/moves.js';
import { Puppets, onBone } from './lib/puppets.js';
import { Cast } from './lib/cast.js';
import { BULB, HORN, TEAMS, bulb, horn, ink as barnInk } from './barns.js';
import { BIT, BONES, SEAT, falls, gallop, stabled } from './wagons-horse.js';
import { PART, W, build, drum, ink, post } from './wagons.js';
import { LINE, TEAM, TURN, angleAt, inZone, place } from './wagons-race.js';

// Everything one sees of the chuckwagons, wherever the race (wagons-race.js) has them just now: fifteen horses in one draw call (creatures/lib/crowd.js); three wagons, their
// stoves and reins, six barrels, six people, the banner and the klaxon in another one (lib/puppets.js).
//
//   show.update(dt, t)   moves everybody      show.draw()   chooses how finely they are drawn, before the picture
//   show.bow             0..1: the horses have heard something and cannot wait
const { sin, cos, PI, atan2, hypot, min, max, floor, abs, sqrt } = Math;
const SIDE = 0.086, //                half the way between two horses of a pair
  DRUM = 3 * PART.all,
  GATE = DRUM + 6,
  KLAXON = GATE + 1,
  SQUEEZE = KLAXON + 1,
  MEN = SQUEEZE + 1,
  ALL = MEN + Cast.count(6),
  IDS = TEAMS.map((t) => `wagons:${t.id}`),
  STAND = { d: 1.475, side: -0.255 }, // where an outrider waits on foot: behind his horse, beside the rack
  STOVE = { d: 1.475, side: -0.158 },
  // four horses of a team are not four copies
  TONES = [[1, 1, 1], [0.9, 0.9, 0.93], [0.96, 0.92, 0.88], [0.84, 0.84, 0.86]], // prettier-ignore
  HOOF = [['heelL', [0.046, 0, -0.14]], ['heelR', [-0.046, 0, -0.14]], ['pasL', [0.041, 0, 0.126]], ['pasR', [-0.041, 0, 0.126]]], // prettier-ignore       in the order of FALLS
  NOSTRIL = [0.014, 0.405, 0.335];
const DRIVERS = [
    { seed: 214, as: 'western', hatColor: 'felt', top: 'vest', topColor: 'turquoise', beard: 'moustache', locks: 'short', fine: true },
    { seed: 87, as: 'western', hatColor: 'leatherDark', top: 'shirt', topColor: 'amber', locks: 'braids', beard: '', scarf: 'riverBlue', fine: true },
    { seed: 161, as: 'western', hatColor: 'ink', top: 'coat', topColor: 'pineLight', beard: 'full', locks: 'short', fine: true },
  ],
  RIDERS = [
    { seed: 33, as: 'western', hatColor: 'canvasDark', top: 'shirt', topColor: 'turquoise', legColor: 'denim', size: 0.96, fine: true },
    { seed: 412, as: 'western', hatColor: 'leather', top: 'shirt', topColor: 'riverBlue', legColor: 'ink', size: 0.94, fine: true },
    { seed: 75, as: 'western', hatColor: 'weathered', top: 'vest', topColor: 'pineLight', legColor: 'denim', size: 0.97, fine: true },
  ];

const _q = new Quaternion(),
  _e = new Euler(0, 0, 0, 'YXZ'),
  _p = new Vector3(),
  _s = new Vector3(1, 1, 1),
  _m = new Matrix4(),
  _n = new Matrix4(),
  _d = new Vector3(),
  _a = new Vector3(),
  _b = new Vector3(),
  Z = new Vector3(0, 0, 1),
  ONE = new Vector3(1, 1, 1);
const set = (m, x, y, z, h = 0, rx = 0, rz = 0) => m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, h, rz, 'YXZ')), ONE);
/** Twelve numbers that put a horse into the world: turned by h, tilted by rx, leaning by rz. */
function twelve(o, x, y, z, h, rx, rz) {
  const cx = cos(rx), sx = sin(rx), cy = cos(h), sy = sin(h), cz = cos(rz), sz = sin(rz); // prettier-ignore
  o[0] = cy * cz + sy * sx * sz; o[1] = sy * sx * cz - cy * sz; o[2] = sy * cx; o[3] = x; // prettier-ignore
  o[4] = cx * sz; o[5] = cx * cz; o[6] = -sx; o[7] = y; // prettier-ignore
  o[8] = cy * sx * sz - sy * cz; o[9] = sy * sz + cy * sx * cz; o[10] = cy * cx; o[11] = z; // prettier-ignore
  return o;
}

// ---- how the people move -----------------------------------------------------------------------------------------------------------------
/** On the box: the elbows give with the mouths of the horses, and he leans into it when they run. k: how fast, hail: 0..1 a hand goes up. */
function drive(b, t, { k = 0, seed = 0 }) {
  MOVES.sit(b, t, { seed, h: 0.165 });
  b.hips.y += 0.004 * k * sin(t * 13);
  b.chest.rx = 0.05 + 0.3 * k;
  b.head.rx = -0.04 - 0.24 * k;
  b.legL.rx += 0.25;
  b.legR.rx += 0.25;
  b.shinL.rx -= 0.4;
  b.shinR.rx -= 0.4;
}
/** One figure turns into another. */
const J0 = {},
  J1 = {};
for (const J of [J0, J1]) for (const n of ['root', 'hips', 'chest', 'head', 'armL', 'foreL', 'armR', 'foreR', 'legL', 'shinL', 'legR', 'shinR']) J[n] = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }; // prettier-ignore
const clean = (J) => {
  for (const n in J) {
    const j = J[n];
    j.x = j.y = j.z = j.rx = j.ry = j.rz = 0;
  }
  return J;
};
function between(b, f0, f1, k) {
  f0(clean(J0));
  f1(clean(J1));
  for (const n in J0) for (const c in J0[n]) b[n][c] = lerp(J0[n][c], J1[n][c], k);
}
/** In the saddle at a gallop: out of the seat, over the neck, a loose rein. */
function gallops(b, t, k) {
  MOVES.ride(b, t, { k: 0.5 + k });
  b.hips.y += 0.012 * k;
  b.chest.rx += 0.42 * k;
  b.head.rx -= 0.34 * k;
  b.armL.rx = -0.75;
  b.armR.rx = -0.75;
  b.foreL.rx = b.foreR.rx = -0.75 + 0.1 * k * sin(t * TAU);
}
/** What an outrider does. v: 0 on foot .. 1 in the saddle; between them a run and a leap over the croup, legs wide. */
function outrider(b, t, { v = 0, k = 0, stride = 0, seed = 0, bend = 0, hat = 0 }) {
  if (v >= 1) gallops(b, stride, k);
  else if (v > 0.42)
    between(b, (j) => gallops(j, stride, k), (j) => { MOVES.cheer(j, 0, { k: 0 }); j.legL.rx = j.legR.rx = 0.25; j.legL.rz = 0.75; j.legR.rz = -0.75; j.shinL.rx = j.shinR.rx = 0.35; j.chest.rx = 0.35; j.armL.rz = 0.35; j.armR.rz = -0.35; j.armL.rx = j.armR.rx = -1.5; }, sin(PI * clamp((v - 0.42) / 0.58))); // prettier-ignore
  else if (v > 0) MOVES.run(b, v * 5);
  else {
    MOVES.stand(b, t, { seed });
    // down for the stove
    b.chest.rx += 0.75 * bend;
    b.hips.y -= 0.045 * bend;
    b.legL.rx -= 0.55 * bend;
    b.legR.rx -= 0.55 * bend;
    b.shinL.rx += 1.0 * bend;
    b.shinR.rx += 1.0 * bend;
    b.head.rx -= 0.3 * bend;
  }
  if (hat > 0) {
    // hat off to whoever is watching
    b.armR.rz = lerp(b.armR.rz, -2.5, hat);
    b.foreR.rz = 0.5 * sin(t * 6) * hat;
  }
}

export class Show {
  constructor(ctx, race) {
    this.ctx = ctx;
    this.race = race;
    this.bow = 0;
    this.squeeze = 0;
    this.far = 9;
    this.frame = 0;
    this.near = false;
    const sphere = (this.sphere = new Sphere(new Vector3(DOME.x, GROUND + 0.5, DOME.z), 6.6));
    // ---- fifteen horses
    const take = (id, d) => {
        const made = ctx.works?.take(id, d);
        if (made) return made;
        const k = new Kit({ detail: d, name: id, skinned: true });
        stabled(k, id);
        return k.build();
      },
      design = (id) => ({ id, bones: BONES }),
      shapes = {},
      list = [];
    IDS.forEach((id) => {
      const team = design(id),
        own = design(`${id}-rider`);
      for (const d of [team, own]) shapes[d.id] = [0, 1, 2].map((n) => take(d.id, n));
      for (const tone of TONES) list.push({ design: team, tone });
      list.push({ design: own });
    });
    this.bodies = new Bodies(ctx, list, shapes, { material: ctx.mat.kit, sphere, name: 'wagons:horses', heroes: 2 });
    this.bodies.show(true);
    this.herd = list.map((_, i) => ({ i, joints: new Joints({ bones: BONES }), at: new Vector3(), h: 0, step: (i * 0.37) % 1, long: 1 + 0.045 * sin(i * 5.1), k: 0, g: 1, breath: 1 + ((i * 0.7) % 3), seed: ((i * 0.618) % 1) + 0.05 }));
    this.twelve = new Float64Array(12);
    // ---- wagons, barrels, people
    const I = ink(ctx),
      B = barnInk(ctx),
      p = (this.p = new Puppets(ctx, {
        name: 'barns:wagons',
        bones: ALL,
        sphere,
        build: (k) => {
          for (let i = 0; i < 3; i++) {
            build(k, i, i * PART.all, I);
            drum(k, i, DRUM + i * 2);
            drum(k, i, DRUM + i * 2 + 1);
          }
          onBone(k, GATE, () => post(k, I));
          onBone(k, KLAXON, () => horn(k, B));
          onBone(k, SQUEEZE, () => bulb(k));
          this.cast.build(k);
        },
      }));
    void p;
    this.wagons = TEAMS.map((_, i) => ({ i, roll: [0, 0, 0, 0], sway: 0, vs: 0, pitch: 0, vp: 0, box: new Matrix4(), at: new Vector3(), h: 0, was: null, shake: 0, trail: [0, 0] }));
    // hop: 0 where they are turned round .. 1 aside
    this.drums = Array.from({ length: 6 }, (_, i) => ({ team: i >> 1, s: i % 2 ? -1 : 1, hop: 0, x: 0, z: 0, tilt: 0 }));
    this.men = TEAMS.map(() => ({ aboard: 0, stove: 0, bend: 0, x: 0, z: 0, h: 0, sx: 0, sz: 0, hat: 0 }));
    this.home = 99; // seconds since the last race was over
    this.points = Array.from({ length: 14 }, () => ({ x: 0, z: 0 }));
    this.stands();
    this.fix();
  }
  /** Whatever never moves: the banner and the post of the klaxon. */
  fix() {
    const { ctx, p } = this,
      o = {},
      mid = (4.33 + 5.85) / 2;
    place(LINE, mid, o);
    p.move(GATE, set(_m, o.x, ctx.terrain.heightAt(o.x, o.z), o.z, LINE - PI / 2));
    const a = ANCHORS.barns,
      [x, z, h] = HORN,
      wx = a.x + x * cos(a.h) + z * sin(a.h),
      wz = a.z - x * sin(a.h) + z * cos(a.h);
    this.klaxon = new Vector3(wx, ctx.terrain.heightAt(wx, wz), wz);
    this.klaxonH = a.h + h;
    p.move(KLAXON, set(_m, wx, this.klaxon.y, wz, this.klaxonH));
    this.hornAt = new Vector3(BULB[0], BULB[1], BULB[2]).applyMatrix4(_m).toArray();
    this.press(0);
  }
  /** The bulb of the klaxon, 0 full of air .. 1 pressed together. */
  press(k) {
    set(_m, this.klaxon.x, this.klaxon.y, this.klaxon.z, this.klaxonH);
    _n.makeTranslation(BULB[0], BULB[1], BULB[2]);
    _m.multiply(_n).multiply(_n.makeScale(1 - 0.42 * k, 1 - 0.42 * k, 1 + 0.12 * k));
    this.p.move(SQUEEZE, _m);
  }
  /** Where the outriders and the barrels wait: written down whenever a new line stands. */
  stands() {
    const { race, points } = this,
      [a, b] = points;
    for (const o of race.teams) {
      const m = this.men[o.i];
      o.track.behind(o.q, STAND.d - 0.1, a);
      o.track.behind(o.q, STAND.d + 0.1, b);
      const h = atan2(a.x - b.x, a.z - b.z),
        x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2;
      m.x = x + cos(h) * STAND.side;
      m.z = z - sin(h) * STAND.side;
      m.sx = x + cos(h) * STOVE.side;
      m.sz = z - sin(h) * STOVE.side;
      m.h = h;
    }
  }
  /** The race is over and everybody stands in a new line. */
  rest() {
    this.stands();
    this.home = 0;
  }
  get settled() {
    return this.home > 3.4;
  }

  update(dt, t) {
    const { ctx, race } = this,
      { phase } = race;
    this.frame++;
    this.t = t;
    // from the desk nobody can tell whether a horse has shifted its weight: then only a few of them are moved in every frame
    const c = ctx.camera.position,
      still = phase === 'wait' && this.home > 3.6 && !this.bow && !this.squeeze;
    this.away = max(0, hypot(c.x + 5.1, c.y - GROUND, c.z + 0.6) - 2.6);
    this.home += dt;
    if (this.squeeze > 0) {
      this.squeeze = max(0, this.squeeze - dt * 1.7);
      this.press(sin(PI * min(1, this.squeeze)) ** 0.6);
    }
    this.start(dt);
    const lazy = still && this.away > 7 && !flags.still && this.frame > 3;
    for (let i = 0; i < 3; i++) if (!lazy || this.frame % 12 === i * 4) this.team(race.teams[i], race.riders[i], lazy ? dt * 12 : dt, t);
    this.barrels(dt);
  }
  /** The stove, the leap into the saddle, and both of them backwards when everybody is home. */
  start(dt) {
    const { race } = this,
      { t } = race;
    for (let i = 0; i < 3; i++) {
      const m = this.men[i],
        d = i * 0.07; // nobody is as quick as the others
      if (race.phase !== 'wait') {
        m.bend = smoothstep(0.0 + d, 0.16 + d, t) * (1 - smoothstep(0.26 + d, 0.5 + d, t));
        m.stove = clamp((t - 0.2 - d) / 0.46);
        m.aboard = clamp((t - 0.72 - d) / 0.8);
        m.hat = smoothstep(18, 18.6, t - i) * (1 - smoothstep(21, 21.6, t - i));
      } else if (this.home < 3.6) {
        const h = this.home - d;
        m.aboard = 1 - clamp((h - 0.5) / 0.9);
        m.bend = 0.6 * smoothstep(1.5, 1.8, h) * (1 - smoothstep(2.1, 2.4, h)) + smoothstep(2.3, 2.6, h) * (1 - smoothstep(2.8, 3.2, h));
        m.stove = 1 - clamp((h - 1.8) / 0.8);
        m.hat = 0;
      } else if (this.home < 90 || !m.set) {
        m.set = true;
        m.bend = m.stove = m.aboard = m.hat = 0;
      }
    }
    void dt;
  }

  team(o, r, dt, t) {
    const { ctx, points: P, herd, p, men, race } = this,
      { track, q } = o,
      w = this.wagons[o.i],
      first = o.i * PART.all,
      five = o.i * 5,
      ground = ctx.terrain,
      m = men[o.i],
      runs = race.phase !== 'wait',
      fresh = this.bow;
    // ---- the four before the wagon. P[0..5]: the noses and what lies before and behind each pair
    [-0.05, 0.19, 0.33, 0.47, 0.64, 0.78, 0.92, 1.03].forEach((d, i) => track.behind(q, d, P[i]));
    for (let j = 0; j < 4; j++) {
      const e = herd[five + j],
        n = j < 2 ? 1 : 4,
        s = j % 2 ? -SIDE : SIDE,
        a = P[n],
        b = P[n + 2],
        c = P[n + 1],
        h = atan2(a.x - b.x, a.z - b.z),
        ahead = P[n - 1],
        // the way bends: so do they
        turn = angleDelta(h, atan2(ahead.x - a.x, ahead.z - a.z));
      const x = c.x + cos(h) * s,
        z = c.z - sin(h) * s;
      this.horse(e, x, ground.heightAt(x, z), z, h, turn, o.v, o.moved * (1 - s * turn * 3), dt, t, runs ? (race.t < 1 ? 1 : 0) : fresh);
    }
    // ---- the outrider's own
    {
      const e = herd[five + 4];
      r.track.behind(r.q + 0.4, 0.26, P[8]);
      r.track.behind(r.q + 0.4, 0.54, P[9]);
      r.track.behind(r.q + 0.4, 0, P[10]);
      const a = P[8],
        b = P[9],
        h = atan2(a.x - b.x, a.z - b.z),
        x = (a.x + b.x) / 2,
        z = (a.z + b.z) / 2;
      this.horse(e, x, ground.heightAt(x, z), z, h, angleDelta(h, atan2(P[10].x - a.x, P[10].z - a.z)), r.v, r.moved, dt, t, runs && race.t < 2 ? 0.6 : fresh * 0.7);
    }
    // ---- the wagon: the rear axle follows the front one, and the front one the pole
    const F = track.behind(q, TEAM.fore, P[11]),
      R = track.behind(q, TEAM.rear, P[12]),
      yf = ground.heightAt(F.x, F.z),
      yr = ground.heightAt(R.x, R.z),
      h = atan2(F.x - R.x, F.z - R.z),
      hp = atan2(P[5].x - F.x, P[5].z - F.z),
      bend = angleDelta(h, hp),
      v = o.v;
    // springs under the box: it is thrown outward in a bend and shaken by the road
    w.shake += o.moved;
    const rough = min(1, v / 1.8),
      out = clamp(bend * v * v * 0.09, -0.14, 0.14),
      bump = rough * (0.02 * sin(w.shake * 17 + o.i) + 0.016 * sin(w.shake * 31 + o.i * 2)),
      nod = rough * (0.012 * sin(w.shake * 23 + o.i * 3) + 0.01 * sin(w.shake * 12.7)) - clamp((v - (w.v ?? v)) / max(dt, 0.008), -4, 4) * 0.012;
    w.v = v;
    for (let left = min(dt, 0.1); left > 1e-5; left -= 1 / 90) {
      const g = min(left, 1 / 90);
      w.vs += (260 * (out + bump - w.sway) - 13 * w.vs) * g;
      w.vp += (260 * (nod - w.pitch) - 13 * w.vp) * g;
      w.sway += w.vs * g;
      w.pitch += w.vp * g;
    }
    const lift = 0.0045 * rough * (sin(w.shake * 27 + o.i) + 0.6 * sin(w.shake * 43)),
      tilt = -atan2(yf - yr, W.base);
    set(w.box, R.x, yr + lift, R.z, h, tilt + w.pitch, w.sway * 0.55);
    w.at.set((F.x + R.x) / 2, (yf + yr) / 2, (F.z + R.z) / 2);
    w.h = h;
    p.move(first + PART.box, w.box);
    // the canvas comes after it, and shivers
    _m.copy(w.box).multiply(_n.makeTranslation(0, 0.168, 0));
    set(_n, 0, 0, 0, 0, w.pitch * 0.8 + rough * 0.012 * sin(t * 19 + o.i), w.sway * 0.9 + rough * 0.014 * sin(t * 15 + o.i * 2));
    _m.multiply(_n).multiply(_n.makeTranslation(0, -0.168, 0));
    p.move(first + PART.top, _m);
    p.move(first + PART.pole, set(_m, F.x, yf, F.z, hp, tilt));
    for (let i = 0; i < 4; i++) {
      const s = i % 2 ? -1 : 1,
        rear = i < 2,
        g = rear ? h : hp,
        c = rear ? R : F,
        size = rear ? W.rear : W.fore;
      w.roll[i] = (w.roll[i] + (o.moved * (1 - s * bend * 0.4)) / size) % TAU;
      p.move(first + PART.wheels + i, set(_m, c.x + cos(g) * W.wide * s, (rear ? yr : yf) + size, c.z - sin(g) * W.wide * s, g, w.roll[i]));
    }
    // ---- the stove goes from the snow into the rack
    _m.copy(w.box).multiply(_n.makeTranslation(...W.rack));
    if (m.stove < 1) {
      _a.setFromMatrixPosition(_m);
      _q.setFromRotationMatrix(_m);
      const k = smoothstep(0, 1, m.stove);
      _b.set(m.sx, ground.heightAt(m.sx, m.sz) - 0.004, m.sz).lerp(_a, k);
      _b.y += 0.13 * sin(PI * k);
      _m.compose(_b, _q, ONE);
    }
    p.move(first + PART.stove, _m);
    _d.setFromMatrixPosition(_m); // where his hands have to be
    // ---- the driver
    _a.set(...W.seat).applyMatrix4(w.box);
    const fast = smoothstep(0.7, 1.9, v),
      size = this.cast.people[o.i].size,
      pull = 0.016 * fast * sin(w.shake * TAU * 0.98),
      hail = !runs && this.away < 5 ? max(0, sin(t * 0.37 + o.i * 2.1)) ** 24 : 0;
    this.cast.put(o.i, {
      x: _a.x,
      y: _a.y - 0.165 * size,
      z: _a.z,
      h,
      lean: w.pitch * 0.6,
      move: drive,
      t: t + o.i * 7,
      o: this.driver ? Object.assign(this.driver, { k: fast }) : (this.driver = { k: fast }),
      L: put(this.hl ?? (this.hl = [0, 0, 0]), 0.027, 0.262 - 0.012 * fast, 0.1 + 0.035 * fast + pull),
      R: hail > 0.05 ? put(this.hr ?? (this.hr = [0, 0, 0]), lerp(-0.027, -0.12, hail), lerp(0.262, 0.46, hail), lerp(0.1, 0.03, hail)) : put(this.hr ?? (this.hr = [0, 0, 0]), -0.027, 0.262 - 0.012 * fast, 0.1 + 0.035 * fast - pull),
    });
    // ---- his reins: the left hand holds those of the two on the left
    for (let j = 0; j < 4; j++) {
      const left = j % 2 === 0;
      this.cast.point(o.i, left ? 'foreL' : 'foreR', left ? HAND_L : HAND_R, _a);
      const e = herd[five + j].joints.point('head', left ? BIT_R : BIT, this.bit ?? (this.bit = [0, 0, 0]));
      _b.set(e[0], e[1], e[2]);
      line(_m, _a, _b);
      p.move(first + PART.rein + j, _m);
    }
    this.outrider(o, r, m, t, fast);
    if (o.moved > 0) this.marks(o, w, R, h, dt);
  }

  /** He stands behind his horse; and when there is a race he throws the stove, runs, and leaps over the croup into the saddle. */
  outrider(o, r, m, t) {
    const { herd, cast, ctx } = this,
      i = 3 + o.i,
      e = herd[o.i * 5 + 4],
      size = cast.people[i].size,
      seat = e.joints.point('chest', SEAT, this.seat ?? (this.seat = [0, 0, 0])),
      u = m.aboard,
      up = clamp((u - 0.42) / 0.58),
      run = clamp(u / 0.42),
      y0 = ctx.terrain.heightAt(m.x, m.z),
      // the leap begins a step behind the tail
      jx = e.at.x - sin(e.h) * 0.36,
      jz = e.at.z - cos(e.h) * 0.36;
    let x, y, z, h;
    if (u < 0.42) {
      x = lerp(m.x, jx, run);
      z = lerp(m.z, jz, run);
      y = lerp(y0, ctx.terrain.heightAt(jx, jz), run);
      h = m.h + (PI / 2) * (1 - smoothstep(0, 0.5, run)); // he looks at the rack, then at his horse
    } else {
      const k = up;
      x = lerp(jx, seat[0], k);
      z = lerp(jz, seat[2], k);
      y = lerp(ctx.terrain.heightAt(jx, jz), seat[1] - 0.165 * size, smoothstep(0, 0.7, k)) + 0.17 * sin(PI * k);
      h = e.h;
    }
    const arg = this.arg ?? (this.arg = {}),
      k = smoothstep(0.8, 1.9, r.v);
    arg.v = u;
    arg.k = k;
    arg.stride = e.step;
    arg.bend = m.bend;
    arg.seed = e.seed;
    arg.hat = u >= 1 ? m.hat : !this.race.t || this.race.phase === 'wait' ? (this.away < 5 ? max(0, sin(t * 0.29 + o.i * 2.4)) ** 20 : 0) : 0;
    // both hands on the stove while it is on its way
    let R = null,
      L = null;
    if (u === 0 && m.stove < 1 && (m.bend > 0.1 || m.stove > 0)) {
      const dx = (_d.x - x) / size,
        dz = (_d.z - z) / size,
        dy = (_d.y - y) / size + 0.035,
        lx = dx * cos(h) - dz * sin(h),
        lz = dx * sin(h) + dz * cos(h);
      R = put(this.r ?? (this.r = [0, 0, 0]), lx - 0.034, dy, lz - 0.01);
      L = put(this.l ?? (this.l = [0, 0, 0]), lx + 0.034, dy, lz - 0.01);
    }
    cast.put(i, { x, y, z, h, move: outrider, t: t + i * 5, o: arg, R, L });
  }

  /** One horse at one place: v how fast, moved how far since the last time. */
  horse(e, x, y, z, h, turn, v, moved, dt, t, fresh) {
    const f = v < 2.2 ? 0.9 + 0.6 * v : 2.22,
      want = v < 0.03 ? 0 : clamp(v / f, 0, 1.1);
    e.k = dt > 0.2 ? want : damp(e.k, want, want > e.k ? 9 : 5, dt);
    e.g = dt > 0.2 ? 1 - smoothstep(1.15, 1.75, v) : damp(e.g, 1 - smoothstep(1.15, 1.75, v), 6, dt);
    const was = e.step;
    e.step += moved / (max(0.32, e.k) * 1.02 * e.long);
    e.at.set(x, y, z);
    e.h = h;
    e.v = v;
    const b = e.joints.rest(),
      lean = clamp(-turn * v * v * 0.13, -0.2, 0.2);
    gallop(b, e.step, { k: min(1.05, e.k), g: e.g, turn, seed: e.seed, time: t + e.i * 3.3, fresh });
    this.bodies.pose(e.i, e.joints, twelve(this.twelve, x, y, z, h, 0, -lean));
    if (e.k > 0.12 && moved > 0) this.hooves(e, was, dt);
    else if (v < 0.05 && this.away < 3.2 && (e.breath -= dt) < 0) {
      // warm breath on a cold day
      e.breath = 2.2 + 2.6 * abs(sin(t * 3 + e.i));
      const n = e.joints.point('head', NOSTRIL, this.hoof ?? (this.hoof = [0, 0, 0]));
      this.ctx.vapour.puff({ at: n, count: 3, size: 0.022, spread: 0.075, color: 'canvas', seconds: 1.3, opacity: 0.34 });
    }
  }
  hooves(e, was) {
    const { ctx } = this,
      at = this.hoof ?? (this.hoof = [0, 0, 0]);
    for (let l = 0; l < 4; l++) {
      const w = falls(l, e.g);
      if (floor(e.step - w) === floor(was - w)) continue;
      const [bone, p] = HOOF[l];
      e.joints.point(bone, p, at);
      ctx.snow.stamp({ x: at[0], z: at[2], r: 0.021, depth: 0.9, h: e.h, shape: 'hoof', side: l % 2 ? -1 : 1, cloven: false });
      this.falls = (this.falls ?? 0) + 1;
      if (e.v > 1.3 && this.falls % 3 === 0) ctx.vapour.puff({ at, count: 1, size: 0.045, spread: 0.1, color: 'snow', seconds: 0.75, opacity: 0.4 });
      if (this.onFall) this.onFall(e, l, at);
    }
  }
  /** Two ruts behind every wagon, and the powder that its wheels throw up. */
  marks(o, w, R, h) {
    const { ctx } = this,
      c = cos(h),
      s = sin(h);
    w.trail[0] += o.moved;
    w.trail[1] += o.moved;
    if (w.trail[0] > 0.042) {
      const n = min(4, floor(w.trail[0] / 0.042));
      w.trail[0] -= n * 0.042;
      for (let j = 0; j < n; j++) {
        const back = w.trail[0] + j * 0.042;
        for (const e of SIDES) ctx.snow.stamp({ x: R.x + c * W.wide * e - s * back, z: R.z - s * W.wide * e - c * back, r: 0.0155, depth: 0.8, shape: 'round', side: 1 });
      }
    }
    if (w.trail[1] > 0.21) {
      w.trail[1] = 0;
      if (o.v < 1.1) return;
      const e = (w.side = -(w.side ?? 1)),
        at = this.dust ?? (this.dust = [0, 0, 0]);
      at[0] = R.x + c * W.wide * e;
      at[1] = w.at.y + 0.02;
      at[2] = R.z - s * W.wide * e;
      ctx.vapour.puff({ at, count: 2, size: 0.06, spread: 0.15, color: 'snow', seconds: 0.95, opacity: 0.42 });
    }
  }

  /** They stand where the wagons turn; and when all have turned they hop off the course, and back again when all are home. */
  barrels(dt) {
    const { race, drums, ctx, p } = this,
      o = this.spot ?? (this.spot = { x: 0, z: 0 });
    for (let i = 0; i < 6; i++) {
      const d = drums[i],
        zone = race.teams[d.team].zone,
        aside = race.phase !== 'wait' && race.t > 5.0 + 0.11 * i ? 1 : 0,
        was = d.hop;
      if (race.phase === 'wait' && this.home < 0.5 + 0.12 * i) continue;
      d.hop = aside ? min(1, d.hop + dt * 1.6) : max(0, d.hop - dt * 1.6);
      if (was === d.hop && d.zone === zone && d.set) continue;
      // two small hops. After the race they belong to another place in the line, and nobody minds
      const u = d.hop * 2,
        f = u - floor(u),
        high = d.hop % 0.5 ? sin(PI * f) : 0;
      inZone(zone, TURN * d.s, 0.2 * d.hop, o);
      set(_m, o.x, ctx.terrain.heightAt(o.x, o.z) + 0.07 * high, o.z, angleAt(0) + i, 0.16 * high * (aside ? -1 : 1));
      const squash = 1 - 0.12 * (1 - high) * (d.hop % 0.5 ? 1 : 0);
      _m.multiply(_n.makeScale(1 / sqrt(squash), squash, 1 / sqrt(squash)));
      p.move(DRUM + i, _m);
      d.x = o.x;
      d.z = o.z;
      d.zone = zone;
      d.set = true;
      if (was > 0 && d.hop < 1 && floor(was * 2) !== floor(d.hop * 2)) {
        ctx.snow.stamp({ x: o.x, z: o.z, r: 0.05, depth: 0.7 });
        ctx.audio.play('drop', { at: [o.x, GROUND + 0.1, o.z], gain: 0.2, rate: 0.5 });
      }
    }
  }

  /** Before the picture: who is in it, and how finely. */
  draw() {
    const { ctx, bodies, herd, p, race } = this,
      s = sight(ctx),
      bias = ctx.quality.s.lodBias,
      { want } = bodies;
    let near = 99;
    for (let i = 0; i < 15; i++) {
      const { at } = herd[i],
        d = hypot(s.eye.x - at.x, s.eye.y - at.y - 0.25, s.eye.z - at.z);
      near = min(near, d);
      _a.set(at.x, at.y + 0.25, at.z);
      const was = bodies.level[i],
        ease = was > 0 ? 1.08 : 1;
      want[i] = !s.sees(_a, 0.42) ? -1 : d < 1.9 * bias * ease ? 2 : d < 7.5 * bias * ease ? 1 : 0;
    }
    bodies.arrange();
    // what is far away throws a shadow too small to be missed
    if (near < 17) bodies.shadow(0, 14);
    else bodies.shadow(1, 0);
    const level = near < 6.5 * bias ? 2 : near < 13 ? 1 : 0;
    if (p.detail !== level) p.show(level);
    void race;
  }
  dispose() {
    this.bodies.dispose();
    this.p.dispose();
  }
  // the people are asked for before the mesh that holds them exists
  get cast() {
    return (this._cast ??= new Cast(() => this.p, MEN, [...DRIVERS, ...RIDERS]));
  }
}
const HAND_L = [0.068, 0.18, 0],
  HAND_R = [-0.068, 0.18, 0],
  BIT_R = [-BIT[0], BIT[1], BIT[2]],
  SIDES = [-1, 1];
const put = (o, x, y, z) => {
  o[0] = x;
  o[1] = y;
  o[2] = z;
  return o;
};
/** A line one unit long along +z, stretched from a to b. */
function line(m, a, b) {
  _p.subVectors(b, a);
  const l = _p.length() || 1;
  _q.setFromUnitVectors(Z, _p.divideScalar(l));
  return m.compose(a, _q, _s.set(1, 1, l));
}
