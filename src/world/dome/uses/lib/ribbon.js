// Bands of cloth that wave: members of a folk (cast.js). They hang down from where they are put, or fly behind it (tip).
//
//   h.folk([ribbon({ long: 2, wide: .05, color: 'signal' })])          street measures; joints: n of them, one below the other
//   ribbon({ long: 2, wide: .07, fold: .3, screw: 5 })                 gathered silk that turns about itself on the way down: it is never seen edge on
//   cast.put(0, { x, y, z, h, tip, move: waves, t, o: { k: .2, long: 1.3, bend: 0 } })        k: how far it swings, long: how far apart the waves are
const { sin, cos } = Math;
export function ribbon({
  long = 1,
  wide = 0.04,
  color = 'signal',
  trim = null,
  n = 7,
  taper = 0.3,
  fold = 0.1,
  screw = 0,
  kind = 'cloth',
} = {}) {
  const bones = { root: [null, [0, 0, 0]] };
  for (let i = 1; i < n; i++) bones[`s${i}`] = [i > 1 ? `s${i - 1}` : 'root', [0, (-long * i) / n, 0]];
  const names = Object.keys(bones);
  return {
    bones,
    thing(k, on) {
      const at = names.map((b) => on(b).bone),
        skin = (x, y) => {
          const q = Math.max(0, Math.min(n - 1.001, (-y / long) * n - 0.5)),
            i = Math.floor(q);
          return [
            [at[i], 1 - (q - i)],
            [at[i + 1], q - i],
          ];
        },
        w = (v) => wide * (1 - taper * v),
        full = fold > 0.2,
        cloth = (u, v) => {
          const x = (u - 0.5) * w(v),
            z = fold * wide * sin(u * (full ? 9.42 : 6.28)),
            c = cos(screw * v),
            d = sin(screw * v);
          return [x * c - z * d, -v * long, x * d + z * c];
        };
      k.sheet(cloth, full ? 6 : 2, n * 3, { kind, color, snow: 0, two: true, exact: k.d > 0, rough: 0.55, skin });
      if (trim && k.d) for (const s of [-0.5, 0.42]) k.sheet((u, v) => [(s + u * 0.08) * w(v), -v * long, 0.001 + 0.1 * wide * sin((s + 0.5 + u * 0.08) * 6.28)], 1, n * 3, { kind, color: trim, snow: 0, two: true, exact: true, skin }); // prettier-ignore
    },
  };
}
export function waves(b, t = 0, { k = 0.2, long = 1, bend = 0, seed = 0, side = 0 } = {}) {
  let i = 0;
  for (const n in b) {
    const j = b[n];
    if (!j || n === 'root') continue;
    i++;
    j.rx = bend + k * sin(t - (i * 1.15) / long + seed * 9);
    j.rz = side + 0.4 * k * sin(t * 0.63 - (i * 0.8) / long + seed * 21);
  }
}
