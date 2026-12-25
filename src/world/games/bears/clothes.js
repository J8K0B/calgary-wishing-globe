import { mixColor } from '../../../core/kit.js';
import { css } from '../../../core/palette.js';
import { clamp, lerp, smoothstep, TAU } from '../../../core/random.js';
import { grid, strand } from '../../creatures/lib/sculpt.js';
import { add, cross, lay as put, mix3, norm, pad, pose, rgb, turned } from '../../creatures/lib/parts.js';
import { HAT_AT, WAIST, trunk } from './anatomy.js';

// What they wear. Hidy: a felt hat with a wild rose of Alberta on it, a blue vest, a wide blue skirt with a white ruffle under it, a rose kerchief. Howdy: a very big hat with
// the pins of 1988 on its band, a leather vest lined with fleece, a blue bandana with dots, a belt with a brass buckle.
//
// Felt, suede and fleece are drawn by bears/look.js, which tells them apart by the phase of `cloth`.
const { sin, cos, abs, PI, max, exp } = Math;
/** What they wear is woven finer than what the shared weave was made for. */
const lay = (k, raw, o) => put(k, o.kind === 'cloth' && raw.g ? { ...raw, g: raw.g.map((q) => q * 2.3) } : raw, o);
export const FELT = 0.93,
  SUEDE = 0.86,
  FLEECE = 0.79;
const felt = (color) => ({ kind: 'cloth', phase: FELT, rough: 0.95, snow: 0.7, color }),
  suede = (color) => ({ kind: 'cloth', phase: SUEDE, rough: 0.9, snow: 0.3, color }),
  fleece = { kind: 'cloth', phase: FLEECE, rough: 0.95, snow: 0.4, color: 'canvas' },
  cloth = (color, phase = 0.3) => ({ kind: 'cloth', phase, rough: 0.9, snow: 0.3, color }),
  brass = { kind: 'metal', rough: 0.3, snow: 0, color: 'brass' };
const ROSE = 0xe5809c,
  ROSE_DEEP = 0xc7486f,
  BLUE = 0x2c5486,
  SADDLE = mixColor('leather', 'leatherDark', 0.42);

export function dress(ctx, k, B, { she, M, bodyAt, r }) {
  const form = trunk(B, she),
    /** A place on the body under the clothes: a the way round from the front, y the height, lift how far off the skin. */
    on = (a, y, lift) => form.cast([0, y, 0], [sin(a), 0, cos(a)], lift, 0.3);
  if (she) {
    hat(k, B, { rx: 0.0635, rz: 0.066, high: 0.061, brim: 0.061, curl: 0.026, color: 'felt', band: BLUE, tilt: [-0.14, 0, -0.07] });
    rose(k, B, r);
    vest(k, B, on, bodyAt, { open: 0.3, low: 0.205, color: BLUE, hem: 'felt', she });
    skirt(ctx, k, B, on);
    kerchief(k, B, form, M, r);
  } else {
    hat(k, B, { rx: 0.0675, rz: 0.071, high: 0.094, brim: 0.086, curl: 0.038, color: mixColor('leather', 'rawhide', 0.3), band: 'leatherDark', tilt: [-0.12, 0, 0.06] }); // prettier-ignore
    pins(ctx, k, B);
    vest(k, B, on, bodyAt, { open: 0.52, low: 0.176, color: SADDLE, hem: null, she });
    belt(k, B, (a, y, lift) => M.body.cast([0, y, 0], [sin(a), 0, cos(a)], lift, 0.3), bodyAt);
    bandana(ctx, k, B, form, r);
  }
}

