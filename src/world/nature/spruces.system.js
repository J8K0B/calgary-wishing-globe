import { CatmullRomCurve3, Vector3 } from 'three';
import { SPRUCES } from '../../core/layout.js';
import { TAU, clamp, damp, lerp, rng } from '../../core/random.js';
import { nextFrame } from '../../core/context.js';
import { groveOf } from './lib/grove.js';
import { poke } from './lib/live.js';
import { Bough } from './lib/bough.js';
import { treeMaterial } from './lib/substance.js';
import { spruceSpray } from './lib/tufts.js';
import { glassAt, keepInside, lumps, mix, put, sweep } from './lib/shape.js';
import { drift } from './lib/small.js';

// White spruces, the straight, narrow trees of the foothills. Grey-brown scaly bark, boughs almost down to the ground, and a crown of
// drooping sleeves that hold the snow in steps.
function grow(ctx, place, i) {
  const r = rng(`spruce:${i}`),
    foot = keepInside(new Vector3(place.x, 0, place.z), 0.5);
  foot.y = ctx.terrain.heightAt(foot.x, foot.z) - 0.03;
  const H = 2.1 * place.s * r.range(0.95, 1.08),
    bare = r.range(0.06, 0.12),
    R = 0.062 + 0.018 * place.s,
    phase = r();
  const sway = (y) => 0.34 * Math.pow(clamp((y - foot.y) / H), 1.8),
    pts = [0, 0.2, 0.42, 0.64, 0.84, 1].map(
      (f) => new Vector3(foot.x + r.range(-0.03, 0.03) * f, foot.y + H * f, foot.z + r.range(-0.03, 0.03) * f),
    );
  for (const p of pts) keepInside(p, 0.22);
  const curve = new CatmullRomCurve3(pts),
    k0 = r() * TAU,
    l = lumps(i * 5.7, 0.05, 4, 5);
  const girth = (t) => R * (1 - 0.9 * Math.pow(t, 0.95)),
    rad = (t, a = 0) =>
      girth(t) * (1 + l(t, a) + 0.05 * Math.cos(6 * a + k0 + t * 3)) +
      R * 0.85 * Math.pow(clamp(1 - t / 0.07), 2) * (0.5 + 0.5 * Math.pow(0.5 + 0.5 * Math.cos(5 * a + k0), 1.5));
  const boughs = [],
    N = Math.round(66 * lerp(0.92, 1.1, r()) * (1 - bare * 0.6)),
    Rmax = 0.4 * lerp(0.92, 1.1, r()) * Math.sqrt(place.s);
  for (let j = 0; j < N; j++) {
    const f = Math.pow((j + 0.5) / N, 0.88),
      h = lerp(bare, 0.965, f),
      at = curve.getPointAt(h),
      az = j * 2.399963 + k0 + r.range(-0.3, 0.3);
    // a spire: widest a third of the way up its crown, tapering to a blunt tip
    const shape = Math.pow(clamp(f * 6 + 0.45), 0.6) * Math.pow(1 - f * 0.93, 0.78),
      reach = Math.min(Rmax * shape * r.range(0.82, 1.14) + 0.05, glassAt(at.y, 0.12) - (at.x * Math.sin(az) + at.z * Math.cos(az)) - 0.02);
    if (reach < 0.06) continue;
    boughs.push(
      new Bough({
        at,
        az,
        len: reach,
        wide: 0.045 + reach * 0.24,
        drop: reach * lerp(0.7, 0.12, f) * r.range(0.7, 1.3),
        deep: 0.055 + reach * 0.27,
        r,
        sway: sway(at.y),
        phase,
      }),
    );
  }
  const tip = curve.getPointAt(1),
    centre = curve.getPointAt(lerp(bare, 1, 0.42));
  return {
    i,
    s: place.s,
    foot,
    H,
    bare,
    curve,
    girth,
    rad,
    R,
    boughs,
    phase,
    sway,
    tip,
    centre,
    radius: H * (1 - bare) * 0.55,
    ground: (x, z) => ctx.terrain.heightAt(x, z) - 0.006,
  };
}

