// Five wind turbines: two over the tunnel, where the train passes, and three on the shoulder of the mountain, white against the evening. The CTrain buys as
// much wind power as it uses, so it seemed fair to give it some in sight of the line.
import { makeRig } from '../../core/rig.js';
import { TAU, damp } from '../../core/random.js';

const { sin, cos, PI } = Math;
/** x, z, how tall, where they look, how fast and from which angle on they turn. */
const FARM = [
    { x: -5.6, z: -4.26, tall: 0.8, h: 0.7, pace: 0.19, a: 0.4 },
    { x: -6.82, z: -3.62, tall: 0.86, h: 0.78, pace: 0.205, a: 2.9 },
    { x: -7.24, z: -4.36, tall: 0.66, h: 0.5, pace: 0.176, a: 1.7 },
    { x: -7.8, z: -3.56, tall: 0.62, h: 0.42, pace: 0.198, a: 0.9 },
    { x: -8.3, z: -3.5, tall: 0.56, h: 0.36, pace: 0.187, a: 2.2 },
  ],
  BLADE = 0.36,
  AHEAD = 0.085; // the hub in front of the tower
const white = { kind: 'paint', color: 'canvas', rough: 0.35 };

function build(k, ctx) {
  const { d } = k;
  for (const { x, z, tall, h } of FARM)
    k.at([x, ctx.terrain.heightAt(x, z), z], [0, h, 0], () => {
      k.cyl(0.034, 0.017, tall + 0.4, {
        at: [0, tall / 2 - 0.2, 0],
        seg: d === 2 ? 20 : d ? 10 : 5,
        open: true,
        rows: d === 2 ? 4 : 1,
        ...white,
        snow: 0.2,
      });
      k.box(0.05, 0.05, 0.15, { at: [0, tall + 0.012, -0.004], bevel: d === 2 ? 0.012 : d ? 0.008 : 0, ...white, snow: 0.9 });
      if (!d) return;
      k.cyl(0.05, 0.045, 0.3, { at: [0, -0.12, 0], seg: d === 2 ? 20 : 10, kind: 'concrete', color: 'concrete', aux: 1, snow: 0.9 });
      k.ball(0.0062, { at: [0, tall + 0.045, -0.055], sub: 1, kind: 'neon', color: 'neonRed', aux: 0.35 });
      if (d < 2) return;
      // a door, two steps, a seam where the tower was bolted together
      k.box(0.024, 0.052, 0.004, { at: [0, 0.066, 0.0325], rot: [-0.017, 0, 0], bevel: 0.0015, kind: 'paint', color: 'steel', snow: 0 });
      for (let i = 0; i < 2; i++)
        k.box(0.03, 0.01, 0.014, { at: [0, 0.034 - i * 0.012, 0.046 + i * 0.012], bevel: 0.002, kind: 'metal', color: 'steel', snow: 0.9 });
      for (const y of [0.36, 0.7])
        k.cyl(0.0345 - y * 0.0125, 0.0343 - y * 0.0125, 0.005, {
          at: [0, y, 0],
          seg: 20,
          open: true,
          kind: 'metal',
          color: 'steel',
          snow: 0,
        });
    });
}