// ---- hats -----------------------------------------------------------------------------------------
/** From the frame of the hat, its origin in the middle of the opening, to that of the bear. */
function worn([a, , c]) {
  const ca = cos(a),
    sa = sin(a),
    cc = cos(c),
    sc = sin(c);
  return ([x, y, z]) => {
    const X = x * cc - y * sc,
      Y = x * sc + y * cc;
    return [HAT_AT[0] + X, HAT_AT[1] + Y * ca - z * sa, HAT_AT[2] + Y * sa + z * ca];
  };
}
const round = (a) => abs(((a + PI) % TAU) - PI);
function shapeOf({ rx, rz, high, brim, curl }) {
  const wide = (a, t) => {
      const b = round(a),
        pinch = 0.24 * exp(-(((b - 0.62) / 0.36) ** 2)) + 0.05 * exp(-(((b - 2.2) / 0.5) ** 2));
      return (1 - 0.13 * t) * (1 - pinch * smoothstep(0.18, 1, t));
    },
    slope = (z) => -0.11 * high * (z / rz); // lower in front than behind
  return {
    /** The side of the crown, t from the brim (0) to where the top begins (1). */
    side: (a, t, out = 0) => {
      const f = wide(a, t),
        z = cos(a) * (rz * f + out);
      return [sin(a) * (rx * f + out), high * t * 0.9 + slope(z) * t, z];
    },
    /** The top, q from its edge (1) to the middle (0), with the long dent and the two for the fingers. */
    top: (a, q) => {
      const f = wide(a, 1) * (q > 0.86 ? 1 - 0.5 * (1 - q) : q * 1.0814),
        x = sin(a) * rx * f,
        z = cos(a) * rz * f,
        dent = 0.3 * high * exp(-((x / (0.3 * rx)) ** 2)) * smoothstep(1.02, 0.45, abs(z / rz)) + 0.11 * high * exp(-(((abs(x) - 0.62 * rx) / (0.24 * rx)) ** 2)) * smoothstep(-0.1, 0.6, z / rz); // prettier-ignore
      return [x, high * (0.9 + 0.13 * Math.sqrt(max(0, 1 - q * q))) + slope(z) - dent, z];
    },
    /** The brim, s from the crown (0) to its edge (1): it curls up at the sides, over the ears, and dips in front and behind. */
    brim: (a, s, up = 0) => {
      const sd = abs(sin(a)) ** 1.9,
        fr = abs(cos(a)) ** 1.6,
        w = brim * s - 0.42 * curl * sd * s ** 2.2;
      return [sin(a) * (rx + w), 0.004 * (1 - s) ** 6 + curl * sd * s ** 1.9 - 0.36 * curl * fr * s ** 1.5 * (cos(a) > 0 ? 1 : 0.7) + up, cos(a) * (rz + w * 0.97)]; // prettier-ignore
    },
  };
}
function hat(k, B, o) {
  const { d } = k,
    H = shapeOf(o),
    to = worn(o.tilt),
    n = [10, 20, 36][d],
    T = 0.0036,
    rows = (list, more) => {
      const m = list.length - 1,
        raw = grid(
          (u, v) => {
            const a = u * TAU,
              x = clamp(v, 0, 1) * m,
              i = Math.min(m - 1, Math.floor(x)),
              f = x - i,
              p = list[i](a),
              q = list[i + 1](a);
            return to(p.map((e, j) => e + (q[j] - e) * f));
          },
          n,
          m,
          { wrap: true, uv: (u, v) => [v * m * 0.01, u * TAU * o.rx], inside: more.inside },
        );
      lay(k, raw, { bones: B.hat, ...more });
    },
    mid = to([0, o.high * 0.3, 0]),
    under = to([0, 0.4, 0]),
    crown = [[0, 1], [0, 0.35, 0.75, 1], [0, 0.18, 0.4, 0.62, 0.82, 0.95, 1]][d],
    top = [[0], [0.8, 0.4, 0], [0.95, 0.84, 0.66, 0.48, 0.3, 0.14, 0]][d],
    brim = [[0, 1], [0, 0.5, 1], [0, 0.16, 0.36, 0.58, 0.8, 1]][d]; // prettier-ignore
  rows([...crown.map((t) => (a) => H.side(a, t)), ...top.map((q) => (a) => H.top(a, q))], { ...felt(o.color), inside: () => mid });
  rows(brim.map((s) => (a) => H.brim(a, s, T / 2)), { ...felt(o.color), inside: () => to([0, -1, 0]) }); // prettier-ignore
  rows(brim.map((s) => (a) => H.brim(a, s, -T / 2)), { ...felt(o.color), snow: 0, inside: () => under, shade: () => 0.86 }); // prettier-ignore
  if (d) {
    // a braid round the edge, and the band
    const m = d === 2 ? 44 : 20,
      edge = Array.from({ length: m + 1 }, (_, i) => to(H.brim((i / m) * TAU, 1)));
    lay(k, strand(edge, d === 2 ? 0.0027 : 0.0032, d === 2 ? 5 : 3, { tip: false }), { ...suede(o.band), bones: B.hat });
    // its inside, for when it is lifted
    rows([(a) => H.side(a, 0, -0.002), (a) => H.side(a, 0.6, -0.004), () => [0, o.high * 0.5, 0]], {
      ...felt(mixColor(o.color, 'leatherDark', 0.55)),
      snow: 0,
      inside: () => to([0, 0.2, 0]).map((e, i) => e + (e - mid[i]) * 9),
      shade: (x, y) => 0.75,
    });
  }
  const band = [[0.02, 0.004], [0.3, 0.004]], // prettier-ignore
    fine = [[0.01, 0.0006], [0.035, 0.0036], [0.27, 0.0034], [0.3, 0.0006]]; // prettier-ignore
  rows((d === 2 ? fine : band).map(([t, out]) => (a) => H.side(a, t, out)), { ...(o.color === 'felt' ? cloth(o.band) : suede(o.band)), snow: 0.2, inside: () => mid }); // prettier-ignore
  if (d === 2 && o.color !== 'felt') {
    // a buckle of silver on the side of his
    const q = to(H.side(-1.35, 0.15, 0.0045)),
      Z = norm(add(q, to([0, o.high * 0.16, 0]), -1)),
      X = norm(cross([0, 1, 0], Z));
    lay(k, pose(turned([[0.0001, 0.0024], [0.0052, 0.002], [0.0068, 0.0008], [0.0072, -0.001]].reverse(), 16), q, X, Z, cross(Z, X).map((e) => -e)), { ...brass, color: 'silver', bones: B.hat }); // prettier-ignore
  }
  return { H, to };
}