function build(k, t) {
  const d = k.d,
    cast = k.cast,
    r = rng(`spruce:detail:${t.i}`),
    visible = t.bare + 0.12;
  put(
    k,
    sweep(t.curve, t.rad, {
      seg: d === 2 ? 24 : d === 1 ? 10 : 5,
      rows:
        d === 2
          ? Array.from({ length: 43 }, (_, j) => Math.pow(j / 42, 1.25))
          : d === 1
            ? [0, 0.02, 0.05, 0.1, visible * 0.6, visible, 0.75, 1]
            : [0, 0.05, visible, 1],
      ref: t.R,
      up: new Vector3(0, 0, 1),
      start: 0.5,
      look: (u, a, R) => ({
        c: mix('weathered', 'bark', 0.35 + 0.25 * Math.sin(u * 30 + a)),
        s: clamp(0.5 + u * 9) * lerp(0.82, 0.5, clamp((u - t.bare) * 7)) * clamp(0.55 + 0.45 * (R / t.girth(u))),
        w: t.sway(t.foot.y + u * t.H),
      }),
    }),
    { kind: 'spruceBark', color: 'weathered', phase: t.phase, snow: 0.7 },
  );
  if (d > 0 && !cast) {
    // snow blown against the foot
    const q = rng(`spruce:bank:${t.i}`),
      n = d === 2 ? 6 : 3,
      { x, z } = t.foot,
      R = t.R;
    for (let j = 0; j < n; j++) {
      const a = ((j + q.range(-0.3, 0.3)) / n) * TAU,
        g = 1 + 0.35 * Math.cos(a - 2.4);
      drift(
        k,
        [x + Math.sin(a) * R * 1.42, 0, z + Math.cos(a) * R * 1.42],
        [R * q.range(0.9, 1.4), R * q.range(0.32, 0.55) * g, R * q.range(0.7, 1) * g],
        { rot: [0, a, 0], seg: 12, ground: t.ground, phase: t.phase },
      );
    }
  }
  for (const b of t.boughs) {
    b.mass(k, cast ? { thin: 0.1 } : d === 2 ? { dark: 0.6, thin: 0.12 } : {});
    if (cast) continue;
    b.snow(k);
    if (d > 0) b.fringe(k, r, 1);
  }
  // the leader: a tight little spire with a cap of snow
  const top = t.boughs.at(-1).at.y - 0.02,
    h = t.tip.y - top + 0.1;
  k.lathe(
    [
      [0.075, 0],
      [0.085, h * 0.18],
      [0.055, h * 0.5],
      [0.034, h * 0.75],
      [0, h],
    ],
    {
      at: [t.tip.x, top, t.tip.z],
      seg: d === 2 ? 12 : d === 1 ? 7 : 4,
      smooth: true,
      kind: 'boughs',
      color: 'cedar',
      wob: d ? 0.018 : 0,
      phase: t.phase,
      wind: t.sway(t.tip.y),
    },
  );
  if (!cast)
    k.lathe(
      [
        [0.05, h * 0.44],
        [0.046, h * 0.6],
        [0.028, h * 0.85],
        [0, h + 0.022],
      ],
      {
        at: [t.tip.x, top + 0.01, t.tip.z],
        seg: d === 2 ? 10 : 5,
        smooth: true,
        kind: 'snow',
        color: 'snow',
        aux: 0.2,
        phase: t.phase,
        wind: t.sway(t.tip.y),
      },
    );
}

/** One of them, for the workshop (core/works/bench.js). */
export const spruce = (ctx, i) => {
  const t = grow(ctx, SPRUCES[i], i);
  return (k) => build(k, t);
};

export default {
  id: 'spruces',
  order: 45,
  async init(ctx) {
    const grove = groveOf(ctx),
      sprays = grove.sprig({ name: 'spruce-sprays', build: spruceSpray, max: 2200 });
    this.trees = [];
    for (const [i, p] of SPRUCES.entries()) {
      if (i % 2 === 0) await nextFrame();
      const t = grow(ctx, p, i),
        r = rng(`spruce:sprays:${i}`);
      this.trees.push(t);
      grove.add({
        id: `spruce${i}`,
        centre: t.centre,
        radius: t.radius,
        build: (k) => build(k, t),
        recipe: ['spruce', i],
        near: 2.4,
        mid: 6.4,
        solid: (k) => put(k, sweep(t.curve, t.rad, { seg: 6, n: 2 }), { kind: 'spruceBark' }),
      });
      sprays.add({ id: `spruce${i}`, centre: t.centre, radius: t.radius, sites: t.boughs.flatMap((b) => b.sites(r, 0.082, 1.1)) });
      ctx.colliders.add({ type: 'cyl', at: t.foot.toArray(), r: t.R * 1.1, h0: 0, h1: t.H, tip: t.tip.toArray() }); // the hawk sleeps on a tip
    }
    // one of them can tell you its name
    const q = this.trees[0],
      m = q.curve.getPointAt(0.42);
    ctx.touch.add({
      id: 'spruce',
      tree: 'spruce0',
      name: 'White spruce',
      meaning: 'Touch a bough and the snow comes down',
      at: m.toArray(),
      r: 0.4,
      order: 38,
      focus: { dist: 3.2, az: 2.85, el: 0.1 },
      act: () => {
        const b = q.boughs.reduce((a, c) =>
          c.at.distanceToSquared(ctx.camera.position) + Math.abs(c.at.y - m.y) * 3 <
          a.at.distanceToSquared(ctx.camera.position) + Math.abs(a.at.y - m.y) * 3
            ? c
            : a,
        );
        poke(ctx, b.point(0.7, 0).toArray(), { reach: 0.06, power: 0.8, radius: 0.45 });
      },
    });
    grove.commit();
    // whoever shakes the globe shakes the trees: the boughs stand green for a moment, and whiten again as the snow comes down
    const { uShed } = treeMaterial(ctx).live;
    let thrown = 0;
    const off = ctx.bus.on('shake', ({ strength = 1 } = {}) => {
      thrown = Math.max(thrown, clamp(strength));
    });
    return {
      trees: this.trees,
      update(dt) {
        if (!thrown && !uShed.value) return;
        const to = 0.85 * thrown;
        uShed.value = damp(uShed.value, to, to > uShed.value ? 3.5 : 0.25, dt);
        thrown = Math.max(0, thrown - dt / 22);
        if (!thrown && uShed.value < 0.004) uShed.value = 0;
      },
      dispose: off,
    };
  },
};
