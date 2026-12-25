import { DOME, RING } from '../../core/layout.js';
import { clamp, smoothstep } from '../../core/random.js';

// The course of the chuckwagon race, as plain numbers. Nothing here is drawn, so all of it can be tried out without a browser (wagons-race.test.js).
//
// Three teams wait one behind the other on the verge before the barns. At the horn each turns a figure-eight round its two barrels and leaves for the road round the
// Dome. Once round, and the first nose under the banner at the barns has won. Then they canter round once more to cool down, and line up in the order in which they came in.
//
//   c        how far round the road, from the banner, in units of its middle line. One lap is LAP
//   Track    the way of one team: at(q), and behind(q, d): the point that far behind the nose, measured along the way. Every horse and every axle has its own
//   pace(t)  how far the race has come t seconds after the horn         offset(role, S)   how far a team is ahead of or behind that
//   ROLES    who does what. 'lead' starts in front and tires; 'chase' takes over from it; 'last' comes from behind. Lead was first in the race before, so it is another's turn
//   Race     all of it together: three teams and their outriders, from the horn until they stand in line again
const { sin, cos, PI, hypot, min, max, floor, sqrt } = Math,
  RAD = PI / 180;
export const R0 = RING.r,
  LAP = 2 * PI * R0,
  LINE = -70 * RAD, //           the banner, seen from the middle of the Dome: 0 is the front, growing toward the right
  TURN = 0.4, //                 how wide they go round a barrel
  YARD = R0 + TURN, //           the line of the barrels
  VERGE = YARD + TURN, //        the line on which they wait
  ZONES = [-57, -75.1, -99.6].map((a) => a * RAD), //   front, middle, rear. Between the last two stands the ticket booth of the wheel
  EIGHT = 3 * PI * TURN,
  BEFORE = 0.1, //               the noses stand so far before the first turn
  OFF = [-125, -107].map((a) => R0 * (a * RAD - LINE)); //   where they leave the road for the verge when it is all over: past the corner of the last barn
/** Places along a team, measured from the noses of the leaders. */
export const TEAM = { lead: 0.33, wheel: 0.78, fore: 1.08, rear: 1.33, tail: 1.505, hip: 0.13 };
export const ROLES = ['lead', 'chase', 'last'];

export const place = (a, r, out) => {
  out.x = DOME.x + r * sin(a);
  out.z = DOME.z + r * cos(a);
  return out;
};
export const angleAt = (c) => LINE + c / R0;
/** From a zone's own measure (along the road, away from the Dome) into the world. */
export const inZone = (zone, along, out_, out) => place(ZONES[zone] + along / YARD, YARD + out_, out);
/** Where the way of a zone meets the road, and where its team has its noses while it waits. */
export const exitOf = (zone) => R0 * (ZONES[zone] - TURN / YARD - LINE),
  restOf = (zone) => R0 * (ZONES[zone] + (TURN - BEFORE) / YARD - LINE);

// How far in and how far out a pair of horses can go. The kerb and the lamps are inside, the hat, the Tower and the platform of the train outside.
//   degrees, inner lane, outer lane
const LANES = [
  [-180, 4.53, 4.72], [-172, 4.53, 4.76], [-165, 4.52, 4.68], [-155, 4.5, 4.66], [-147, 4.5, 4.66], [-136, 4.52, 4.81], [-60, 4.53, 4.85],
  [-28, 4.53, 4.85], [-16, 4.57, 4.8], [-9, 4.65, 4.77], [-3.5, 4.74, 4.8], [2, 4.68, 4.86], [11, 4.65, 4.9], [19, 4.54, 4.85], [146, 4.53, 4.85],
  [154, 4.53, 4.73], [160, 4.53, 4.73], [167, 4.53, 4.8], [175, 4.53, 4.74], [180, 4.53, 4.72],
]; // prettier-ignore
/** The radius of a lane at an angle: 0 the inner one, 1 the outer one. */
export function laneAt(a, lane) {
  let d = (((a / RAD + 180) % 360) + 360) % 360;
  d -= 180;
  let i = 0;
  while (i < LANES.length - 2 && d > LANES[i + 1][0]) i++;
  const p = LANES[i],
    q = LANES[i + 1],
    f = smoothstep(p[0], q[0], d);
  return (p[1] + (q[1] - p[1]) * f) * (1 - lane) + (p[2] + (q[2] - p[2]) * f) * lane;
}
/** Keys [where, value], smooth in between. */
function keyed(keys, x) {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (x < keys[i][0]) return keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * smoothstep(keys[i - 1][0], keys[i][0], x);
  return keys[keys.length - 1][1];
}
// Which lane, by place. Between a change of lanes and the next one nobody else is there (wagons-race.test.js)
const WAY = {
  lead: [[0, 0]], // prettier-ignore
  chase: [[-0.4, 0], [1.6, 1], [15.2, 1], [17.2, 0]], // prettier-ignore
  last: [[7.2, 0], [9.0, 1]], // prettier-ignore
};
// How far ahead of the pace, by the pace. Before the great white hat, and between the Tower and the train behind the Dome, there is no room for two: they pass one behind
// the other. The last stretch is wide again, and there it is decided
const SHIFT = {
  lead: [[9, 0], [22.5, -3.9]], // prettier-ignore
  chase: [[-1.4, -1.449], [1.2, -1.62], [6.2, -1.62], [14, 0.5], [20, 0.5], [LAP, 0]], // prettier-ignore
  last: [[-1, -3.405], [3, -3.5], [6.2, -3.3], [17, -1.25], [23.4, -1.25], [LAP, 0]], // prettier-ignore
};
/** How far a team is ahead of the pace S. win: this one comes in first; a nose more is enough. */
export const offset = (role, S, win = false) => keyed(SHIFT[role], S) + (win ? 0.11 : 0) * smoothstep(LAP - 2.2, LAP, S);

