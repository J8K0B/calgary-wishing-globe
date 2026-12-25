import { Vector3 } from 'three';
import { ANCHORS, DOME, GROUND, VIEW } from '../layout.js';
import { FLOOR, toWorld } from '../../world/dome/shape.js';
import { angleDelta, clamp, lerp } from '../random.js';
import { HOME } from './pose.js';
import { Track } from './path.js';

// A little over a minute, one film. The camera leaves the desk, goes through the glass and over the rivers, up over the red band and looks into the Saddledome:
// number 23 goes to the net, a band plays, and then there are pancakes. Down to the plaza, past the great hat and two bears from 1988, to the wheel; and when it is
// dark somebody carries a torch up the Calgary Tower. Every shot is a slow drift between two poses; between shots the camera rises, crosses and settles again
// without ever standing still. `r` is what must fit into the short side of the picture, so the framing holds on a phone held upright as well as on a wide screen;
// `hall` is a place under the roof of the Dome: `d` and nothing else, for the way in opens only while the film runs. Seen from there no snow falls and no cable
// hangs before the lens, and the board is passed on the right and from below.
//
// The afternoon passes as well: the sky, not the clock, goes from the last sun to the night while the film runs, and comes back when it is over.
const v = (a) => new Vector3(...a),
  at = (n, y) => new Vector3(ANCHORS[n].x, GROUND + y, ANCHORS[n].z);
/** What the Dome is, one after the other, and from which second on. A set takes a moment to build, so all of them are asked for before the camera moves. */
const USES = [
  [10.6, 'hockey'],
  [25.4, 'music'],
  [31, 'breakfast'],
];

export function shots(ctx) {
  const tall = ctx.camera.aspect < 1,
    floor = (y) => new Vector3(DOME.x, GROUND + y, DOME.z),
    hat = at('hat', 0.36),
    bears = at('bears', 0.4),
    wheel = at('wheel', 1.42),
    pod = v(ctx.tower.at), // the red crown of the Tower, with the flame over it
    up = (y) => pod.clone().add(v([0, y, 0])),
    net = v(toWorld([-0.04, FLOOR.y + 0.05, -1.16])), // the one at the far end
    stage = v(toWorld([0, 0.12, -0.9])),
    door = DOME.h, //         the azimuth from which one looks straight through the doors, along the ice
    face = ANCHORS.bears.h;
  return [
    // from, to (seconds)   begins at                                                       ends at
    [0, 5.2, { home: 1.05, az: VIEW.azimuth - 0.2, el: 0.17 }, { home: 0.9, az: VIEW.azimuth + 0.02, el: 0.2 }],
    // low over the rivers, toward the doors
    [9.2, 10.8, { T: v([0.35, -1.95, 2.2]), r: 2.7, az: 0.3, el: 0.2 }, { T: v([0.15, -1.75, 1]), r: 2.4, az: 0.2, el: 0.34 }],
    // over the red band, and under the roof: the play, the red light, and what the board has to say about it
    [13.6, 14.8, { hall: 1, T: floor(-0.2), d: 3.55, az: door + 0.3, el: 0.56 }, { hall: 1, T: floor(-0.2), d: 3.3, az: door + 0.5, el: 0.54 }],
    [17, 20.8, { hall: 1, T: net, d: 1.6, az: door + 0.86, el: 0.62 }, { hall: 1, T: net, d: 1.05, az: door + 0.62, el: 0.58 }],
    [22.8, 25.6, { hall: 1, T: floor(0.5), d: 3.3, az: door + 0.2, el: 0.35 }, { hall: 1, T: floor(0.5), d: 3.1, az: door + 0.04, el: 0.33, zoom: 1.12 }],
    // a band, and then breakfast
    [27.4, 30.4, { hall: 1, T: stage, d: 3.4, az: door - 0.12, el: 0.36, zoom: 1.2 }, { hall: 1, T: stage, d: 2.2, az: door + 0.06, el: 0.33, zoom: 1.25 }],
    [32.6, 35.4, { hall: 1, T: floor(-0.2), d: 3.3, az: door + 0.1, el: 0.52 }, { hall: 1, T: floor(-0.24), d: 2.5, az: door + 0.34, el: 0.48 }],
    // the plaza: the hat from the front, and then into it
    [39, 41.4, { T: hat, r: 0.8, az: -0.32, el: 0.16 }, { T: hat, r: 0.64, az: 0, el: 0.62 }],
    [44.6, 47.4, { T: bears, r: 0.62, az: face + 0.3, el: 0.12 }, { T: bears, r: 0.5, az: face - 0.08, el: 0.06 }],
    // the lamps come on
    [50.6, 52.2, { T: floor(1.9), d: 8.2, az: 0.46, el: 0.17 }, { T: floor(1.9), d: 8.3, az: 0.28, el: 0.13 }],
    [55.2, 57, { T: wheel, r: tall ? 1.45 : 1.7, az: 0.3, el: 0.2 }, { T: wheel, r: tall ? 1.35 : 1.55, az: 0.12, el: 0.1 }],
    // the torch goes up, and the camera with it
    [60.2, 65.4, { T: up(-1.25), r: 1.25, az: 0.34, el: 0.14 }, { T: up(0.32), r: 1.12, az: 0.04, el: 0.08 }],
    [68.8, 69.8, { home: 0.99, az: VIEW.azimuth - 0.02, el: 0.2 }, { home: 1, az: VIEW.azimuth, el: VIEW.elevation }],
  ]; // prettier-ignore
}

