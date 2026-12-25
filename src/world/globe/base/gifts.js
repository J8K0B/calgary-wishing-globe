import { Matrix4 } from 'three';
import { OF, BRASS, GOLDEN, SILVER, parts } from './stuff.js';
import { bodyAt } from './shape.js';
import { PART } from './bull.js';
import { LETTERS_WIDE, onRow } from './buckle.js';
import { TAU, clamp, lerp } from '../../../core/random.js';

// What days in a row bring to the base: an enamel pin in the shape of the Dome, and a small trophy buckle with the owner's initials.
// Both are there from the beginning, as parts of the big buckle's mesh with no size; the day they are given they are pressed into the leather, to the right and to the left of it.
const Y = -5.72,
  WHERE = { pin: 0.351, small: -0.351 }; // angle round the globe
const seat = (a) => {
  const { r, slope } = bodyAt(Y);
  return new Matrix4()
    .makeTranslation(Math.sin(a) * r, Y, Math.cos(a) * r)
    .multiply(new Matrix4().makeRotationY(a))
    .multiply(new Matrix4().makeRotationX(Math.atan(slope)));
};
const SEATS = { pin: seat(WHERE.pin), small: seat(WHERE.small) };

/** The outline of the Dome from the plaza: a roof that hangs like a saddle between two high ends. */
const roof = (x) => 0.02 + 0.2 * Math.abs(x / 0.52) ** 1.9,
  wall = (y) => lerp(0.37, 0.47, clamp((y + 0.24) / 0.4)); // half its width, wider upward
function pin(k) {
  const o = { phase: PART.pin, exact: true },
    metal = { ...o, kind: OF.metal, color: GOLDEN, rough: 0.2 },
    enamel = (color) => ({ ...o, kind: OF.enamel, color, rough: 0.4 }),
    pts = [];
  for (let i = 0; i <= 16; i++) pts.push([lerp(0.52, -0.52, i / 16), roof(lerp(0.52, -0.52, i / 16))]);
  pts.push([-0.53, 0.14], [-0.47, 0.1], [-0.37, -0.24], [0.37, -0.24], [0.47, 0.1], [0.53, 0.14]);
  k.extrude(pts, 0.07, { ...metal, at: [0, 0, 0.035], bevel: 0.016, ao: (x, y, z) => (z < 0 ? 0.35 : 1) });
  const Z = 0.0745,
    field = (color, x0, x1, low, high, n = 8) => k.sheet((u, v) => {
      const x = lerp(x0(v), x1(v), u);
      return [x, lerp(low(x), high(x), v), Z];
    }, n, 1, enamel(color)); // prettier-ignore
  const end = 0.478;
  field(
    0xf3f0e6,
    () => -end,
    () => end,
    (x) => roof(x) - 0.052 - 0.03 * (1 - (x / 0.52) ** 2),
    (x) => roof(x) - 0.022,
    18,
  ); // the white roof
  field(
    0xb0231c,
    () => -end + 0.006,
    () => end - 0.006,
    (x) => roof(x) - 0.118 - 0.03 * (1 - (x / 0.52) ** 2),
    (x) => roof(x) - 0.067 - 0.03 * (1 - (x / 0.52) ** 2),
    18,
  ); // the red band under it
  const N = 7;
  for (let i = 0; i < N; i++) {
    const at = (f) => (v) => (f * 2 - 1) * wall(lerp(-0.2, 0.06, v)) * 0.95;
    field(
      0xd8c7a4,
      at((i + 0.1) / N),
      at((i + 0.9) / N),
      () => -0.165,
      (x) => roof(x) - 0.134 - 0.03 * (1 - (x / 0.52) ** 2),
      1,
    );
  }
  field(
    0x2b8a86,
    () => -0.345,
    () => 0.345,
    () => -0.215,
    () => -0.18,
    1,
  );
}

function small(k) {
  const o = { phase: PART.small },
    m = (color, rough) => ({ ...o, kind: OF.metal, color, rough }),
    up = [Math.PI / 2, 0, 0];
  k.at([0, 0, 0], null, () => {
    k.lathe([[0.55, -0.02], [0.56, 0.04], [0.53, 0.062], [0.5, 0.04], [0.42, 0.036]], { ...m(SILVER, 0.2), seg: 48, rot: up, ao: (x, y) => (y < 0.01 ? 0.3 : y > 0.05 ? 1 : 0.4) }); // prettier-ignore
    for (let i = 0; i < 46; i++) k.ball(0.035, { ...m(SILVER, 0.22), sub: 0, at: [Math.cos((i / 46) * TAU) * 0.535, Math.sin((i / 46) * TAU) * 0.535, 0.05] });
    k.sheet((u, v) => {
      const a = u * TAU, f = lerp(-0.2, Math.PI + 0.2, v), r = 0.452 + Math.cos(f) * 0.035;
      return [Math.cos(a) * r, Math.sin(a) * r, 0.045 + Math.sin(f) * 0.035];
    }, 48, 5, { ...m(BRASS, 0.24), kind: OF.cord, exact: true, g: (x, y, z, i) => [((i % 49) / 48) * 2.92, (Math.floor(i / 49) / 5) * 0.2] }); // prettier-ignore
    const H = 0.415;
    k.sheet((u, v) => {
      const a = u * TAU, r = H * (1 - v * 0.998);
      return [Math.cos(a) * r, Math.sin(a) * r, 0.045 + 0.035 * (1 - (r / H) ** 2)];
    }, 32, 4, { ...m(GOLDEN, 0.25), exact: true, g: (x, y) => [x, y], t: (x, y) => onRow('letters', 0.5 + (x / (2 * H)) * LETTERS_WIDE * 1.02, 0.5 + (y / (2 * H)) * 1.02) }); // prettier-ignore
  }, [1, 0.76, 1]); // prettier-ignore
}

/** Both are built into the mesh of the buckle. */
export function buildGifts(k) {
  k.matrix(SEATS.pin, () => pin(k));
  k.matrix(SEATS.small, () => small(k));
}

export function gifts(ctx) {
  const have = { pin: 0, small: 0 }, // 0 not there, 1 there
    coming = { pin: -1, small: -1 },
    m = new Matrix4(),
    back = { pin: SEATS.pin.clone().invert(), small: SEATS.small.clone().invert() };
  const place = (id, size, off) => {
    parts.value[PART[id]]
      .copy(SEATS[id])
      .multiply(m.makeTranslation(0, 0, off))
      .multiply(m.makeScale(size, size, size))
      .multiply(back[id]);
  };
  place('pin', 0, 0);
  place('small', 0, 0);
  const at = (id) => [Math.sin(WHERE[id]) * 10.5, Y, Math.cos(WHERE[id]) * 10.5];
  return {
    at,
    has: (id) => have[id] > 0,
    /** give('pin'), give('small'): fresh shows how it is put on */
    give(id, on = true, fresh = false) {
      if (!!have[id] === on) return;
      have[id] = on ? 1 : 0;
      coming[id] = on && fresh ? 0 : -1;
      if (coming[id] < 0) place(id, on ? 1 : 0, 0);
    },
    update(dt) {
      for (const id in coming) {
        if (coming[id] < 0) continue;
        const was = coming[id],
          t = (coming[id] += dt),
          f = clamp(t / 0.8);
        place(id, 0.2 + 0.8 * Math.min(1, f * 1.6), (1 - f) ** 2 * 1.2); // it comes toward the leather and is pressed on
        if (was < 0.74 && t >= 0.74) ctx.audio.play('glass.tap', { at: at(id), rate: 0.7, gain: 0.6 });
        if (f >= 1) coming[id] = -1;
      }
    },
  };
}
