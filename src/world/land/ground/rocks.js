// Boulders: a ball cut by a dozen random planes, its edges softened, its skin roughened, and a cap of snow that follows its shape.
import { IcosahedronGeometry, Color, Quaternion, Vector3 } from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng, noise3, clamp, lerp, smoothstep } from '../../../core/random.js';
import { mixColor } from '../../../core/kit.js';

const balls = new Map();
function ball(n) {
  // directions and faces of an icosphere, lying flat on a face as a stone does, n cuts along each edge. fit: how much larger it has to be drawn to look as big as the round ball it stands for (twenty facets lose a quarter of its outline)
  if (!balls.has(n)) {
    let g = new IcosahedronGeometry(1, n).applyQuaternion(
      new Quaternion().setFromUnitVectors(new Vector3(1, 1, 1).normalize(), new Vector3(0, 1, 0)),
    );
    g.deleteAttribute('uv');
    g.deleteAttribute('normal');
    g = mergeVertices(g, 1e-5);
    const p = Array.from(g.attributes.position.array),
      i = Array.from(g.index.array),
      v = (j) => new Vector3(p[i[j] * 3], p[i[j] * 3 + 1], p[i[j] * 3 + 2]);
    let skin = 0;
    for (let f = 0; f < i.length; f += 3) {
      const a = v(f);
      skin +=
        v(f + 1)
          .sub(a)
          .cross(v(f + 2).sub(a))
          .length() / 2;
    }
    balls.set(n, { p, i, fit: Math.sqrt((4 * Math.PI) / skin) });
  }
  return balls.get(n);
}
const dark = mixColor('rock', 'stoneDark', 0.55),
  pale = mixColor('stoneDark', 'stone', 0.9),
  wet = mixColor('rock', 'black', 0.3),
  glaze = mixColor('snowShade', 'snow', 0.35),
  lichen = mixColor('verdigris', 'canvasDark', 0.62),
  rust = mixColor('redrock', 'rock', 0.35);
const _c = new Color();

/**
 * One boulder. at: [x, y, z] of the ground or ice line, r: [rx, ry, rz] half sizes, sunk: share of the height below the line.
 * o: { seed, turn, cuts [per edge at detail 0, 1, 2; -1: not shown], snow 0..1, flat (stepping stones: 0..1), tone 0..1, worn 0..1 (0: a block as it broke, 1: a river stone),
 *      bed(x, z): how high the ground lies there at least; facets below it are left out }
 */
