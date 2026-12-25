// The ice. What stands in the Saddledome when nobody has asked for anything else.
import { FLOOR, RINK } from '../shape.js';

const { sin, cos, PI, sign, abs, max } = Math;
/** The outline of the rink, f: 0..1 round it, grown by `out`. */
export const outline = (f, out = 0) => {
  const a = f * PI * 2,
    n = 9,
    c = cos(a),
    s = sin(a),
    q = (abs(s) ** n + abs(c) ** n) ** (-1 / n);
  return [s * q * (RINK.x + out), c * q * (RINK.z + out)];
};

export default {
  id: 'hockey',
  crowd: 0.7,
  static(k) {
    const n = [24, 48, 96][k.d];
    k.cyl(FLOOR.r + 0.12, FLOOR.r + 0.12, 0.03, { at: [0, FLOOR.y - 0.03, 0], seg: n, kind: 'concrete', color: 'concrete', snow: 0 });
    k.sheet(
      (u, v) => {
        const [x, z] = outline(-u);
        return [x * v, FLOOR.y + 0.004, z * v];
      },
      n,
      1,
      { kind: 'ice', color: 'snow', snow: 0 },
    );
    k.sheet(
      (u, v) => {
        const [x, z] = outline(u, 0.012);
        return [x, FLOOR.y + v * RINK.boards, z];
      },
      n,
      1,
      { kind: 'paint', color: 'felt', snow: 0, two: true },
    );
  },
};
