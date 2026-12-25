import { WEIGHT, flat, initialOf, lay, ownBrand, readsOf, strokesOf } from './brands.js';
import { JOBS, dice, field, sear } from './press.js';
import { work } from './work.js';

// Brands on canvases: cold ones on clear ground, pieces of leather that carry one, and the moment in which the iron comes down.
//
//   markOf(ctx, id)                       { strokes, reads, glyph? } of a secret, or of 'own', the visitor's own brand (null while they have none)
//   seedOf(ctx, id)                       the way it came down
//   lie(mark, S, { seed, margin })        how it lies in a picture S x S: a little crooked, and never twice the same way
//   coldBrand(mark, S, { seed })          -> a canvas, clear round the brand
//   leatherPatch(mark, S, { seed, state })-> a canvas: 'found', 'chalk' (only sketched), 'none'
//   burnIn(box, o)                        the iron comes down on a piece of leather; box: an element the size of the picture
//   ownPatch(c, { name, own, x, y, size })somebody's own brand burnt into leather, at once, on a canvas of someone else's
const { min, max, sin, cos, PI } = Math,
  sat = (x) => max(0, min(1, x)),
  ease = (t) => t * t * (3 - 2 * t);
export const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
};
/** Safari leaves a canvas of the graphics chip blank if it is painted before it has been shown, so all of this is painted by the processor. */
export const pen = (c) => c.getContext('2d', { willReadFrequently: true });
export function canvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
export function toCanvas(px, w, h = px.length / 4 / w, c = canvas(w, h)) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  pen(c).putImageData(new ImageData(px, w, h), 0, 0);
  return c;
}

/** The letter for the brick and for a brand of one's own; a name in another alphabet keeps its own first letter. */
export const letterOf = (name) =>
  initialOf(name) || [...String(name ?? '').trim()].find((g) => /[\p{L}\p{N}]/u.test(g))?.toLocaleUpperCase() || 'C';
export function markOf(ctx, id) {
  const name = ctx.owner?.firstName || ctx.owner?.name || '';
  if (id === 'own') {
    const own = ctx.eggs.own;
    return own && ownBrand(own.style, own.letter || letterOf(name));
  }
  const e = ctx.eggs.catalog.find((x) => x.id === id);
  if (!e) return null;
  const letter = initialOf(name) || 'C';
  return { strokes: strokesOf(id, letter), reads: readsOf(e, letter), glyph: null };
}

/** Every iron comes down in its own way, but always the same way in the same book. */
export const seedOf = (ctx, id) => hash(`${id}:${ctx.owner?.shareId || ctx.owner?.firstName || ''}`);

export function lie(mark, S, { seed = 1, margin = 0.2, crooked = 1 } = {}) {
  const r = dice(seed),
    side = r() < 0.5 ? -1 : 1,
    turn = side * (1.2 + r() * 4.6) * crooked * (PI / 180),
    k = (S * (1 - 2 * margin)) / 104,
    x = S / 2 + (r() - 0.5) * S * 0.025 * crooked,
    y = S / 2 + (r() - 0.5) * S * 0.025 * crooked,
    c = cos(turn) * k,
    s = sin(turn) * k,
    q = flat(mark.strokes, 18),
    bars = new Float32Array(q.length);
  for (let i = 0; i < q.length; i += 2) {
    bars[i] = x + q[i] * c - q[i + 1] * s;
    bars[i + 1] = y + q[i] * s + q[i + 1] * c;
  }
  const out = { bars, width: WEIGHT * k, seed, at: { x, y, turn, k } };
  if (mark.glyph) out.mask = glyph(mark.glyph, S, out);
  return out;
}
/** Letters are made a little bolder, as the bars are bold. One of many strokes stays as it is: there is no room between them. */
const plain = new Map();
function boldFor(ch) {
  if (!plain.has(ch)) {
    const S = 64,
      q = pen(canvas(S));
    q.translate(S / 2, S / 2);
    set(q, { ch, seat: [0, 0, 50] }, 0);
    const a = q.getImageData(0, 0, S, S).data;
    let area = 0,
      edge = 1;
    for (let i = 3; i < a.length - 4 * S; i += 4) {
      area += a[i];
      edge += Math.hypot(a[i + 4] - a[i], a[i + 4 * S] - a[i]);
    }
    plain.set(ch, (2 * area) / edge < 5.5);
  }
  return plain.get(ch) ? 0 : WEIGHT * 0.3;
}
/** A letter that is not in the alphabet of the iron comes from a typeface and sits where the brand has room for one. q: a pen in the brand's own measure. */
function set(q, { ch, seat: [x, y, high, turn = 0, lean = 0] }, bold) {
  q.save();
  q.translate(x, y);
  q.rotate((turn * PI) / 180);
  q.transform(1, 0, -lean, 1, 0, 0);
  q.font = `600 100px 'Zilla Slab', 'Noto Serif', serif`;
  q.textAlign = 'center';
  q.textBaseline = 'alphabetic';
  const m = q.measureText(ch),
    up = m.actualBoundingBoxAscent,
    tall = up + m.actualBoundingBoxDescent || 70,
    k = min(high / tall, (high * 1.1) / max(1, m.width));
  q.scale(k, k);
  q.lineJoin = 'round';
  q.lineWidth = bold / k;
  q.fillText(ch, 0, up - tall / 2);
  if (bold) q.strokeText(ch, 0, up - tall / 2);
  q.restore();
}
function glyph(it, S, { at }) {
  const c = canvas(S),
    q = pen(c);
  q.translate(at.x, at.y);
  q.rotate(at.turn);
  q.scale(at.k, at.k);
  set(q, it, boldFor(it.ch));
  const a = q.getImageData(0, 0, S, S).data;
  return Uint8Array.from({ length: S * S }, (_, i) => a[i * 4 + 3]);
}