// ---- the pace ------------------------------------------------------------------------------------------------------------------------------
export const START = exitOf(0) - EIGHT - BEFORE, //      where the noses of the front team are when the horn sounds
  SET = 0.9; //                                          seconds until they move: the stove has to be aboard
const STEP = 1 / 60,
  TABLE = [];
{
  let S = START,
    v = 0;
  const wish = (s) => 1.62 + 0.62 * smoothstep(-1.4, 2, s) + 0.14 * smoothstep(20, 26, s);
  for (let t = 0; S < LAP + 6; t += STEP) {
    if (t >= SET) v = min(wish(S), v + 3.4 * STEP);
    S += v * STEP;
    TABLE.push(S);
  }
}
export function pace(t) {
  const x = max(0, t) / STEP,
    i = min(TABLE.length - 2, floor(x));
  return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * min(1, x - i);
}
/** Seconds from the horn to the banner. */
export const FINISH = TABLE.findIndex((s) => s >= LAP) * STEP;

// ---- the way of one team -------------------------------------------------------------------------------------------------------------------------
const DQ = 0.04,
  BACK = 2.8; //            so much of the way lies behind the noses of a team that waits
export class Track {
  constructor() {
    this.n = Math.ceil((2 * LAP + 12) / DQ);
    this.x = new Float32Array(this.n);
    this.z = new Float32Array(this.n);
    this.l = new Float32Array(this.n);
  }
  /** zone: where it starts. role: how it runs. end: the zone in which it will wait afterwards. */
  lay(zone, role, end) {
    const { n, x, z, l } = this,
      out = this.out ?? (this.out = { x: 0, z: 0 }),
      a = TURN,
      exit = exitOf(zone),
      into = exit - EIGHT;
    this.zone = zone;
    this.start = into - BEFORE; //                    the noses, while it waits
    this.from = this.start - BACK;
    this.exit = exit;
    this.stop = 2 * LAP + restOf(end);
    for (let i = 0; i < n; i++) {
      const q = this.from + i * DQ;
      if (q < into) {
        const g = ZONES[zone] + (a - (into - q) * (YARD / VERGE)) / YARD,
          road = laneAt(g, 0.4);
        place(g, road + (VERGE - road) * smoothstep(OFF[0], OFF[1], R0 * (g - LINE)), out);
      }
      else if (q < exit) {
        const s = (q - into) / a,
          half = 1.5 * PI;
        if (s < half) inZone(zone, a + a * sin(s), a * cos(s), out);
        else inZone(zone, -a + a * cos(s - half), a * sin(s - half), out);
      } else {
        const g = angleAt(q),
          // from the line on which the eight ends into the lane; and after the banner by and by into the middle of the road, and off it at the barns
          mid = smoothstep(LAP + 1.2, LAP + 4.4, q),
          lane = keyed(WAY[role], q) * (1 - mid) + 0.4 * mid,
          road = R0 + (laneAt(g, lane) - R0) * smoothstep(exit, exit + 1.7, q);
        place(g, road + (VERGE - road) * smoothstep(2 * LAP + OFF[0], 2 * LAP + OFF[1], q), out);
      }
      x[i] = out.x;
      z[i] = out.z;
      l[i] = i ? l[i - 1] + hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0;
    }
    return this;
  }
  /** Fills out with the place at q: x, z. */
  at(q, out) {
    const f = clamp((q - this.from) / DQ, 0, this.n - 1.001),
      i = floor(f),
      k = f - i;
    out.x = this.x[i] + (this.x[i + 1] - this.x[i]) * k;
    out.z = this.z[i] + (this.z[i + 1] - this.z[i]) * k;
    return out;
  }
  /** The place d behind the noses at q, along the way. */
  behind(q, d, out) {
    const f = clamp((q - this.from) / DQ, 0, this.n - 1.001),
      i = floor(f),
      want = this.long(q) - d;
    if (want < 0) return this.at(this.from, out);
    // nobody is longer than three units
    let lo = max(0, i - 90),
      hi = i + 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.l[m] > want) hi = m;
      else lo = m;
    }
    const k = (want - this.l[lo]) / (this.l[hi] - this.l[lo] || 1);
    out.x = this.x[lo] + (this.x[hi] - this.x[lo]) * k;
    out.z = this.z[lo] + (this.z[hi] - this.z[lo]) * k;
    return out;
  }
  /** How long the way is up to q. */
  long(q) {
    const f = clamp((q - this.from) / DQ, 0, this.n - 1.001),
      i = floor(f);
    return this.l[i] + (this.l[i + 1] - this.l[i]) * (f - i);
  }
}