/** The wild rose of Alberta: five petals with a notch, and gold in the middle. */
function rose(k, B, r) {
  const { d } = k,
    H = shapeOf({ rx: 0.0635, rz: 0.066, high: 0.061, brim: 0.061, curl: 0.026 }),
    to = worn([-0.14, 0, -0.07]),
    a0 = 0.66,
    at = to(H.side(a0, 0.24, 0.0062)),
    Z = norm(add(add(at, to([0, 0.012, 0]), -1), [0.004, 0.012, 0.01])),
    X = norm(cross([0.1, 1, 0], Z)),
    Y = cross(Z, X);
  if (!d) {
    k.ball(0.0185, { at, scale: [1, 1, 0.6], sub: 2, kind: 'cloth', phase: 0.2, color: ROSE, bone: B.bloom });
    return;
  }
  // three leaves behind it
  for (const [i, a] of [2.5, 3.5, 5.6].entries())
    lay(
      k,
      pose(
        pad(
          (u, v) => {
            const w = 0.0068 * Math.sqrt(sin(clamp(u * 0.96 + 0.02) * PI)),
              x = 0.009 + u * 0.021;
            return [cos(a) * x - sin(a) * v * w, sin(a) * x + cos(a) * v * w, -0.002 + 0.0035 * v * v - 0.006 * u * u];
          },
          d === 2 ? 3 : 2,
          2,
          0.0008,
        ),
        at,
        X,
        Y,
        Z,
      ),
      { ...cloth(mixColor('pineLight', 'moss', i * 0.3), 0.15), snow: 0.1, bones: B.bloom },
    );
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU + 0.3 + (r() - 0.5) * 0.12,
      lean = 0.0045 + r() * 0.002,
      len = 0.0168 * (0.94 + r() * 0.12),
      raw = pad(
        (u, v) => {
          const w = 0.0112 * Math.sqrt(clamp(sin(clamp(u * 0.8 + 0.07) * PI))),
            x = 0.0018 + u * len * (1 - 0.13 * exp(-((v / 0.35) ** 2)) * u * u);
          return [cos(a) * x - sin(a) * v * w, sin(a) * x + cos(a) * v * w, lean * (1 - (1 - u) ** 2) + 0.0036 * v * v * u - 0.003 * u ** 4];
        },
        d === 2 ? 4 : 2,
        d === 2 ? 4 : 2,
        0.0009,
      ),
      o = pose(raw, at, X, Y, Z);
    lay(k, o, {
      ...cloth(ROSE, 0.2),
      snow: 0.1,
      bones: B.bloom,
      paint: (x, y, z, j) => mix3(mix3(rgb(ROSE_DEEP), rgb(ROSE), smoothstep(0.75, 0.2, raw.g[j * 2])), rgb(0xf9dfe2), smoothstep(0.34, 0.02, raw.g[j * 2]) * 0.8), // prettier-ignore
    });
  }
  k.ball(0.0043, { at: add(at, Z, 0.0028), sub: 1, ...cloth(0xd8a12c, 0.2), bone: B.bloom });
  if (d === 2)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + r(),
        q = 0.0058 + 0.0022 * r(),
        tip = add(add(add(at, X, cos(a) * q), Y, sin(a) * q), Z, 0.0062 + 0.0012 * r());
      k.ball(0.00095, { at: tip, sub: 0, ...cloth(0xf2c14b, 0.2), bone: B.bloom });
    }
}

