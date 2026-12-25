/** Somebody seen from the other side of the globe: legs, a coat, a head and a hat. For detail 0, in place of people/people.js. y: where the feet are. sit: legs to the front */
export function peg(k, { at, h = 0, scale = 1, top, legs = 'denim', hat, sit = false }) {
  k.at(at, [0, h, 0], () => {
    const s = scale,
      up = sit ? 0.11 : 0.19;
    if (sit) k.box(0.08 * s, 0.05 * s, 0.13 * s, { at: [0, (up - 0.02) * s, 0.05 * s], kind: 'cloth', color: legs, bevel: 0 });
    else k.cyl(0.035 * s, 0.04 * s, up * s, { at: [0, (up / 2) * s, 0], seg: 5, open: true, kind: 'cloth', color: legs });
    k.cyl(0.036 * s, 0.054 * s, 0.15 * s, { at: [0, (up + 0.07) * s, 0], seg: 6, kind: 'cloth', color: top });
    k.ball(0.036 * s, { at: [0, (up + 0.18) * s, 0], sub: 0, kind: 'cloth', color: hat });
  });
}
