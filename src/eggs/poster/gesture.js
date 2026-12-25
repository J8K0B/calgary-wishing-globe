// What has somebody drawn with one finger into the breath on the glass? A stroke is read by its outline alone, from left to right, so it does not
// matter where it began, which way it went, or whether it came back underneath.
//
//   read(points, aspect) -> 'saddle' | 'moustache' | ''        points: [[u, v], ...] in screen coordinates 0..1 with v up   aspect: width / height
//                                                              null among them: here the finger left the glass
//
//   saddle      high at both ends and low in the middle, in one soft bow: the roof of the Saddledome. Its walls may hang from the ends
//   moustache   a dip under the nose and a hump on either side of it, or two bows side by side with the tips turned up
//
// Generous on purpose: a finger on wet glass is no pen.
const N = 40;

/** The upper and the lower outline as N heights each, in parts of the width. Null for what is too small, too narrow or a scribble. */
function outline(points, aspect) {
  if (!points || points.length < 5) return null;
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    long = 0;
  const p = points.map((q) => q && [q[0] * aspect, q[1]]);
  p.forEach((q, i) => {
    if (!q) return;
    const [x, y] = q;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
    if (p[i - 1]) long += Math.hypot(x - p[i - 1][0], y - p[i - 1][1]);
  });
  const w = x1 - x0,
    h = y1 - y0;
  if (w < 0.13 * Math.min(aspect, 1) || h > 1.05 * w || h < 0.05 * w || long > 9 * w) return null;
  const top = new Array(N).fill(-Infinity),
    under = new Array(N).fill(Infinity);
  for (let i = 1; i < p.length; i++) {
    if (!p[i - 1] || !p[i]) continue;
    const [ax, ay] = p[i - 1],
      [bx, by] = p[i],
      n = Math.max(1, Math.ceil((Math.abs(bx - ax) / w) * N * 2));
    for (let j = 0; j <= n; j++) {
      const t = j / n,
        k = Math.min(N - 1, Math.floor(((ax + (bx - ax) * t - x0) / w) * N)),
        y = (ay + (by - ay) * t - y0) / w;
      top[k] = Math.max(top[k], y);
      under[k] = Math.min(under[k], y);
    }
  }
  // between two strokes there may be a gap. It is bridged, if it is a small one
  for (let i = 0; i < N; i++) {
    if (top[i] > -Infinity) continue;
    let j = i;
    while (j < N && top[j] === -Infinity) j++;
    if (!i || j === N || j - i > N * 0.2) return null;
    for (let k = i; k < j; k++) {
      const t = (k - i + 1) / (j - i + 1);
      top[k] = top[i - 1] + (top[j] - top[i - 1]) * t;
      under[k] = under[i - 1] + (under[j] - under[i - 1]) * t;
    }
  }
  return { top, under };
}
const part = (a, from, to) => a.slice(Math.floor(from * N), Math.max(Math.floor(from * N) + 1, Math.ceil(to * N)));
const most = (a, from, to) => Math.max(...part(a, from, to));
const least = (a, from, to) => Math.min(...part(a, from, to));
const where = (a, y) => (a.indexOf(y) + 0.5) / N;
/** How far a runs up although it should fall, from i to j. */
function against(a, i, j) {
  let sum = 0;
  const d = Math.sign(j - i);
  for (let k = i; k !== j; k += d) sum += Math.max(0, a[k + d] - a[k]);
  return sum;
}

export function read(points, aspect = 1) {
  const seen = outline(points, aspect);
  if (!seen) return '';
  const { top, under } = seen,
    pointed = least(under, 0.4, 0.6) < Math.min(least(under, 0, 0.35), least(under, 0.65, 1)) - 0.12, // a heart hangs down in the middle
    alike = top.reduce((sum, y, i) => sum + Math.abs(y - top[N - 1 - i]), 0) / N < 0.4 * (Math.max(...top) - Math.min(...top)); // left and right, unlike a wave
  // the dip under the nose, and what rises on either side of it
  const left = most(top, 0.1, 0.45),
    right = most(top, 0.55, 0.9),
    xl = where(top, left),
    xr = 1 - where([...top].reverse(), right),
    nose = xr - xl > 0.15 ? least(top, xl, xr) : Infinity,
    outerL = least(top, 0, xl),
    outerR = least(top, xr, 1),
    humps = Math.min(left, right);
  if (xl > 0.12 && xr < 0.88 && humps - nose > 0.025 && left - outerL > 0.07 && right - outerR > 0.07 && Math.abs(left - right) < 0.22)
    return pointed || !alike ? '' : 'moustache';
  // the other way round: it hangs down twice, and is held up in the middle and at both tips
  const mid = most(top, 0.38, 0.62),
    lowL = least(top, 0.08, 0.42),
    lowR = least(top, 0.58, 0.92),
    tipL = most(top, 0, where(top, lowL)),
    tipR = most(top, 1 - where([...top].reverse(), lowR), 1);
  if (mid - Math.max(lowL, lowR) > 0.05 && Math.min(tipL, tipR) - Math.max(lowL, lowR) > 0.03)
    return pointed || !alike || mid > Math.min(tipL, tipR) + 0.16 ? '' : 'moustache'; // a star stands up in the middle
  // one soft bow between two high ends
  const endL = most(top, 0, 0.24),
    endR = most(top, 0.76, 1),
    low = least(top, 0.28, 0.72),
    dip = Math.min(endL, endR) - low;
  if (dip < 0.055 || dip > 0.85 || Math.abs(endL - endR) > 0.9 * dip + 0.06) return '';
  const a = top.indexOf(endL),
    c = top.indexOf(low),
    b = N - 1 - [...top].reverse().indexOf(endR);
  if (against(top, a, c) + against(top, b, c) > 0.3 * dip) return ''; // it falls and rises without wandering
  // a bow, not the letter V: halfway down it is wider than a wedge would be
  const half = low + dip * 0.5,
    wide = top.slice(a, b + 1).filter((y) => y < half).length / (b - a + 1);
  return wide > 0.57 ? 'saddle' : '';
}