// ---- the pins of 1988 ------------------------------------------------------------------------------
/** Eight small pictures, side by side: everybody traded pins that winter. */
const PINS = 8;
function pinInk(ctx) {
  return ctx.ink.region('bears:pins', PINS * 44, 44, (c, { h }) => {
    const disc = (i, color, draw) => {
      c.save();
      c.translate((i + 0.5) * h, h / 2);
      c.fillStyle = css(color);
      c.beginPath();
      c.arc(0, 0, h * 0.47, 0, TAU);
      c.fill();
      c.scale(h / 44, h / 44);
      draw();
      c.restore();
    };
    const fill = (color, ...p) => {
        c.fillStyle = css(color);
        c.beginPath();
        for (const [x, y] of p) c.lineTo(x, y);
        c.closePath();
        c.fill();
      },
      star = (color, n, R, q) => fill(color, ...Array.from({ length: n * 2 }, (_, i) => [sin((i * PI) / n) * (i % 2 ? q : R), -cos((i * PI) / n) * (i % 2 ? q : R)])); // prettier-ignore
    disc(0, 'riverBlue', () => {
      fill('felt', [-17, 11], [-7, -9], [-2, 0], [5, -13], [17, 11]);
      fill('sky', [5, -13], [9, -4], [5, -1], [2, -6]);
    });
    disc(1, 'felt', () => {
      // the saddle of the Dome
      c.strokeStyle = css('signal');
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-15, -7);
      c.quadraticCurveTo(0, 9, 15, -7);
      c.stroke();
      c.fillStyle = css('riverBlue');
      c.fillRect(-12, 7, 24, 5);
    });
    disc(2, 'signal', () => star('felt', 5, 15, 6.5));
    disc(3, 'turquoise', () => {
      c.strokeStyle = css('felt'); // a snowflake
      c.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        c.beginPath();
        c.moveTo(-sin((i * PI) / 3) * 14, cos((i * PI) / 3) * 14);
        c.lineTo(sin((i * PI) / 3) * 14, -cos((i * PI) / 3) * 14);
        c.stroke();
      }
    });
    disc(4, 'amber', () => {
      c.fillStyle = css('leatherDark'); // a hat
      c.beginPath();
      c.ellipse(0, 7, 15, 4.5, 0, 0, TAU);
      c.fill();
      c.fillRect(-7, -8, 14, 14);
    });
    disc(5, 'wine', () => {
      c.fillStyle = css('felt'); // a heart
      c.beginPath();
      c.moveTo(0, 13);
      c.bezierCurveTo(-20, -2, -10, -16, 0, -6);
      c.bezierCurveTo(10, -16, 20, -2, 0, 13);
      c.fill();
    });
    disc(6, 'goldLeaf', () => {
      c.strokeStyle = css('ink'); // a skate
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo(-13, 9);
      c.lineTo(11, 9);
      c.quadraticCurveTo(15, 9, 14, 4);
      c.stroke();
      fill('ink', [-9, -12], [-1, -12], [1, -2], [10, 1], [10, 5], [-9, 5]);
    });
    disc(7, 'pineLight', () => {
      c.fillStyle = css('felt'); // the paw of a bear
      for (const [x, y, q] of [[0, 5, 7.5], [-10, -4, 3.6], [-3.6, -9, 3.8], [3.6, -9, 3.8], [10, -4, 3.6]]) c.beginPath(), c.arc(x, y, q, 0, TAU), c.fill(); // prettier-ignore
    });
  });
}
/** One pin, its back at `at`, facing Z. */
function pin(k, bone, ink, i, at, Z, size) {
  const { d } = k,
    X = norm(cross([0, 1, 0], Z)),
    Y = cross(Z, X),
    n = d === 2 ? 12 : 6,
    face = { p: [], n: [], g: [], i: [], t: [] };
  for (let j = 0; j <= n; j++) {
    const a = (j / n) * TAU,
      q = j ? [cos(a) * size, sin(a) * size] : [0, 0];
    face.p.push(...add(add(add(at, X, q[0]), Y, q[1]), Z, j ? 0.0012 : 0.0019));
    face.n.push(...norm(add(add(Z, X, q[0] * 40), Y, q[1] * 40)));
    face.g.push(0, 0);
    face.t.push((i + 0.5 + (q[0] / size) * 0.48) / PINS, 0.5 + (q[1] / size) * 0.48);
    if (j) face.i.push(0, j, j === n ? 1 : j + 1);
  }
  lay(k, face, { kind: 'paint', color: 'felt', rough: 0.25, snow: 0, ink, bones: bone });
  if (d === 2)
    lay(k, strand(Array.from({ length: n + 1 }, (_, j) => add(add(add(at, X, cos((j / n) * TAU) * size), Y, sin((j / n) * TAU) * size), Z, 0.0008)), 0.001, 3, { tip: false }), { ...brass, color: 'goldLeaf', bones: bone }); // prettier-ignore
}
function pins(ctx, k, B) {
  if (!k.d) return;
  const ink = pinInk(ctx),
    o = { rx: 0.0675, rz: 0.071, high: 0.094, brim: 0.086, curl: 0.038 },
    H = shapeOf(o),
    to = worn([-0.12, 0, 0.06]);
  // [which, way round, height on the crown, size]
  for (const [i, a, t, q] of [[1, 0.08, 0.17, 0.0105], [0, 0.52, 0.2, 0.009], [5, -0.42, 0.16, 0.0085], [2, 0.93, 0.13, 0.0088], [6, -0.86, 0.19, 0.0095], [3, 0.3, 0.47, 0.0085], [7, -0.24, 0.43, 0.0088], [4, 0.74, 0.44, 0.0082]]) { // prettier-ignore
    const at = to(H.side(a, t, t < 0.3 ? 0.0042 : 0.0012)),
      Z = norm(add(at, to(H.side(a, t - 0.05, -0.02)), -1));
    pin(k, B.hat, ink, i, at, Z, q);
  }
}