/** A rotor at the origin, looking along +z. Twisted blades, thick near the hub. */
function rotor(k, bone) {
  const { d } = k,
    n = d === 2 ? 14 : d ? 6 : 2,
    m = d === 2 ? 8 : d ? 5 : 2,
    wide = d ? 1 : 1.7; // from the desk a true blade would be thinner than a pixel
  k.lathe([[0, 0.036], [0.013, 0.031], [0.0225, 0.016], [0.0245, -0.01], [0.021, -0.022]], { rot: [PI / 2, 0, 0], seg: d === 2 ? 20 : 9, ...white, snow: 0.2, bone }); // prettier-ignore
  for (let b = 0; b < 3; b++) {
    const c = cos((b / 3) * TAU),
      s = sin((b / 3) * TAU);
    k.sheet(
      (u, v) => {
        // u goes round the profile, v out along the blade
        const r = 0.014 + v * BLADE,
          chord = wide * (v < 0.16 ? 0.016 + (0.046 - 0.016) * (v / 0.16) ** 1.4 : 0.046 * (1 - ((v - 0.16) / 0.84) ** 1.15 * 0.78)),
          thick = chord * (v < 0.16 ? 0.8 - 3.6 * v : 0.2),
          tw = 0.62 * (1 - v) ** 1.5 + 0.05,
          a = u * TAU,
          x0 = (cos(a) * 0.5 + 0.16) * chord,
          z0 = sin(a) * 0.5 * thick * (1.15 - 0.55 * cos(a + PI)),
          x = x0 * cos(tw) - z0 * sin(tw),
          z = x0 * sin(tw) + z0 * cos(tw) + 0.018 * v * v;
        return [x * c + r * s, r * c - x * s, z];
      },
      m,
      n,
      { ...white, exact: !d, snow: 0.15, bone },
    );
    if (d) k.box(0.0135, 0.022, 0.005, { at: [(0.014 + 0.93 * BLADE) * s, (0.014 + 0.93 * BLADE) * c, 0.0155], rot: [0, 0, -(b / 3) * TAU], bevel: 0, kind: 'paint', color: 'signal', snow: 0, bone }); // prettier-ignore
  }
}

export default {
  id: 'turbines',
  anchor: { x: 0, z: 0, h: 0, y: 0 },
  lod: [1.8, 8],
  static: build,
  setup(ctx, h) {
    const hubs = FARM.map(({ x, z, tall, h: turn }) => [
        x + sin(turn) * AHEAD,
        ctx.terrain.heightAt(x, z) + tall + 0.012,
        z + cos(turn) * AHEAD,
      ]),
      mid = [0, 1, 2].map((i) => hubs.reduce((n, p) => n + p[i], 0) / hubs.length),
      bones = Object.fromEntries(hubs.map((p, i) => [`rotor${i}`, [null, p.map((v, j) => v - mid[j])]])),
      rig = makeRig(ctx, {
        name: 'rotors',
        bones,
        lod: [2.4, 9],
        build(k, B) {
          for (let i = 0; i < FARM.length; i++) k.at(bones[`rotor${i}`][1], () => rotor(k, B[`rotor${i}`]));
        },
      }).spawn(),
      rotors = FARM.map((_, i) => rig.bones[`rotor${i}`]),
      turn = FARM.map((f) => f.a);
    rig.root.position.set(...mid);
    ctx.scene.add(rig.root);
    let gust = 0,
      blow = 1;
    h.api.gust = (seconds = 14) => (gust = seconds);
    const wind = {
      name: 'Wind turbines',
      meaning: 'Since 2001 the CTrain has bought as much wind power as it uses. It is a windy province.',
      order: 34,
      focus: { aim: [-7.2, -0.35, -3.8], dist: 4.6, az: -0.2, el: 0.01 },
      act() {
        gust = 14;
        for (const p of hubs) ctx.snow.burst({ at: p, power: 0.6, radius: 0.4 });
      },
    };
    h.touch({ id: 'turbines', at: hubs[3], r: 0.8, ...wind });
    h.touch({ id: 'turbines-low', at: hubs[0], r: 0.45, hidden: true, ...wind, focus: { dist: 3.4, az: 0.42, el: 0.1 } });
    return {
      update(dt) {
        gust -= dt;
        blow = damp(blow, (gust > 0 ? 2.6 : 1) * (0.8 + 0.35 * Math.min(1.6, ctx.wind?.strength ?? 0.6)) * (ctx.calm ? 0.6 : 1), 0.7, dt);
        for (let i = 0; i < turn.length; i++) {
          turn[i] = (turn[i] + dt * FARM[i].pace * blow * TAU) % TAU;
          rotors[i].rotation.set(0, FARM[i].h, -turn[i], 'YXZ');
        }
        rig.update(ctx.camera);
      },
      dispose: () => rig.dispose(),
    };
  },
};