export function rock(
  k,
  at,
  r,
  { seed = 1, turn = 0, cuts = [1, 3, 9], snow = 1, sunk = 0.38, flat = 0, tone = 0.5, worn = 0, glazed = 1, bed = null } = {},
) {
  const g = makeRng(seed * 7919 + 13),
    n = cuts[k.d];
  if (n < 0) return;
  const src = ball(n);
  const planes = [];
  for (let i = 0; i < 13; i++) {
    const y = g.range(-0.85, 0.95),
      a = g() * 6.2832,
      l = Math.sqrt(1 - y * y);
    planes.push([Math.sin(a) * l, y, Math.cos(a) * l, g.range(0.7, 1.0)]);
  }
  if (flat) planes.push([0.03, 1, -0.02, 0.62 - 0.1 * flat]);
  const hard = 13 - 8.5 * worn;
  const [rx, ry, rz] = r,
    c = Math.cos(turn),
    s = Math.sin(turn),
    cy = at[1] + ry * (1 - 2 * sunk),
    size = Math.cbrt(rx * ry * rz),
    facet = (1.1 * size) / (n + 1);
  const T = clamp(size * 0.3, 0.01, 0.055) * snow,
    ox = g() * 50,
    oz = g() * 50,
    white = T >= 0.004,
    one = white && (k.d === 0 || n < 1); // one: too small for a cap of its own, the stone itself is swollen and whitened
  const P = (x, y, z, out, fine) => {
    // the point of the stone in direction (x, y, z). The higher the power, the harder the edges
    let q = 0;
    for (const p of planes) {
      const d = (x * p[0] + y * p[1] + z * p[2]) / p[3];
      if (d > 0) q += d ** hard;
    }
    let e = q ** (-1 / hard);
    if (!(e < 1.35)) e = 1.35;
    e *= src.fit;
    e *=
      1 +
      0.11 * (noise3(x * 2.1 + ox, y * 2.1 + 7, z * 2.1 + oz) - 0.5) +
      0.045 * (noise3(x * 6.5 + oz, y * 6.5 + 3, z * 6.5 + ox) - 0.5) +
      (fine ? 0.018 * (noise3(x * 19 + ox, y * 19, z * 19 + oz) - 0.5) : 0);
    const X = x * e * rx,
      Z = z * e * rz;
    out[0] = X * c + Z * s;
    out[1] = y * e * ry;
    out[2] = -X * s + Z * c;
    return out;
  };
  const a = [],
    b = [],
    c0 = [],
    d = [],
    third = Math.sqrt(3) / 2;
  /** The way the stone faces in direction (x, y, z): the plane through three points at a distance of E all round. */
  const face = (x, y, z, E, fine) => {
    let ux = -z,
      uz = x;
    const ul = Math.hypot(ux, uz);
    if (ul < 1e-3) {
      ux = E;
      uz = 0;
    } else {
      ux *= E / ul;
      uz *= E / ul;
    }
    const vx = y * uz,
      vy = z * ux - x * uz,
      vz = -y * ux,
      w = third; // two tangents on the ball
    P(x + ux, y, z + uz, b, fine);
    P(x - ux / 2 + vx * w, y + vy * w, z - uz / 2 + vz * w, c0, fine);
    P(x - ux / 2 - vx * w, y - vy * w, z - uz / 2 - vz * w, d, fine);
    const px = c0[0] - b[0],
      py = c0[1] - b[1],
      pz = c0[2] - b[2],
      qx = d[0] - b[0],
      qy = d[1] - b[1],
      qz = d[2] - b[2],
      nx = py * qz - pz * qy,
      ny = pz * qx - px * qz,
      nz = px * qy - py * qx,
      l = Math.hypot(nx, ny, nz) * Math.sign(nx * b[0] + ny * b[1] + nz * b[2]) || 1;
    return [nx / l, ny / l, nz / l];
  };
  // every corner: where it is, how it faces, and how well snow lies there (0 at the edge of the snow, 1 where it is as deep as it gets). Felt with
  // one broad hand at every level of detail, so that the cap keeps its outline when the facets change
  const m = src.p.length / 3,
    pos = [],
    nor = [],
    lies = [],
    depth = (q) => (q <= 0 ? 0 : q < 1 ? T * Math.sqrt(q * (2 - q)) : T);
  for (let i = 0; i < m; i++) {
    const x = src.p[i * 3],
      y = src.p[i * 3 + 1],
      z = src.p[i * 3 + 2],
      fine = k.d === 2,
      w = white ? face(x, y, z, 0.16) : null,
      q = face(x, y, z, fine ? 0.025 : 0.1, fine);
    P(x, y, z, a, fine);
    pos.push([at[0] + a[0], cy + a[1], at[2] + a[2]]);
    nor.push(q);
    lies.push(
      white
        ? Math.min(
            (w[1] + 0.2 * (noise3(x * 1.7 + oz, y * 1.7 + 9, z * 1.7 + ox) - 0.5) - 0.5) / 0.2,
            (cy + a[1] - at[1]) / (0.22 * size) - 0.25,
          )
        : -1,
    );
  }
  if (white) only(src.i, lies);
  // corners close to the edge of the snow are put on it: from there nobody sees the difference, and the cap is cut without slivers
  if (k.d === 1)
    lies.forEach((q, i) => {
      if (Math.abs(q) < 0.4) lies[i] = 0;
    });
  // what lies in the ground is left out, and from farther away so is what stands out of it by a pixel
  const seen = pos.map((p) => !bed || p[1] > bed(p[0], p[2]) + [0.02, 0.002, -0.008][k.d]),
    keep = [];
  for (let f = 0; f < src.i.length; f += 3)
    if (seen[src.i[f]] || seen[src.i[f + 1]] || seen[src.i[f + 2]]) keep.push(src.i[f], src.i[f + 1], src.i[f + 2]);
  const raw = { p: [], n: [], g: [], i: [] },
    to = new Map(),
    list = [];
  for (const i of keep) {
    if (!to.has(i)) {
      to.set(i, list.length);
      list.push(i);
      const [x, y, z] = pos[i],
        q = nor[i],
        t = one ? depth(lies[i]) : 0,
        up = 0.8 * (t / (T || 1));
      raw.p.push(x + q[0] * 0.4 * t, y + t, z + q[2] * 0.4 * t);
      raw.n.push(q[0], q[1] + up, q[2]);
      raw.g.push(y, Math.atan2(x - at[0], z - at[2]) * size);
    }
    raw.i.push(to.get(i));
  }
  const from = k.count;
  k.emit(raw, {
    kind: 'stone',
    color: 'rock',
    rough: 0.95,
    snow: 0.32 * snow,
    phase: g(),
    tint: (x, y, z) => {
      const h = y - at[1],
        w = noise3(x * 9 + 4, y * 9, z * 9),
        u = noise3(x * 23, y * 23 + 5, z * 23);
      _c.copy(dark)
        .lerp(pale, clamp(tone * 0.7 + (w - 0.5) * 1.1))
        .lerp(rust, 0.55 * smoothstep(0.62, 0.8, w * 0.6 + noise3(x * 3 + 8, y * 3, z * 3) * 0.4))
        .lerp(lichen, 0.5 * smoothstep(0.68, 0.8, u) * smoothstep(size * 0.3, size, h));
      return _c
        .lerp(wet, 0.75 * (1 - smoothstep(0.012, 0.05, h)))
        .lerp(glaze, glazed * 0.85 * (1 - smoothstep(0.002, 0.013 + 0.012 * u + (k.d === 2 ? 0.5 * facet : 0), h))); // the ice fades out over half a facet at least, or its edge shows the facets as teeth
    },
  });
  if (!white) return;
  // powder on the stone round the cap, so that its edge has something white to end in; hardly any on the steep sides, where every bump would catch a white speck
  list.forEach((i, j) => {
    const q = lies[i];
    k.mat.a[(from + j) * 4 + 3] =
      255 * lerp(lerp(0.1, 0.32, smoothstep(-2.2, -1.1, q)) * snow, 1, smoothstep(one ? -0.4 : -0.7, one ? 0 : -0.1, q));
  });
  if (!one) cap(k, src.i, pos, nor, lies, T, depth, k.d === 2 ? [0, 0.28] : [0]);
}