// ---- vests, belt, skirt ----------------------------------------------------------------------------
/** A vest cut to the body: from one edge in front round the back to the other, lower under the arms. */
function vest(k, B, on, bodyAt, { open, low, color, hem, she }) {
  const { d } = k,
    side = (a) => exp(-(((a - 1.5) / 0.46) ** 4)),
    top = (a) => lerp(0.294, 0.224, side(a)) - 0.012 * smoothstep(open + 0.5, open, a),
    bottom = (a) => low + (she ? -0.004 : -0.02) * exp(-(((a - open) / 0.3) ** 2)) + 0.006 * smoothstep(1.2, 2.6, a),
    front = (y) => open + (she ? 0.1 : 0.2) * smoothstep(0.24, 0.3, y) + (she ? 0.12 : 0.18) * smoothstep(low + 0.03, low - 0.015, y), // the edge swings outward at the top and at the bottom
    lift = she ? 0.0048 : 0.0068,
    at = (s, u, v, up = 0) => {
      const a = lerp(open, PI, u),
        y = lerp(bottom(a), top(a), v),
        A = u < 0.4 ? a + (front(y) - open) * (1 - u / 0.4) ** 2 : a,
        p = on(A, y, lift + up);
      return [p[0] * s, p[1], p[2]];
    },
    stuff = she ? cloth(color, 0.4) : suede(color),
    bones = (x, y, z) => bodyAt(x * 0.86, y, z * 0.86);
  const nu = [5, 10, 18][d],
    nv = [1, 3, 6][d];
  for (const s of [1, -1]) {
    lay(k, grid((u, v) => at(s, u, v), nu, nv, { inside: () => [0, 0.24, 0], uv: (u, v) => [v * 0.11, u * 0.27] }), {
      ...stuff,
      bones,
      shade: (x, y) => lerp(0.86, 1, smoothstep(0.17, 0.25, y)),
    });
    if (!d) continue;
    // over the shoulder, close to the neck
    const strap = grid(
      (u, v) => {
        const a = lerp(0.62, 2.5, u),
          q = at(s, clamp((a - open) / (PI - open)), 1),
          h = Math.sin(clamp(u) * PI),
          x = lerp(q[0], s * lerp(0.046, 0.078, v), smoothstep(0, 0.3, h));
        return [x, lerp(q[1] - 0.004, 0.3035 - 0.012 * v * v, h ** 0.6), lerp(q[2], lerp(0.036, -0.036, u), smoothstep(0, 0.6, h))];
      },
      d === 2 ? 8 : 4,
      d === 2 ? 2 : 1,
      { inside: () => [0, 0.2, 0], uv: (u, v) => [u * 0.12, v * 0.03] },
    );
    lay(k, strap, { ...stuff, bones: B.chest });
    // its edges: white piping for her, rolls of fleece for him
    const line = (fn, n) => Array.from({ length: n + 1 }, (_, i) => fn(i / n)),
      edge = (pts, w = 1) =>
        lay(k, strand(pts, (she ? 0.0019 : 0.0062) * w, d === 2 ? (she ? 3 : 6) : she ? 3 : 4), {
          ...(she ? felt(hem) : fleece),
          bones,
        });
    const m = d === 2 ? 1 : 0.45;
    edge(line((t) => at(s, 0, t, 0.001), Math.round(10 * m)));
    edge(line((t) => at(s, t, 0, 0.001), Math.round(18 * m)));
    if (!she) edge(line((t) => at(s, lerp(0.21, 0.72, t), 1, -0.001), Math.round(14 * m)), 0.92);
    else if (d === 2) edge(line((t) => at(s, lerp(0.16, 0.74, t), 1, 0.0004), 14));
    if (d < 2) continue;
    if (she) {
      // three pearl snaps, and a small rose sewn on the yoke
      for (const t of [0.24, 0.5, 0.76]) k.ball(0.0031, { at: at(s, 0.045, t, 0.0012), sub: 0, kind: 'skin', phase: 0.2, rough: 0.18, color: 'felt', snow: 0, bone: B.chest }); // prettier-ignore
      const c = at(s, 0.17, 0.72, 0.0014);
      for (let i = 0; i < 5; i++) k.ball(0.0031, { at: add(c, [sin((i / 5) * TAU) * 0.0036, cos((i / 5) * TAU) * 0.0036, 0]), scale: [1, 1, 0.45], sub: 0, ...cloth(ROSE, 0.2), bone: B.chest }); // prettier-ignore
      k.ball(0.0016, { at: add(c, [0, 0, 0.0008]), sub: 0, ...cloth(0xf2c14b, 0.2), bone: B.chest });
    } else {
      // a stitched pocket, and a horn button
      const q = (u, v) => at(s, lerp(0.09, 0.25, u), lerp(0.18, 0.44, v), 0.0014),
        rim = [[0, 1], [0.02, 0.2], [0.18, 0], [0.82, 0], [0.98, 0.2], [1, 1]].map(([u, v]) => q(u, v)); // prettier-ignore
      lay(k, grid((u, v) => q(u, v), 4, 2, { inside: () => [0, 0.22, 0], uv: (u, v) => [v * 0.03, u * 0.04] }), { ...suede(mixColor('leather', 'leatherDark', 0.7)), bones }); // prettier-ignore
      lay(k, strand(rim, 0.0009, 3), { ...cloth('rawhide'), bones });
      k.ball(0.0042, { at: at(s, 0.055, 0.55, 0.0016), scale: [1, 1, 0.6], sub: 1, kind: 'skin', phase: 0.2, color: 'leatherDark', snow: 0, bone: B.belly }); // prettier-ignore
    }
  }
}

