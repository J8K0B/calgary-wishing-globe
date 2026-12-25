/**
 * Is this stroke a mountain? One line that climbs to a peak and comes down again, drawn from either side.
 * Generous on purpose: a finger on wet glass is no brush. A round hill passes, so does a flat summit.
 * points: [[u, v], ...] in screen coordinates 0..1 with v up. aspect: width / height of the screen.
 */
export function isMountain(points, aspect = 1) {
  if (!points || points.length < 4) return false;
  const p = points.map(([u, v]) => [u * aspect, v]),
    n = p.length,
    short = Math.min(aspect, 1);
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity,
    top = 0;
  p.forEach(([x, y], i) => {
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    if (y > y1) {
      y1 = y;
      top = i;
    }
  });
  const w = x1 - x0,
    h = y1 - y0,
    run = p[n - 1][0] - p[0][0];
  if (w < 0.13 * short || h < 0.12 * w || h > 1.9 * w) return false; //      wide enough, neither a line nor a tower
  if (Math.abs(run) < 0.55 * w) return false; //                             it ends on the other side
  const flat = p.map(([x, y], i) => [i, x, y]).filter(([, , y]) => y > y1 - 0.06 * h),
    peak = (flat[0][1] + flat[flat.length - 1][1]) / 2,
    at = (peak - p[0][0]) / run;
  if (at < 0.2 || at > 0.8) return false; //                                 the summit stands over the middle
  const left = p[0][1],
    right = p[n - 1][1];
  if (y1 - left < 0.45 * h || y1 - right < 0.45 * h || Math.abs(left - right) > 0.55 * h) return false; // both feet are down
  let slips = 0,
    back = 0;
  const dir = Math.sign(run);
  for (let i = 1; i < n; i++) {
    const dy = p[i][1] - p[i - 1][1];
    slips += Math.max(0, i <= top ? -dy : dy);
    back += Math.max(0, -dir * (p[i][0] - p[i - 1][0]));
  }
  return slips < 0.5 * h && back < 0.35 * w; //                              up, then down, without wandering
}
