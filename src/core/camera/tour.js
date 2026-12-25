import { Vector3 } from 'three';
import { ANCHORS, GROUND, VIEW, WATER } from '../layout.js';
import { DEG, angleDelta, clamp, lerp } from '../random.js';
import { HOME, dirOf } from './pose.js';
import { Track } from './path.js';

// One minute, one film. Every shot is a slow drift between two poses; between shots the camera rises, crosses and settles
// again without ever standing still. `r` is what must fit into the short side of the picture, so the framing holds on a
// phone held upright as well as on a wide screen. Places come from the live world where it can tell, else from the map.
const v = (a) => new Vector3(...a),
  at = (n, y) => new Vector3(ANCHORS[n].x, GROUND + y, ANCHORS[n].z);

export function shots(ctx) {
  const find = (id) => ctx.touch.get(id),
    top = v(ctx.trail.summit),
    paper = find('shide-2') ?? ctx.touch.list.find((t) => /shide/.test(t.id)),
    stand = ctx.stage.get('rack'),
    rack = stand?.at.h ?? ANCHORS.rack.h,
    onRack = (x, y, z) => stand?.world?.([x, y, z]) ?? at('rack', y);
  const near = v([ANCHORS.meadow.x, GROUND, ANCHORS.meadow.z]),
    away = (s) => Math.hypot(s.at[0] - near.x, s.at[2] - near.z),
    sheep = (ctx.flock.sheep || []).filter((s) => !s.black && s.at?.length).sort((a, b) => away(a) - away(b))[0] ?? null;
  const wool = sheep ? v(sheep.touch?.at ?? sheep.at) : near;
  if (!sheep) wool.y = ctx.terrain.heightAt(wool.x, wool.z) + 0.14;
  const hang = paper ? v(paper.at) : at('gate', 1.08),
    gate = at('gate', 1.12),
    tower = at('pagoda', 2.05),
    from = (x, y, z, az, el, d) => new Vector3(x, y, z).addScaledVector(dirOf(az, el, new Vector3()), -d); // looking from there
  const tall = ctx.camera.aspect < 1,
    spire = tall ? 1.3 : 1.65; // on a wide screen it takes a few steps back to see all of a pagoda
  const wide = Math.tan((tall ? 33 : 28) * DEG),
    low = tall ? -0.02 : -0.08,
    over = tall ? -0.16 : -0.23; // the mountain and all of its reflection take a wide lens, and a small iris: what the water shows lies far behind it
  return [
    // from, to (seconds)   begins at                                                       ends at
    [0, 5.6, { home: 1.05, az: VIEW.azimuth - 0.2, el: 0.17 }, { home: 0.9, az: VIEW.azimuth + 0.02, el: 0.2 }],
    [10.6, 12, { T: v([-0.3, -1.35, 1.6]), r: 2.75, az: -0.1, el: 0.25 }, { T: v([-0.1, -0.9, 0.6]), r: 2.4, az: -0.18, el: 0.27 }],
    [
      15.4,
      19.4,
      { T: top.clone().add(v([0, -0.2, 0])), r: 1.15, az: -0.62, el: 0.34, near: 0.5, iris: 0.6 },
      { T: top, r: 0.8, az: -0.02, el: 0.44, near: 0.5, iris: 0.6 },
    ],
    [23.6, 25.2, { T: gate, r: 1.42, az: 0.2, el: 0.02 }, { T: gate.clone().add(v([0, 0.05, 0])), r: 1.2, az: 0.24, el: 0.0 }],
    [27.4, 30, { T: hang, r: 0.22, az: 0.4, el: 0.05 }, { T: hang, r: 0.17, az: 0.14, el: 0.0 }],
    [
      33.6,
      36.3,
      { T: onRack(0, 0.58, 0), r: 0.74, az: rack + 0.36, el: 0.12 },
      { T: onRack(-0.45, 0.55, 0.05), r: 0.33, az: rack - 0.06, el: 0.05 },
    ],
    [40.8, 43.9, { T: wool, r: 0.42, az: 0.45, el: 0.2, sheep, near: 0.13 }, { T: wool, r: 0.3, az: 0.05, el: 0.13, sheep, near: 0.13 }],
    [47.6, 50, { T: tower, r: spire * 1.15, az: 0.62, el: 0.12 }, { T: tower.clone().add(v([0, 0.2, 0])), r: spire, az: 0.34, el: 0.2 }],
    [
      53,
      55.4,
      { T: from(-1.95, WATER + 0.52, 5.95, over - 0.04, low, 4.6), d: 4.6, az: over - 0.04, el: low, tan: wide, iris: 0.3 },
      { T: from(-1.5, WATER + 0.42, 5.6, over, low, 4.4), d: 4.4, az: over, el: low, tan: wide, iris: 0.3 },
    ],
    [59, 60, { home: 0.99, az: VIEW.azimuth - 0.02, el: 0.2 }, { home: 1, az: VIEW.azimuth, el: VIEW.elevation }],
  ];
}