/** A belt under the belly, and a buckle one could serve an egg on. */
function belt(k, B, on, bodyAt) {
  const { d } = k,
    y = (a) => 0.1295 + 0.012 * (1 - cos(a)) * 0.5,
    n = [10, 20, 36][d];
  lay(
    k,
    grid(
      (u, v) => {
        const a = u * TAU,
          edge = abs(v - 0.5) * 2;
        return on(a, y(a) + (v - 0.5) * 0.019, 0.0042 * (1 - 0.6 * edge ** 6));
      },
      n,
      d === 2 ? 2 : 1,
      { wrap: true, inside: () => [0, 0.13, 0], uv: (u, v) => [u * 0.6, v * 0.02] },
    ),
    { ...suede('leatherDark'), bones: (x, q, z) => bodyAt(x * 0.86, q, z * 0.86) },
  );
  const at = on(0, y(0), 0.0062),
    Z = norm([0, -0.34, 1]),
    X = [1, 0, 0],
    Y = cross(Z, X),
    bones = [[B.belly, 0.6], [B.hips, 0.4]]; // prettier-ignore
  const oval = turned([[0.0205, -0.002], [0.0205, 0.0012], [0.0188, 0.0026], [0.0165, 0.0016], [0.0145, 0.0022], [0.0001, 0.0034]], [6, 10, 20][d]); // prettier-ignore
  for (let i = 0; i < oval.p.length; i += 3) oval.p[i] *= 1.24;
  lay(k, pose(oval, at, X, Z, Y.map((e) => -e)), { ...brass, bones }); // prettier-ignore
  if (d < 2) return;
  // on it a paw, worked in relief
  for (const [x, q, w] of [[0, -0.0024, 0.0052], [-0.0072, 0.0036, 0.0024], [-0.0026, 0.0066, 0.0026], [0.0026, 0.0066, 0.0026], [0.0072, 0.0036, 0.0024]]) // prettier-ignore
    k.ball(w, { at: add(add(add(at, X, x), Y, q), Z, 0.0028), scale: [1, 0.9, 0.42], sub: 0, ...brass, color: 'goldLeaf', skin: () => bones });
}

