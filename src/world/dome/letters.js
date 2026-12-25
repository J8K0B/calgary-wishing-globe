// The letters of the sign, as strokes: the same line thickened a little gives the metal body, thinned a little the milky face in front of it.
const { cos, sin, PI, hypot, max } = Math;

/** Every letter is 1 high. w: its width. strokes: centre lines; r: how round a corner is; closed: a ring. */
const T = 0.215; // the stroke
const H = T / 2;
const box = (w) => [H, w - H, H, 1 - H];
const LETTERS = {
  S: (w = 0.66) => {
    const [l, r, b, t] = box(w),
      m = 0.5;
    return { w, strokes: [{ r: 0.17, p: [[r, 0.7], [r, t], [l, t], [l, m], [r, m], [r, b], [l, b], [l, 0.3]] }] }; // prettier-ignore
  },
  A: (w = 0.78) => ({
    w,
    strokes: [
      { r: 0.02, p: [[H * 0.92, 0], [w / 2 - 0.075, 1 - H], [w / 2 + 0.075, 1 - H], [w - H * 0.92, 0]] }, // prettier-ignore
      { r: 0, p: [[w * 0.27, 0.27], [w * 0.73, 0.27]], tie: true }, // prettier-ignore
    ],
  }),
  D: (w = 0.7) => {
    const [l, r, b, t] = box(w);
    return { w, strokes: [{ closed: true, r: [0.015, 0.25, 0.25, 0.015], p: [[l, b], [r, b], [r, t], [l, t]] }] }; // prettier-ignore
  },
  O: (w = 0.72) => {
    const [l, r, b, t] = box(w);
    return { w, strokes: [{ closed: true, r: 0.235, p: [[l, b], [r, b], [r, t], [l, t]] }] }; // prettier-ignore
  },
  L: (w = 0.55) => ({ w, strokes: [{ r: 0.01, p: [[H, 1], [H, H], [w, H]] }] }), // prettier-ignore
  E: (w = 0.59) => ({
    w,
    strokes: [
      { r: 0.01, p: [[w, 1 - H], [H, 1 - H], [H, H], [w, H]] }, // prettier-ignore
      { r: 0, p: [[H, 0.5], [w * 0.9, 0.5]], tie: true }, // prettier-ignore
    ],
  }),
  M: (w = 0.92) => ({
    w,
    strokes: [
      { r: 0, p: [[H, 0], [H, 1]] }, // prettier-ignore
      { r: 0, p: [[w - H, 0], [w - H, 1]] }, // prettier-ignore
      { r: 0.01, p: [[H, 1 - H * 1.1], [w / 2, 0.36], [w - H, 1 - H * 1.1]], tie: true }, // prettier-ignore
    ],
  }),
};

/** Round the corners of a line. n: points per corner. */
function round(p, r, closed, n) {
  const out = [];
  p.forEach((q, i) => {
    const a = p[(i - 1 + p.length) % p.length],
      b = p[(i + 1) % p.length],
      R = Array.isArray(r) ? r[i] : r;
    if ((!closed && (i === 0 || i === p.length - 1)) || R < 0.012 || n < 1) return out.push(q);
    const la = hypot(a[0] - q[0], a[1] - q[1]),
      lb = hypot(b[0] - q[0], b[1] - q[1]),
      ua = [(a[0] - q[0]) / la, (a[1] - q[1]) / la],
      ub = [(b[0] - q[0]) / lb, (b[1] - q[1]) / lb],
      k = Math.min(R, la * 0.5, lb * 0.5);
    for (let j = 0; j <= n; j++) {
      const t = ((j / n) * PI) / 2,
        x = k * (1 - sin(t)),
        y = k * (1 - cos(t));
      out.push([q[0] + ua[0] * x + ub[0] * y, q[1] + ua[1] * x + ub[1] * y]);
    }
  });
  return out;
}

/** Both sides of a line, h away from it: { outline } or, for a ring, { outline, holes }. cut: how much shorter its ends are. */
function ribbon(p, h, closed, cut = 0) {
  const n = p.length,
    left = [],
    right = [];
  for (let i = 0; i < n; i++) {
    const a = closed || i ? p[(i - 1 + n) % n] : null,
      b = closed || i < n - 1 ? p[(i + 1) % n] : null,
      dir = (u, v) => {
        const l = max(1e-9, hypot(v[0] - u[0], v[1] - u[1]));
        return [(v[0] - u[0]) / l, (v[1] - u[1]) / l];
      },
      d0 = a ? dir(a, p[i]) : dir(p[i], b),
      d1 = b ? dir(p[i], b) : d0;
    let mx = -(d0[1] + d1[1]),
      my = d0[0] + d1[0];
    const l = hypot(mx, my) || 1;
    mx /= l;
    my /= l;
    const s = h / max(0.35, mx * -d0[1] + my * d0[0]),
      e = a && b ? 0 : a ? -cut : cut,
      x = p[i][0] + d0[0] * e,
      y = p[i][1] + d0[1] * e;
    left.push([x + mx * s, y + my * s]);
    right.push([x - mx * s, y - my * s]);
  }
  if (closed) return { outline: right, holes: [left.reverse()] };
  return { outline: [...right, ...left.reverse()] };
}

/** How wide a word is when its letters are 1 high, and where every letter begins. */
export function setWord(word, gap = 0.13) {
  let x = 0;
  const at = [...word].map((c) => {
    const l = LETTERS[c](),
      x0 = x;
    x += l.w + gap;
    return { c, x: x0, w: l.w };
  });
  return { at, w: x - gap };
}

/** One letter into a kit, standing on y 0 with its left edge at x 0, `size` high, facing +z. depth: of the metal body. */
export function letter(k, c, size, { depth = 0.05, body = {}, face = {} } = {}) {
  const { strokes } = LETTERS[c](),
    { d } = k,
    n = [1, 2, 7][d];
  strokes.forEach(({ p, r, closed, tie }) => {
    const line = round(p, r, closed, n).map(([x, y]) => [x * size, y * size]);
    if (!d) {
      // from the desk only the light counts
      const pts = closed ? [...line, line[0]] : line;
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b] = [pts[i], pts[i + 1]],
          l = hypot(b[0] - a[0], b[1] - a[1]) || 1,
          u = [((b[0] - a[0]) / l) * H * size, ((b[1] - a[1]) / l) * H * size];
        if (l < size * 0.05) continue;
        k.sheet((s, v) => [a[0] + (b[0] - a[0]) * s + u[1] * (1 - 2 * v), a[1] + (b[1] - a[1]) * s - u[0] * (1 - 2 * v), depth], 1, 1, {
          exact: true,
          ...face,
        });
      }
      return;
    }
    const whole = ribbon(line, H * size, closed),
      thin = ribbon(line, (H - 0.038) * size, closed, tie ? 0 : 0.038 * size);
    k.extrude(whole.outline, depth, { at: [0, 0, depth / 2], holes: whole.holes, bevel: 0, ...body });
    k.extrude(thin.outline, 0.006, { at: [0, 0, depth + 0.0025], holes: thin.holes, bevel: 0, ...face });
  });
}