/** The film itself. */
export function film(ctx, pilot) {
  const { lens, home, field } = pilot,
    keys = [];
  let last = null,
    sheep = null;
  const pose = (s) =>
    s.home
      ? { T: home.T.clone(), az: s.az, el: s.el, d: HOME * s.home, tan: lens.open, side: 'out' }
      : {
          ...pilot.settle(s.T, s.az, s.el, s.d ?? s.r / (lens.near * lens.least), { exact: !!s.d }),
          near: s.near,
          iris: s.iris,
          sheep: s.sheep,
          ...(s.tan ? { tan: s.tan } : {}),
        };
  const push = (t, p, on) => {
    if (last) p.az = last.az + angleDelta(last.az, p.az);
    keys.push((last = { ...p, t, on }));
  };
  for (const [t0, t1, a, b] of shots(ctx)) {
    const A = pose(a),
      B = pose(b);
    if (last && last.side === 'in' && A.side === 'in') {
      // between two close views the camera rises, as far and to the side as it takes to clear what lies between
      const S = last.T.distanceTo(A.T),
        mean = Math.sqrt(last.d * A.d),
        t = lerp(last.t, t0, 0.5),
        turn = angleDelta(last.az, A.az),
        next = { ...A, az: last.az + turn, t: t0 },
        end = { ...B, az: next.az + angleDelta(next.az, B.az), t: t1 },
        head = keys.slice(-2);
      let best = null,
        least =
          new Track([
            ...head.map((k) => ({ ...k, t: k.t - head[0].t })),
            { ...next, t: t0 - head[0].t },
            { ...end, t: t1 - head[0].t },
          ]).fare(field, last.t - head[0].t, t0 - head[0].t) + (S > 2.5 ? 0.4 : 0);
      for (const up of [0.3, 0.45, 0.62, 0.8])
        for (const far of [0.8, 1, 1.3, 1.6])
          for (const side of [0, 0.35, -0.35, 0.7, -0.7]) {
            const d = clamp(far * (0.4 * S + 0.55 * mean), mean, 5.5),
              k = {
                T: last.T.clone()
                  .lerp(A.T, 0.5)
                  .setY(Math.max(last.T.y, A.T.y) + 0.1 * d),
                az: last.az + turn / 2 + side,
                el: up,
                d,
                tan: lens.near,
                side: 'in',
                t,
              };
            const c =
              new Track([...head, k, next, end].map((o) => ({ ...o, t: o.t - head[0].t }))).fare(
                field,
                last.t - head[0].t,
                t0 - head[0].t,
              ) +
              Math.abs(side) * 0.3 +
              Math.abs(far - 1) * 0.2;
            if (c < least) {
              least = c;
              best = k;
            }
          }
      if (best) push(best.t, best);
    }
    push(t0, A);
    push(t1, B);
  }
  keys.at(-2).on = () => ctx.shake(0.85, { how: 'egg' });
  const track = new Track(keys),
    first = keys.findIndex((k) => k.sheep);
  sheep = keys[first]?.sheep;
  if (sheep) {
    // by the time the camera sets out for her she may have walked on: so it chooses then, and the others hold still for the picture, as far as sheep do
    let i = first;
    while (i > 0 && keys[i - 1].t > 36.4) i--;
    keys[Math.max(0, i - 1)].on = () => {
      const p = portrait(ctx, track.keys[first + 1]),
        T = v(p.sheep.touch?.at ?? p.sheep.at),
        d = track.keys[first + 1].d;
      sheep = p.sheep;
      ctx.flock.sheep.forEach((s, n) => {
        if (s === sheep || (s.mood === 'up' && Math.hypot(s.at[0] - T.x, s.at[2] - T.z) < 2.6))
          s.goTo?.(s.at[0], s.at[2], { face: p.az + (s === sheep ? -0.15 : n % 2 ? 0.7 : -0.6) });
      });
      for (const [n, turn, el, k] of [
        [first, 0.2, 0.2, 1.4],
        [first + 1, -0.2, 0.13, 1],
      ]) {
        const s = pilot.settle(T, p.az + turn, el, d * k);
        track.reset(n, { T: s.T, az: s.az, el: s.el, d: s.d, tan: s.tan });
      }
    };
    keys[first].on = () => {
      const w = track.keys[first + 1];
      sheep.look?.(w.T.clone().addScaledVector(dirOf(w.az, w.el, new Vector3()), w.d));
      sheep.nod?.();
    };
  }
  // the morning mist lifts off the lake just in time for the mountain to see itself in it
  const eve = keys[keys.findLastIndex((k) => k.t < 44)],
    also = eve.on;
  eve.on = () => {
    also?.();
    if ((ctx.weather?.mix?.mist ?? 0) > 0.04 && !ctx.flags.params?.get('weather')) ctx.weather.set('calm', 9);
  };
  return track;
}

/** Which sheep, and from which side: one that looks this way, with nobody between her and the camera. */
function portrait(ctx, { T, d }) {
  const all = ctx.flock.sheep.filter((s) => s.at?.length),
    seen = new Vector3();
  let best = null,
    least = Infinity;
  for (const s of all)
    if (!s.black)
      for (let az = -0.9; az <= 0.91; az += 0.15) {
        let c =
          Math.hypot(s.at[0] - T.x, s.at[2] - T.z) * 0.35 +
          Math.abs(az) * 0.3 +
          (s.lamb ? 0.1 : 0) +
          (s.body ? Math.max(0, Math.abs(angleDelta(az, s.body.h)) - 0.8) * 0.5 : 0);
        dirOf(az, 0, seen);
        for (const o of all)
          if (o !== s) {
            const x = o.at[0] - s.at[0],
              z = o.at[2] - s.at[2],
              along = x * seen.x + z * seen.z,
              off = Math.abs(x * seen.z - z * seen.x);
            if (along > 0.05 && along < d * 1.6) c += Math.max(0, 1 - off / 0.45) * 2;
          }
        if (c < least) {
          least = c;
          best = { sheep: s, az };
        }
      }
  return best;
}