/** The film itself, a path for the pilot. `.after()` puts everything back that it has moved, whether it ran to its end or not. */
export function film(ctx, pilot) {
  const { lens, home, field } = pilot,
    { dome, sky, weather } = ctx,
    usual = weather.kind,
    keys = [];
  let last = null,
    light = null; // the evening, borrowed from the sky
  const pose = (s) => {
    if (s.home) return { T: home.T.clone(), az: s.az, el: s.el, d: HOME * s.home, tan: lens.open, side: 'out' };
    if (s.hall) return { T: s.T, az: s.az, el: s.el, d: s.d, tan: lens.near / (s.zoom ?? 1), side: 'in', hall: true };
    return pilot.settle(s.T, s.az, s.el, s.d ?? s.r / (lens.near * lens.least), { exact: !!s.d });
  };
  const push = (t, p, on) => {
    if (last) p.az = last.az + angleDelta(last.az, p.az);
    keys.push((last = { ...p, t, on }));
  };
  for (const [t0, t1, a, b] of shots(ctx)) {
    const A = pose(a),
      B = pose(b);
    if (last && last.side === 'in' && A.side === 'in' && !A.hall) {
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

  // ---- what happens on the way
  let open = false,
    stage = false;
  const show = (id, quick) => {
      open = true;
      dome.show(id, { seconds: Infinity, by: 'film', quick });
    },
    rest = () => {
      if (open) dome.rest();
      open = false;
    },
    /** On through the evening, unless somebody else has taken the sky meanwhile. */
    dim = (hour, seconds) => (light = sky.borrow(hour, seconds));
  /** The song of the music box: its first line on the way to the Dome, the others when the camera has left it. */
  const music = (phrase) => ctx.audio.play('musicbox.phrase', { phrase, hands: 'both', side: 'near', gain: 1, caption: '' });
  /** Number 23 goes to the net. The set would take a visitor there; here the camera is on its way already. */
  const play = () => {
    const { rig } = ctx,
      was = rig.enabled;
    rig.enabled = false;
    dome.tell();
    rig.enabled = was;
  };
  const cues = [
    [0, () => (stage = ctx.ceremony.begin('film', 80))],
    [0, () => dim(16.7, 6)],
    [0, () => weather.set('clear', 3)], //                                                  what is in the air has come down by the time we look at the ice
    [0.4, () => music('a')],
    ...USES.map(([t, id], i) => [t, () => show(id, i > 0)]),
    [14.6, play], //                                                                        six seconds later the red light goes on
    [36.4, rest],
    [36, () => dim(17.7, 8)],
    [36, () => weather.set('calm', 6)],
    [36.6, () => music('rest')], //                                                         the last tooth sounds when the globe stands on its desk again
    [47.2, () => dim(18.6, 6)],
    [54.2, () => dim(20.2, 4.5)],
    [57.6, () => ctx.tower.kindle()], //                                                    six seconds from the door to the roof
    [65.8, () => ctx.shake(0.85, { how: 'egg' })],
  ].sort((a, b) => a[0] - b[0]);
  const track = new Track(keys),
    fly = track.at.bind(track);
  track.at = (t, out, quiet) => {
    while (!quiet && cues.length && t >= cues[0][0]) cues.shift()[1]();
    return fly(t, out, quiet);
  };
  track.after = () => {
    cues.length = 0;
    rest();
    light?.back(6);
    weather.set(usual, 8);
    if (stage) ctx.ceremony.end('film');
  };
  dome.prepare(...USES.map(([, id]) => id));
  return track;
}
