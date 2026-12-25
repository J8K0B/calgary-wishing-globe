import { Group, Mesh } from 'three';
import { RoomKit } from './roomkit.js';
import { OF, BRASS, SILVER, madeOf } from './stuff.js';
import { bodyAt } from './shape.js';
import { TAU, clamp, lerp, smoothstep } from '../../../core/random.js';

// At the back: a butterfly key of brass on a silver concho. Three turns wind the music box in the base.
const Y = -5.76;
export const KEY_AT = [0, Y, -bodyAt(Y).r];
export const TUNE = 46; //  seconds from the first note until the spring has run down
const metal = (color, rough) => ({ kind: OF.metal, color, rough, phase: 0 });

/** Local space: +z out of the leather. */
export function concho(k) {
  const N = 18,
    R = 0.66,
    petal = (u) => Math.abs(Math.sin(u * TAU * N * 0.5));
  k.at(KEY_AT, [0, Math.PI, 0], () => {
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          p = petal(u),
          q = [[1, -0.12], [1, 0.02], [0.93, 0.055], [0.8, 0.075], [0.68, 0.05]][Math.round(v * 4)], // prettier-ignore
          r = R * q[0] * (1 - 0.07 * (1 - p ** 0.6) * smoothstep(0.68, 1, q[0]));
        return [Math.cos(a) * r, Math.sin(a) * r, q[1] + (q[1] > 0.03 ? 0.022 * p : 0)];
      },
      N * 5,
      4,
      { ...metal(SILVER, 0.24), exact: true, ao: (x, y, z) => (z < 0 ? 0.3 : 0.4 + 0.6 * petal(Math.atan2(y, x) / TAU)) },
    );
    k.sheet(
      (u, v) => {
        const a = u * TAU,
          f = lerp(-0.2, Math.PI + 0.2, v),
          r = 0.425 + Math.cos(f) * 0.04;
        return [Math.cos(a) * r, Math.sin(a) * r, 0.055 + Math.sin(f) * 0.04];
      },
      48,
      5,
      { ...metal(BRASS, 0.24), kind: OF.cord, exact: true, g: (x, y, z, i) => [((i % 49) / 48) * 2.64, (Math.floor(i / 49) / 5) * 0.2] },
    );
    k.lathe([[0.4, 0.045], [0.3, 0.06], [0.27, 0.1], [0.235, 0.115], [0.17, 0.11]], { ...metal(SILVER, 0.22), seg: 32, rot: [Math.PI / 2, 0, 0], ao: (x, y) => (y < 0.07 ? 0.45 : 1) }); // prettier-ignore
  });
}
function butterfly(k) {
  k.lathe([[0.125, -0.06], [0.125, 0.24], [0.165, 0.27], [0.2, 0.31], [0.2, 0.36], [0.16, 0.4], [0.15, 0.46], [0.11, 0.5]], { ...metal(BRASS, 0.24), seg: 24, rot: [Math.PI / 2, 0, 0], ao: (x, y) => smoothstep(-0.05, 0.25, y) * 0.6 + 0.4 }); // prettier-ignore
  const wing = (a) => 0.235 + 0.72 * Math.abs(Math.cos(a)) ** 1.75 * (1 - 0.06 * Math.sin(a)),
    pts = [],
    hole = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU,
      r = wing(a);
    pts.push([Math.cos(a) * r, Math.sin(a) * r * (Math.sin(a) > 0 ? 0.98 : 0.9)]);
  }
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU,
      r = 0.175 * (1 + 0.28 * Math.cos(a));
    hole.push([0.55 + Math.cos(a) * r, 0.015 + Math.sin(a) * r * 0.95]);
  }
  // the plate of the wings holds the shaft in its plane
  k.at([0, 0, 0.66], [Math.PI / 2, 0, 0], () =>
    k.extrude(pts, 0.15, {
      ...metal(BRASS, 0.27),
      smooth: true,
      holes: [hole, hole.map(([x, y]) => [-x, y])],
      bevel: 0.045,
      ao: (x, y) => 0.55 + 0.45 * smoothstep(0.1, 0.35, Math.hypot(x, y)),
    }),
  );
  k.ball(0.13, { at: [0, 0, 0.93], ...metal(BRASS, 0.22), sub: 2, scale: [1, 1, 0.8] });
  // the wings are pillowed by years of thumbs
  const { p, n } = k.v;
  for (let i = 0; i < p.length; i += 3)
    if (Math.abs(n[i + 1]) > 0.95 && Math.abs(p[i]) > 0.16) {
      const x = (p[i] - Math.sign(p[i]) * 0.55) * 0.5,
        z = (p[i + 2] - 0.66) * 0.8,
        l = Math.hypot(x, n[i + 1], z);
      n[i] = x / l;
      n[i + 1] /= l;
      n[i + 2] = z / l;
    }
}

export function buildKey(ctx, material) {
  const k = new RoomKit({ detail: 2, name: 'key' });
  butterfly(k);
  const key = new Mesh(k.build(), material);
  key.name = 'key';
  madeOf(material, key);
  const holder = new Group();
  holder.position.set(...KEY_AT);
  holder.rotation.y = Math.PI;
  holder.add(key);
  ctx.room.add(holder);
  const REST = 1.13, // resting aslant, so that its wings can be read from beside and behind
    TURNS = 3,
    STROKES = TURNS * 2,
    STROKE = 0.55;
  key.rotation.z = REST;
  let job = null,
    turn = REST,
    shown = REST,
    clock = 0,
    phase = 'rest',
    stroke = -1,
    done = null;
  return {
    key,
    holder,
    get playing() {
      return phase === 'run';
    },
    /** Six half turns of the hand, then the spring runs down while the music box plays. Resolves when the key is still again. */
    wind() {
      if (job) {
        // a little more spring
        if (phase === 'run') {
          clock = Math.max(0, clock - 8);
          ctx.audio.play('key.wind', { at: KEY_AT, rate: 1.15 });
        }
        return job;
      }
      phase = 'wind';
      clock = 0;
      stroke = -1;
      return (job = new Promise((r) => {
        done = r;
      }));
    },
    update(dt) {
      if (phase === 'rest') return;
      clock += dt;
      if (phase === 'wind') {
        const s = Math.floor(clock / STROKE);
        if (s >= STROKES) {
          phase = 'run';
          clock = 0;
          turn = REST - TURNS * TAU;
          ctx.audio.play('musicbox.tune', { at: KEY_AT });
        } else {
          if (s !== stroke) {
            stroke = s;
            ctx.audio.play('key.wind', { at: KEY_AT, rate: 1 + s * 0.03 });
          }
          const f = clamp((clock / STROKE - s) / 0.74),
            e = f * f * (3 - 2 * f),
            teeth = 9; // the pawl drops into nine teeth per half turn
          turn = REST - (s + lerp(e, Math.floor(e * teeth) / teeth, 0.35)) * Math.PI;
        }
      }
      if (phase === 'run') {
        const f = clamp(clock / TUNE),
          e = 1 - (1 - f) ** 1.45;
        turn = REST - TURNS * TAU * (1 - e) + Math.sin(clock * 9.2) * 0.006 * (1 - f);
        if (f >= 1) {
          phase = 'rest';
          turn = REST;
          const r = done;
          job = done = null;
          r?.();
        }
      }
      shown += (turn - shown) * (1 - Math.exp(-dt * (phase === 'wind' ? 38 : 9)));
      if (phase === 'rest') shown = turn;
      key.rotation.z = shown;
    },
    dispose() {
      key.geometry.dispose();
      holder.removeFromParent();
    },
  };
}