/** Snow stays where there is room for it. Patches that never reach their full depth are blown away, so no single facet stays white on bare rock, and holes a facet or two wide are snowed in. */
function only(faces, lies) {
  const root = lies.map((_, i) => i),
    find = (i) => {
      while (root[i] !== i) i = root[i] = root[root[i]];
      return i;
    },
    white = lies.map((q) => q > 0),
    all = new Map(); // all: how deep and how large each patch is, white or bare
  for (let f = 0; f < faces.length; f += 3)
    for (const [a, b] of [
      [faces[f], faces[f + 1]],
      [faces[f + 1], faces[f + 2]],
    ])
      if (white[a] === white[b]) root[find(a)] = find(b);
  lies.forEach((q, i) => {
    const r = find(i),
      h = all.get(r) || { deep: 0, many: 0, white: white[i] };
    h.deep = Math.max(h.deep, q);
    h.many++;
    all.set(r, h);
  });
  const most = [true, false].map((w) => Math.max(0, ...[...all.values()].filter((h) => h.white === w).map((h) => h.many)));
  lies.forEach((q, i) => {
    const h = all.get(find(i));
    if (h.white && (h.deep < 0.8 || h.many < most[0] * 0.12)) lies[i] = -0.05;
    else if (!h.white && h.many < most[1] * 0.05) lies[i] = 0.15;
  });
}