/** Round and wide, with a white ruffle under it, made for turning. */
function skirt(ctx, k, B, on) {
  const { d } = k,
    folds = 13,
    FOLD = 0.0092,
    low = 0.079,
    /** v from the waist to the hem; wave: how deep the folds are. */
    at = (a, v, wave, out = 0, drop = 0) => {
      const flare = v ** 0.8,
        rx = lerp(0.098, 0.153, flare) + 0.012 * sin(v * PI) ** 1.2,
        rz = lerp(0.092, 0.15, flare) + 0.017 * sin(v * PI) ** 1.2,
        q = 1 + (wave * v ** 1.3 * cos(a * folds + 0.6 * sin(a * 3))) / rx,
        y = lerp(WAIST, low - drop, v ** 0.94) + 0.003 * v * sin(a * 3 + 1);
      return [sin(a) * (rx * q + out), y, cos(a) * (rz * q + out) + 0.011];
    },
    bones = (x, y, z) => {
      // it hangs from the hips and swings by quarters
      const a = Math.atan2(x, z - 0.011),
        v = smoothstep(WAIST - 0.012, low + 0.02, y),
        w = (c) => max(0, cos(a - c)) ** 2;
      return [[B.belly, 0.35 * (1 - v)], [B.hips, 0.65 * (1 - v) + 0.12 * v], [B.skirtF, 0.88 * v * w(0)], [B.skirtL, 0.88 * v * w(PI / 2)], [B.skirtB, 0.88 * v * w(PI)], [B.skirtR, 0.88 * v * w(-PI / 2)]]; // prettier-ignore
    },
    n = [13, 39, 78][d],
    m = [2, 4, 6][d],
    hem = ctx.ink.region('bears:hem', 512, 64, hemInk);
  const wrap = (fn, nu, nv, o = {}) => grid((u, v) => fn(u * TAU, clamp(v)), nu, nv, { wrap: true, uv: (u, v) => [v * 0.13, u * 0.85], ...o });
  const outer = wrap((a, v) => at(a, v, FOLD), n, m, { inside: (u, v, p) => [0, p[1] + 0.03, 0.011] });
  outer.t = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) outer.t.push(((i / n) * 3) % 1.0001, 1 - j / m);
  lay(k, outer, { ...cloth(BLUE, 0.42), snow: 0.2, bones, shade: (x, y) => lerp(1, 0.86, smoothstep(0.12, 0.2, y)) });
  if (d) {
    // the border runs round in three lengths, just off the cloth
    const v0 = 0.68,
      per = Math.round(n / 3);
    for (let t = 0; t < 3; t++) {
      const raw = grid((u, v) => at(((t + u) / 3) * TAU, lerp(v0, 0.985, clamp(v)), FOLD, 0.0012), per, d === 2 ? 2 : 1, { inside: (u, v, p) => [0, p[1] + 0.03, 0.011], uv: (u, v) => [v * 0.04, u * 0.28] }); // prettier-ignore
      raw.t = [];
      const rows = d === 2 ? 2 : 1;
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= per; i++) raw.t.push(i / per, 1 - j / rows);
      lay(k, raw, { ...cloth(BLUE, 0.42), snow: 0.2, bones, ink: hem });
    }
  }
  // the ruffle: its folds are finer, and it is seen from inside too
  const ruffle = (a, v, out) => {
      const w = lerp(0.62, 1, v),
        p = at(a, w, FOLD * 0.9, -0.0035 + out, 0.0125 * smoothstep(0.5, 1, v)),
        q = 0.0046 * smoothstep(0.3, 1, v) * sin(a * 26);
      return [p[0] + sin(a) * q, p[1], p[2] + cos(a) * q];
    },
    nr = [13, 52, 104][d];
  for (const inside of d === 2 ? [0, 1] : [0])
    lay(k, wrap((a, v) => ruffle(a, v, inside * -0.0012), nr, d ? 2 : 1, { inside: (u, v, p) => (inside ? [p[0] * 3, p[1], p[2] * 3] : [0, p[1] + 0.02, 0.011]) }), { ...cloth('felt', 0.3), snow: 0, bones, shade: () => (inside ? 0.8 : 1) }); // prettier-ignore
  // the waistband
  const band = [[-0.006, 0.0036], [0.001, 0.0062], [0.0085, 0.0052], [0.011, 0.002]]; // prettier-ignore
  lay(
    k,
    grid(
      (u, v) => {
        const x = clamp(v) * 3,
          i = Math.min(2, Math.floor(x)),
          [h0, o0] = band[i],
          [h1, o1] = band[i + 1];
        return on(u * TAU, WAIST + lerp(h0, h1, x - i), lerp(o0, o1, x - i) + 0.001);
      },
      [10, 20, 36][d],
      d ? 3 : 1,
      { wrap: true, inside: () => [0, WAIST, 0], uv: (u, v) => [u * 0.6, v * 0.02] },
    ),
    { ...felt('felt'), snow: 0.1, bones: [[B.belly, 0.4], [B.hips, 0.6]] }, // prettier-ignore
  );
}
/** Along the hem: a white zigzag, and between its teeth small wild roses. Three times round her. */
function hemInk(c, { w, h }) {
  const n = 16,
    s = w / n;
  c.lineJoin = 'round';
  c.strokeStyle = css('felt');
  c.lineWidth = h * 0.085;
  c.beginPath();
  for (let i = -1; i <= n * 2 + 1; i++) c.lineTo((i * s) / 2, h * (i % 2 ? 0.86 : 0.62));
  c.stroke();
  c.lineWidth = h * 0.04;
  c.beginPath();
  c.moveTo(0, h * 0.09);
  c.lineTo(w, h * 0.09);
  c.stroke();
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * s,
      y = h * 0.36,
      big = i % 2 === 0;
    c.fillStyle = big ? '#e88aa9' : css('felt');
    for (let j = 0; j < 5; j++) {
      const a = (j / 5) * TAU,
        q = big ? h * 0.085 : h * 0.045;
      c.beginPath();
      c.arc(x + sin(a) * q, y - cos(a) * q, q * 0.92, 0, TAU);
      c.fill();
    }
    c.fillStyle = css('goldLeaf');
    c.beginPath();
    c.arc(x, y, h * (big ? 0.045 : 0.028), 0, TAU);
    c.fill();
  }
}