export const coldBrand = async (mark, S, o = {}) =>
  toCanvas(await work({ kind: 'brand', w: S, h: S, rim: o.rim, ...lie(mark, S, { margin: 0.05, ...o }) }), S);
export const leatherPatch = async (mark, S, { state = 'found', tone, seam, ...o } = {}) =>
  toCanvas(await work({ kind: 'patch', w: S, h: S, state, tone, seam, ...lie(mark, S, o) }), S);

export function ownPatch(c, { name, own = null, x = 0, y = 0, size = 48, turn = -0.04 }) {
  const t = c.getTransform(),
    S = max(24, min(512, Math.round(size * Math.hypot(t.a, t.b)))), // as fine as that canvas is
    mark = ownBrand(own?.style ?? 'rocking', own?.letter || letterOf(name)),
    one = toCanvas(JOBS.patch({ w: S, h: S, state: 'found', ...lie(mark, S, { seed: hash(name), margin: 0.2 }) }), S);
  c.save();
  c.translate(x, y);
  c.rotate(turn);
  c.drawImage(one, -size / 2, -size / 2, size, size);
  c.restore();
  one.width = 0;
}

// ---- the iron -------------------------------------------------------------------------------------------------------------------------
let puff = null;
function smoke() {
  if (puff) return puff;
  puff = canvas(64);
  const c = pen(puff),
    g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, a] of [
    [0, 1],
    [0.4, 0.62],
    [0.75, 0.16],
    [1, 0],
  ])
    g.addColorStop(at, `rgb(74 62 54 / ${a})`);
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
  return puff;
}
/** The iron as one sees it from above: bars with glowing edges, and the shaft that comes toward the hand. */
function smith(mark, S, l) {
  const w = Math.round(S * 1.9),
    c = canvas(w),
    q = pen(c);
  q.lineCap = q.lineJoin = 'round';
  const bars = (width, style, dx = 0, dy = 0) => {
    q.save();
    q.translate(l.at.x + dx, l.at.y + dy);
    q.rotate(l.at.turn);
    q.scale(l.at.k, l.at.k);
    q.beginPath();
    lay(q, mark.strokes);
    q.lineWidth = width * WEIGHT;
    q.strokeStyle = q.fillStyle = style;
    q.stroke();
    if (mark.glyph) set(q, mark.glyph, width * boldFor(mark.glyph.ch));
    q.restore();
  };
  bars(2.4, 'rgb(255 120 30 / 0.10)');
  bars(1.7, 'rgb(255 120 30 / 0.22)');
  bars(1.12, '#ff9a3c');
  bars(0.94, '#3b2620');
  bars(0.42, '#6d5349', -S * 0.004, -S * 0.006);
  // the shaft, and the eye at its end by which it hangs on the wall
  const x = S * 0.5,
    X = S * 1.44,
    a = S * 0.019, // half as thick, along both axes, at the brand and at the hand
    b = S * 0.036,
    R = S * 0.115,
    e = X + R * 0.68,
    steel = (c, from, to) => {
      for (const [at, col] of [
        [0, '#221815'],
        [0.28, '#4a3a34'],
        [0.42, '#a08c80'],
        [0.58, '#4a3a34'],
        [1, '#15100e'],
      ])
        c.addColorStop(from + (to - from) * at, col);
      return c;
    };
  q.strokeStyle = steel(q.createRadialGradient(e, e, 0, e, e, R + b), (R - b) / (R + b), 1);
  q.lineWidth = b * 2;
  q.beginPath();
  q.arc(e, e, R, 0, PI * 2);
  q.stroke();
  q.fillStyle = steel(q.createLinearGradient(x + b, x - b, x - b, x + b), 0, 1);
  q.beginPath();
  q.moveTo(x + a, x - a);
  q.lineTo(X + b, X - b);
  q.lineTo(X - b, X + b);
  q.lineTo(x - a, x + a);
  q.fill();
  return c;
}

/** Burn a brand into the picture that lies in `box`, S device pixels wide and `css` pixels on the page. touch(): the iron meets the leather, done when it is cold.
 *  cut(): true as soon as nobody wants to watch any longer. */