// ---- after the banner: nobody has a part any more. They canter round, each behind the one that came in before it, and stop where they are to wait
const CANTER = 1.5,
  GAP = 2.35;
/** One team, a moment later. q, v: noses and speed; ahead: q of the team before it, or null. Returns the new speed. */
export function coolDown(q, v, dt, stop, ahead) {
  const left = stop - q;
  let wish = CANTER;
  if (ahead != null) wish = clamp(CANTER + 0.75 * (ahead - q - GAP), 0.75, 2.1);
  // near the end they close up, and nobody has to hold more than a little
  if (left < 9) wish = max(wish, min(1.3, left));
  wish = min(wish, sqrt(2 * 0.5 * max(0, left)));
  if (ahead != null && ahead - q < 1.36) wish = min(wish, 0.2);
  return max(0, v + clamp(wish - v, -1.5 * dt, 1.1 * dt));
}

// ---- the outriders. Each waits beside its wagon, away from the road, and throws the stove aboard. When the last of the wagons has thundered past it falls in behind,
// so that there is always room for one team to pass another. Three riders, three lanes of their own
export const RIDER = { beside: 1.0, out: 0.28, behind: 2.32, apart: 0.5 }; // where the horse waits, measured from the noses and from the line of its team; how far behind the last noses the first of them rides, and how far apart they are
const OUTER = VERGE + RIDER.out,
  waits = (zone) => R0 * (ZONES[zone] + (TURN - BEFORE) / YARD - RIDER.beside / VERGE - LINE);

export class Trail extends Track {
  /** lane: 0 inside, 1 in the middle, 2 outside. */
  lay(zone, lane, end) {
    const { n, x, z, l } = this,
      out = this.out ?? (this.out = { x: 0, z: 0 });
    this.start = waits(zone);
    this.from = this.start - 1;
    this.stop = 2 * LAP + waits(end);
    for (let i = 0; i < n; i++) {
      const q = this.from + i * DQ,
        g = angleAt(q),
        road = [laneAt(g, 0) - 0.07, laneAt(g, 0.5), laneAt(g, 1) + 0.06][lane],
        away = max(1 - smoothstep(this.start + 0.4, this.start + 2.5, q), smoothstep(2 * LAP + OFF[0], 2 * LAP + OFF[1], q));
      place(g, road + (OUTER - road) * away, out);
      x[i] = out.x;
      z[i] = out.z;
      l[i] = i ? l[i - 1] + hypot(x[i] - x[i - 1], z[i] - z[i - 1]) : 0;
    }
    return this;
  }
}