// ---- round the neck --------------------------------------------------------------------------------
/** The way round the neck, under the chin. */
const collar = (form, lift, front = 0) => (a) => {
  const y = 0.3045 - (0.0165 + front) * smoothstep(-0.35, 1, cos(a));
  return form.cast([0, y, 0], [sin(a), 0, cos(a)], lift, 0.3);
};
function roll(k, B, form, color, r0, o = {}) {
  const { d } = k,
    n = [9, 18, 30][d],
    ring = collar(form, r0 * 0.55),
    pts = Array.from({ length: n + 1 }, (_, i) => ring((i / n) * TAU));
  lay(k, strand(pts, (t) => r0 * (0.92 + 0.12 * sin(t * 31)), [3, 5, 7][d], { tip: false }), { ...cloth(color, 0.35), snow: 0.3, bones: B.chest, ...o }); // prettier-ignore
  return ring;
}
/** A small kerchief of rose cotton, tied to one side. */
function kerchief(k, B, form, M, r) {
  const { d } = k,
    ring = roll(k, B, form, ROSE, 0.0084),
    a0 = 0.62,
    at = add(ring(a0), norm([sin(a0), 0.1, cos(a0)]), 0.005);
  if (!d) return;
  const Z = norm([sin(a0) * 0.8, 0.12, cos(a0)]),
    X = norm(cross([0, 1, 0], Z)),
    Y = cross(Z, X);
  k.ball(0.0086, { at, scale: [1, 0.9, 0.9], sub: 1, ...cloth(ROSE, 0.35), bone: B.chest });
  for (const [a, len, w] of [[-0.75, 0.036, 0.0145], [-1.95, 0.03, 0.013], [0.55, 0.02, 0.011], [2.75, 0.019, 0.011]]) { // prettier-ignore
    const tail = len > 0.025,
      raw = pad(
        (u, v) => {
          const q = 0.004 + w * (tail ? u ** 0.7 : sin(clamp(u * 0.86 + 0.06) * PI) ** 0.7),
            x = 0.004 + u * len * (tail ? 1 - 0.22 * (1 - v * v) * u : 1);
          return [cos(a) * x - sin(a) * v * q, sin(a) * x + cos(a) * v * q, 0.005 * sin(u * 2.4) + 0.003 * sin(v * 3 + u * 5) * u - (tail ? 0.006 * u * u : 0)]; // prettier-ignore
        },
        d === 2 ? 5 : 2,
        d === 2 ? 3 : 2,
        tail ? 0.0011 : 0.0032,
      );
    lay(k, pose(raw, at, X, Y, Z), {
      ...cloth(ROSE, 0.35),
      snow: 0.2,
      bones: (x, y, z, i) => [[B.chest, 1 - (tail ? 0.8 : 0.3) * raw.g[i * 2]], [B.scarf, (tail ? 0.8 : 0.3) * raw.g[i * 2]]], // prettier-ignore
      swing: (x, y, z, i) => (tail ? 0.12 * raw.g[i * 2] ** 2 : 0),
      shade: (x, y, z, i) => 1 - 0.2 * (1 - raw.g[i * 2]),
    });
  }
}
/** A bandana that hangs over the chest in a point, with dots. */
function bandana(ctx, k, B, form, r) {
  const { d } = k,
    ring = roll(k, B, form, 'turquoise', 0.0096),
    dots = ctx.ink.region('bears:dots', 128, 96, (c, { w, h }) => {
      c.fillStyle = css('felt');
      for (let j = 0; j < 7; j++)
        for (let i = 0; i < 9; i++) {
          c.beginPath();
          c.arc(((i + (j % 2) / 2) * w) / 8.5, ((j + 0.55) * h) / 7, 3.4, 0, TAU);
          c.fill();
        }
      c.fillRect(0, h * 0.955, w, h * 0.03);
    }),
    nu = [4, 8, 12][d],
    nv = [2, 4, 7][d],
    at = (u, v) => {
      // u along the neck, v down to the point
      const a = lerp(-0.98, 0.98, u),
        top = ring(a * (1 - v * 0.86)),
        y = lerp(top[1] - 0.003, 0.226, v * (1 - 0.35 * abs(u * 2 - 1) ** 2)),
        p = form.cast([0, y, 0], [sin(a * (1 - v * 0.9)), 0, cos(a * (1 - v * 0.9))], 0.0092 + 0.003 * sin(u * 9 + v * 4) * v + 0.004 * v, 0.3);
      return p;
    },
    raw = grid((u, v) => at(clamp(u), clamp(v)), nu, nv, { inside: () => [0, 0.26, -0.05], uv: (u, v) => [v * 0.07, u * 0.12] });
  raw.t = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) raw.t.push(lerp(i / nu, 0.5, (j / nv) * 0.9), 1 - j / nv);
  lay(k, raw, {
    ...cloth('turquoise', 0.35),
    snow: 0.2,
    ink: d ? dots : null,
    bones: (x, y) => {
      const q = smoothstep(0.285, 0.225, y) * 0.7;
      return [[B.chest, 1 - q], [B.scarf, q]]; // prettier-ignore
    },
  });
  if (!d) return;
  // the knot at the back of the neck, with two short ends
  const b = add(ring(PI - 0.2), [0, 0, -0.005]);
  k.ball(0.0092, { at: b, sub: 1, ...cloth('turquoise', 0.35), bone: B.chest });
  for (const s of [1, -1]) {
    const o = pad(
      (u, v) => [b[0] + s * (0.004 + u * 0.02) + v * 0.002, b[1] - u * 0.028 - v * s * 0.004, b[2] - 0.004 - 0.004 * sin(u * 3) + v * 0.007 * u],
      d === 2 ? 4 : 2,
      2,
      0.001,
    );
    lay(k, o, { ...cloth('turquoise', 0.35), snow: 0.2, bones: B.chest });
  }
}