export async function burnIn(box, { mark, S, css, seed, margin, base, touch, cut = () => false, smoky = 1 }) {
  const l = lie(mark, S, { seed, margin }),
    f = field({ w: S, h: S, ...l }),
    out = new ImageData(S, S),
    hot = canvas(S),
    iron = smith(mark, S, l),
    pad = 0.75, // room for the smoke above, and for the iron on the right
    W = Math.round(S * 3.1),
    k = css / S,
    over = canvas(W),
    r = dice(seed + 7),
    q = pen(over),
    o = S * pad;
  over.className = 'burn-over';
  over.setAttribute('aria-hidden', 'true');
  for (const [p, v] of [
    ['width', `${W * k}px`],
    ['height', `${W * k}px`],
    ['left', `${-o * k}px`],
    ['top', `${-o * k}px`],
  ])
    over.style.setProperty(p, v);
  box.append(over);
  // where the smoke comes from: somewhere along the bars
  const from = () => {
    const i = 4 * Math.floor((r() * l.bars.length) / 4),
      t = r();
    return [l.bars[i] + (l.bars[i + 2] - l.bars[i]) * t, l.bars[i + 1] + (l.bars[i + 3] - l.bars[i + 1]) * t];
  };
  const wisps = Array.from({ length: Math.round(34 * smoky) }, (_, i) => {
    const [x, y] = from();
    return {
      x,
      y,
      t: 0.02 + (i / 34) * 1.25 + r() * 0.1,
      live: 1.1 + r() * 0.9,
      sway: (r() - 0.5) * 2,
      turn: r() * 7,
      size: 0.05 + r() * 0.05,
    };
  });
  const sparks = Array.from({ length: 12 }, () => {
    const [x, y] = from(),
      a = -PI / 2 + (r() - 0.5) * 2.4,
      v = S * (0.5 + r() * 0.9);
    return { x, y, vx: cos(a) * v, vy: sin(a) * v, live: 0.25 + r() * 0.3 };
  });
  const DOWN = 0.3,
    STAY = 0.2,
    AWAY = 0.24,
    COOL = 1.75,
    END = DOWN + STAY + COOL + 0.7;
  let t0 = 0,
    landed = false;
  await new Promise((ok) => {
    const frame = (now) => {
      t0 ||= now;
      const t = (now - t0) / 1000;
      if (cut() || t > END) return ok();
      q.clearRect(0, 0, W, W);
      if (t >= DOWN && !landed) {
        landed = true;
        touch?.();
      }
      if (landed) {
        const u = t - DOWN,
          v = sat((u - STAY * 0.5) / COOL),
          heat = (1 - v) ** 1.7;
        sear({ f, heat, dark: ease(sat(u / (STAY + COOL * 0.55))), rim: 0.75 * ease(sat((v - 0.45) / 0.4)), into: out.data });
        pen(hot).putImageData(out, 0, 0);
        q.drawImage(hot, o, o);
      }
      const near = t < DOWN ? 1 - (1 - t / DOWN) ** 2 : 1 - ease(sat((t - DOWN - STAY) / AWAY));
      if (near > 0) {
        const far = 1 - near,
          z = 1 + far * 0.42;
        if (far > 0.01) {
          q.globalAlpha = 0.28 * near;
          q.filter = 'none';
          q.drawImage(iron, o + S * 0.06 * far, o + S * 0.12 * far, iron.width, iron.height);
        }
        q.globalAlpha = min(1, near * 2.4);
        q.save();
        q.translate(o + S * (0.5 + far * 0.34), o + S * (0.5 + far * 0.3));
        q.scale(z, z);
        q.drawImage(iron, -S / 2, -S / 2);
        q.restore();
        q.globalAlpha = 1;
      }
      const u = t - DOWN;
      for (const s of sparks) {
        const v = u / s.live;
        if (v <= 0 || v >= 1) continue;
        const x = s.x + s.vx * u,
          y = s.y + s.vy * u + S * 1.5 * u * u;
        q.fillStyle = `rgb(255 ${Math.round(210 - 110 * v)} ${Math.round(110 - 90 * v)} / ${1 - v})`;
        q.fillRect(o + x, o + y, S * 0.012, S * 0.012);
      }
      for (const s of wisps) {
        const v = (u - s.t) / s.live;
        if (v <= 0 || v >= 1) continue;
        const rise = v * S * 0.62 * (0.7 + s.live * 0.35),
          x = s.x + sin(s.turn + v * 4.2) * S * 0.055 * v * 2 + s.sway * S * 0.05 * v,
          y = s.y - rise,
          z = S * (s.size + v * 0.17);
        q.globalAlpha = 0.17 * sat(v * 6) * (1 - v) ** 1.4;
        q.drawImage(smoke(), o + x - z, o + y - z * 1.25, z * 2, z * 2.5);
      }
      q.globalAlpha = 1;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  if (!landed) touch?.();
  // the finished picture takes its place: cold leather has relief, which the glow had not
  await base?.();
  over.remove();
  over.width = iron.width = hot.width = 0;
}