export class Race {
  /** order: the numbers of the teams as they wait, the front one first. dice: for the first race, in which nobody has waited longer than another */
  constructor(order = [0, 1, 2], dice = Math.random) {
    this.dice = dice;
    this.t = 0; //             seconds since the horn
    this.phase = 'wait'; //    'wait' | 'race' | 'cool'
    this.since = [0, 0, 0]; // races since each of them has won
    // q, v: the noses, and how fast they are. moved: how far they have come in this step. left: how far they still have to go
    this.teams = order.map((_, i) => ({ i, zone: 0, role: 'lead', end: 0, track: new Track(), fix: 0, q: 0, v: 0, moved: 0, left: 99 }));
    // the outriders: q is the middle of the horse
    this.riders = order.map((_, i) => ({ i, zone: 0, end: 0, track: new Trail(), q: 0, v: 0, moved: 0, left: 99, off: false }));
    this.lineUp(order);
  }
  lineUp(order) {
    const { teams, riders, since } = this,
      [a, b, c] = order;
    this.order = order;
    this.phase = 'wait';
    // whoever has waited longer wins; never the same one twice, for the last winner stands in front and tires
    const win = since[b] === since[c] ? (this.dice() < 0.5 ? b : c) : since[b] > since[c] ? b : c;
    this.result = [win, win === b ? c : b, a];
    order.forEach((n, z) => {
      const o = teams[n],
        r = riders[n];
      o.zone = r.zone = z;
      o.role = ROLES[z];
      o.end = r.end = this.result.indexOf(n);
      o.track.lay(z, o.role, o.end);
      r.track.lay(z, 2 - z, r.end); // the first to fall in goes inside, so nobody has to cross the way of another
      o.q = o.track.start;
      r.q = r.track.start;
      o.fix = o.q - START - offset(o.role, START);
      o.v = o.moved = r.v = r.moved = 0;
      o.left = r.left = 99;
      r.off = false;
    });
  }
  get winner() {
    return this.result[0];
  }
  /** The one that is in front just now, and the one behind all others. */
  get leader() {
    return this.teams.reduce((a, b) => (b.q > a.q ? b : a));
  }
  get rear() {
    return this.teams.reduce((a, b) => (b.q < a.q ? b : a));
  }
  /** The horn. */
  begin() {
    this.t = 0;
    this.phase = 'race';
  }
  step(dt) {
    if (this.phase === 'wait' || !(dt > 0)) return;
    const { teams, riders, result } = this;
    this.t += dt;
    let still = false;
    if (this.t < FINISH) {
      const S = pace(this.t);
      for (const o of teams) go(o, S + offset(o.role, S, o.i === result[0]) + o.fix * (1 - smoothstep(0, 4, S - START)), dt);
    } else {
      this.phase = 'cool';
      let ahead = null;
      still = true;
      for (const n of result) {
        const o = teams[n],
          v = coolDown(o.q, o.v, dt, o.track.stop, ahead);
        go(o, o.q + v * dt, dt);
        o.v = v;
        ahead = o.q;
        still &&= o.left < 0.012;
      }
    }
    // the riders. At the start the one from the last wagon is the first to go; on the way home they change places, and then each finds its own wagon
    const { rear } = this,
      swap = smoothstep(LAP + 1, LAP + 12, rear.q),
      home = rear.left < 0.9;
    let before = null;
    for (const n of result) {
      const r = riders[n],
        gap = rear.q - r.q;
      if (!r.off && gap > 1.95) r.off = true;
      if (r.off) {
        const place = (2 - r.zone) * RIDER.apart * (1 - swap) + r.end * 0.8 * swap,
          left = r.track.stop - r.q;
        let wish = clamp(rear.v + 1.8 * (gap - RIDER.behind - place), 0, 2.9);
        if (home) wish = min(1.35, before ? max(0, 1.6 * (before.q - r.q - 0.62)) : 9);
        wish = min(wish, sqrt(2 * 0.55 * max(0, left)));
        const v = max(0, r.v + clamp(wish - r.v, -3.4 * dt, 3 * dt));
        go(r, min(r.track.stop, r.q + v * dt), dt);
        r.v = v;
        still &&= r.left < 0.012;
      } else still = false;
      before = r;
    }
    if (still) {
      for (const n of result) this.since[n]++;
      this.since[result[0]] = 0;
      this.lineUp([...result]);
    }
  }
}
function go(o, q, dt) {
  const was = o.track.long(o.q);
  o.q = q;
  o.moved = o.track.long(q) - was;
  o.v = o.moved / dt;
  o.left = o.track.stop - q;
}