/**
 * The cap: the facets of the stone on which snow lies, cut along the very line where it ends (and once more a little farther in, for the rounded lip)
 * and lifted. The line runs on the facets that are drawn, so the edge lies on the stone everywhere, however coarse the stone is.
 */
function cap(k, faces, pos, nor, lies, T, depth, levels) {
  const raw = { p: [], n: [], g: [], i: [] },
    sink = [],
    ids = new Map();
  const put = ({ a, b, u, q }) => {
    const id = `${a},${b},${b === a ? 0 : q}`;
    let j = ids.get(id);
    if (j != null) return j;
    j = sink.length;
    ids.set(id, j);
    const t = depth(q),
      n = [0, 1, 2].map((e) => lerp(nor[a][e], nor[b][e], u)),
      out = 0.4 * t - (q > 0 ? 0 : 0.002);
    raw.p.push(
      lerp(pos[a][0], pos[b][0], u) + n[0] * out,
      lerp(pos[a][1], pos[b][1], u) + t - (q > 0 ? 0 : 0.002 * n[1]),
      lerp(pos[a][2], pos[b][2], u) + n[2] * out,
    );
    raw.n.push(0, 0, 0);
    raw.g.push(0, 0);
    sink.push(t);
    return j;
  };
  // both lie on one edge of the stone
  const cross = (p, q, l) => {
    let [a, b] = [...new Set([p.a, p.b, q.a, q.b])];
    if (a > b) [a, b] = [b, a];
    return { a, b, u: (l - lies[a]) / (lies[b] - lies[a]), q: l };
  };
  const side = (poly, l, s) =>
    poly.flatMap((p, i) => {
      const q = poly[(i + 1) % poly.length],
        x = (p.q - l) * s,
        y = (q.q - l) * s,
        o = x >= 0 ? [p] : [];
      if (x * y < 0) o.push(cross(p, q, l));
      return o;
    });
  const fan = (poly) => {
    for (let i = 2; i < poly.length; i++) raw.i.push(put(poly[0]), put(poly[i - 1]), put(poly[i]));
  };
  for (let f = 0; f < faces.length; f += 3) {
    let poly = [0, 1, 2].map((e) => {
      const i = faces[f + e];
      return { a: i, b: i, u: 0, q: lies[i] };
    });
    if (poly.every((p) => p.q <= 0)) continue;
    levels.forEach((l, i) => {
      poly = side(poly, l, 1);
      if (levels[i + 1] != null && poly.length > 2) {
        const lip = side(poly, levels[i + 1], -1);
        if (lip.length > 2) fan(lip);
      }
    });
    if (poly.length > 2) fan(poly);
  }
  if (!raw.i.length) return;
  for (let f = 0; f < raw.i.length; f += 3) {
    // the shape speaks for itself: every corner faces the way its facets do
    const [a, b, c] = [raw.i[f] * 3, raw.i[f + 1] * 3, raw.i[f + 2] * 3],
      p = raw.p,
      x = [0, 1, 2].map((e) => p[b + e] - p[a + e]),
      y = [0, 1, 2].map((e) => p[c + e] - p[a + e]),
      n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    for (const v of [a, b, c]) for (let e = 0; e < 3; e++) raw.n[v + e] += n[e];
  }
  const from = k.count;
  k.emit(raw, { kind: 'snow', color: 'snow' });
  // it settles by its own depth, so the edge stays where it is
  sink.forEach((t, i) => {
    k.mov.a[(from + i) * 4 + 3] = 255 * clamp((t * 1.1) / 0.25);
  });
}
