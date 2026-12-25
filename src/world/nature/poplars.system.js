import { CatmullRomCurve3, Vector3 } from 'three';
import { POPLARS } from '../../core/layout.js';
import { TAU, clamp, lerp, noise3, rng, smoothstep } from '../../core/random.js';
import { nextFrame } from '../../core/context.js';
import { makeRig } from '../../core/rig.js';
import { groveOf } from './lib/grove.js';
import { drawLimbs, foot, wander } from './lib/limbs.js';
import { poke } from './lib/live.js';
import { LIDS, OWL_BONES, buildOwl } from './lib/owl.js';
import { keepInside, lumps, mix, needle, put, raw, sweep } from './lib/shape.js';

// Balsam poplars, the big trees along the Bow and the Elbow, bare in winter: a grey furrowed trunk, arms that reach up, and hoarfrost in the twigs on the
// side of the water. In the first of them a branch broke off long ago, and a great horned owl has moved in.
const UP = new Vector3(0, 1, 0),
  DOWN = 0.13, //                                       how far the trunk goes on under the snow
  HOLE = { a: -0.6, y: 0.88, w: 0.46, h: 0.098 }, //    the hollow: bearing, height over the ground, half its angle, half its height
  turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  away = (a, y) => Math.hypot(turn(a - HOLE.a) / HOLE.w, (y - HOLE.y) / (HOLE.h * (y < HOLE.y ? 1.12 : 1))); // 0 its middle, 1 its lip

/** Everything there is to know about one of them: its trunk, its limbs, how they sway. */
export function grow(ctx, place, i) {
  const r = rng(`poplar:${i}`),
    { x, z } = place,
    y = ctx.terrain.heightAt(x, z),
    H = 2.04 * place.s * r.range(0.97, 1.05),
    R = 0.046 + 0.068 * place.s,
    owl = i === 0,
    inward = 0.045 / Math.hypot(x, z),
    limbs = [],
    tips = [],
    sway = (h, lvl) => clamp(0.03 * lvl + 0.24 * Math.pow(clamp(h / H), 1.7));
  const tame = (pts) => {
    for (const p of pts) keepInside(p, 0.09);
    return pts;
  };
  const leader = new CatmullRomCurve3(
    tame(
      [-DOWN / H, 0, 0.12, 0.27, 0.42, 0.56, 0.7, 0.85, 1].map((f) => {
        const k = f <= 0 ? 0 : f;
        return new Vector3(
          x - x * inward * k * H + r.range(-0.045, 0.045) * k * H,
          y + f * H,
          z - z * inward * k * H + r.range(-0.045, 0.045) * k * H,
        );
      }),
    ),
    false,
    'centripetal',
  );
  const L = leader.getLength(),
    k0 = r() * TAU,
    l = lumps(i * 4.3 + 2, 0.07, 4, 6),
    girth = (t) => R * (1 - 0.93 * Math.pow(t, 0.82));
  /** Distance of the bark from the heart of the trunk. */
  const bark = (t, a, h) => {
    let q =
      girth(t) * (1 + l(t, a) + 0.05 * Math.cos(5 * a + k0 + t * 6)) +
      R * 0.5 * Math.exp(-Math.max(0, h) / 0.075) * (0.55 + 0.45 * Math.cos(5 * a + k0));
    if (owl && Math.abs(h - HOLE.y) < 0.3) {
      const e = away(a, h);
      q += 0.02 * Math.exp(-Math.pow((e - 1.22) / 0.2, 2)) - 0.068 * (1 - smoothstep(0.8, 1.03, e)); // its lip has healed into a roll
    }
    return q;
  };
  const add = (pts, r0, r1, lvl, o) =>
    limbs.push({ pts: tame(pts), r0, r1, lvl, w0: sway(pts[0].y - y, lvl - 1), w1: sway(pts.at(-1).y - y, lvl), ...o });
  /** Leave p along d, turned to the side by a and lifted. */
  const fork = (d, a, lift) => {
    const s = new Vector3().crossVectors(d, UP).normalize();
    return d.clone().multiplyScalar(Math.cos(a)).addScaledVector(s, Math.sin(a)).addScaledVector(UP, lift).normalize();
  };
  const twigs = (p, d, n, w) => {
    for (let e = 0; e < n; e++) {
      const t = wander(r, p, fork(d, r.sign() * r.range(0.35, 1.0), r.range(0.05, 0.5)), r.range(0.07, 0.17), 2, 0.2, UP, 0.26);
      add(t, 0.0036 * w, 0.0016 * w, 3);
      tips.push([t[2], t[2].clone().sub(t[1]).normalize()]);
    }
  };
  const N = Math.round(11 * lerp(0.85, 1.05, place.s));
  for (let j = 0; j < N; j++) {
    const g = Math.pow((j + 0.5) / N, 0.86),
      t = lerp(owl ? 0.53 : 0.36, 0.95, g),
      az = j * 2.399963 + k0 + r.range(-0.25, 0.25),
      len = H * lerp(0.4, 0.15, g) * r.range(0.8, 1.15),
      el = lerp(0.62, 1.08, g),
      R1 = girth(t) * lerp(0.62, 0.5, g),
      at = leader.getPointAt(t),
      arm = wander(r, at, new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), len, 6, 0.17, UP, 0.14);
    add(arm, R1, R1 * 0.22, 1, { flare: R1 * 0.5 });
    for (let q = 1; q < arm.length; q++) {
      const u = q / (arm.length - 1),
        d = arm[q]
          .clone()
          .sub(arm[q - 1])
          .normalize();
      for (let e = 0; e < (q === arm.length - 1 ? 2 : 1); e++) {
        const sub = wander(
          r,
          arm[q],
          fork(d, ((q + e) % 2 ? 1 : -1) * r.range(0.5, 0.95), r.range(-0.1, 0.3)),
          len * lerp(0.55, 0.32, u) * r.range(0.7, 1.2),
          4,
          0.2,
          UP,
          0.2,
        );
        add(sub, Math.max(0.0052, R1 * lerp(0.42, 0.24, u)), 0.0032, 2);
        for (let m = 1; m < sub.length; m++)
          twigs(
            sub[m],
            sub[m]
              .clone()
              .sub(sub[m - 1])
              .normalize(),
            m === sub.length - 1 ? 2 : r() < 0.6 ? 1 : 0,
            1,
          );
      }
    }
  }
  twigs(leader.getPointAt(0.97), leader.getTangentAt(0.97), 3, 1.2);
  // a few stubs of dead wood, low on the trunk
  for (let j = 0; j < 3; j++) {
    const t = lerp(0.2, 0.42, r()),
      az = owl ? HOLE.a + Math.PI + r.range(-1.3, 1.3) : r() * TAU;
    add(
      wander(r, leader.getPointAt(t), new Vector3(Math.sin(az), 0.35, Math.cos(az)), girth(t) + r.range(0.03, 0.09), 2, 0.15),
      0.011,
      0.007,
      2,
      { tint: 'weathered' },
    );
  }
  return {
    i,
    x,
    y,
    z,
    H,
    R,
    L,
    owl,
    leader,
    bark,
    girth,
    limbs,
    tips,
    sway,
    phase: r(),
    centre: leader.getPointAt(0.66),
    radius: H * 0.48,
    ground: (u, v) => ctx.terrain.heightAt(u, v) - 0.006,
  };
}

function build(k, t) {
  const { kind, color } = { kind: 'poplarBark', color: 'weathered' },
    d = k.d,
    { L, owl, phase } = t,
    rows = [];
  // the trunk
  if (d === 0) rows.push(0, 0.08, 0.35, 0.7, 1);
  else {
    const fine = d === 2 ? 0.05 : 0.14;
    for (let h = 0; h < L; h += owl && Math.abs(h - DOWN - HOLE.y) < 0.2 ? (d === 2 ? 0.013 : 0.03) : h < 0.3 ? fine * 0.55 : fine)
      rows.push(h / L);
    rows.push(1);
  }
  const hole = owl && d > 0,
    amp = hole ? 0.62 : 0,
    uh = (((HOLE.a / TAU - 0.5) % 1) + 1) % 1; // more columns where the hollow is; the seam runs down the back
  put(
    k,
    sweep(t.leader, (u, a, h) => (d ? t.bark(u, a, h - DOWN) : t.girth(u) * 1.05 + 0.02 * clamp(1 - (h - DOWN) / 0.12)), {
      seg: [6, owl ? 26 : 12, owl ? 60 : 32][d],
      rows,
      up: new Vector3(0, 0, 1),
      ref: t.R,
      start: 0.5,
      warp: (u) => u - (amp / TAU) * (Math.sin(TAU * (u - uh)) + Math.sin(TAU * uh)),
      look: (u, a) => {
        const h = u * L - DOWN,
          q = hole && Math.abs(h - HOLE.y) < 0.3 ? 1 - smoothstep(0.8, 1.04, away(a, h)) : 0;
        return {
          c: mix(mix('stone', 'weathered', 0.05 + 0.3 * noise3(a * 2, h * 3, t.i)), 'aspen', 0.35 * smoothstep(0.45, 0.85, u)),
          s: lerp(clamp(0.6 + h * 1.6, 0.55, 1), 0.04, q),
          w: t.sway(h, 0),
        };
      },
    }),
    { kind, color, phase, snow: 0.8, aux: 0 },
  );
  drawLimbs(k, t.limbs, {
    kind,
    color: mix('stone', 'aspen', 0.4),
    dark: 'weathered',
    frost: 0.55,
    phase,
    snow: 0.011,
    thin: 0.017,
    swell: 0.08,
  });
  if (k.cast || !d) return;
  foot(k, {
    name: `poplar${t.i}`,
    pts: Array.from({ length: 6 }, (_, j) => t.leader.getPointAt((j / 5) * 0.3)),
    r: t.R * 1.02,
    n: 5,
    ground: t.ground,
    kind,
    color: mix('stone', 'weathered', 0.2),
    dark: 'bark',
    phase,
  });
  if (d < 2) return;
  // next year's leaves are packed already: long sticky buds, and in spring the whole valley smells of them
  const o = raw();
  for (const [p, q] of t.tips) {
    const w = t.sway(p.y - t.y, 3);
    needle(o, p.x, p.y, p.z, q.x, q.y, q.z, 0.017, 0.0036, {
      c: mix('rust', 'bark', 0.35),
      tip: 0.12,
      w0: w,
      w1: w,
      s0: 0.9,
      s1: 1.2,
      g0: 0.6,
      g1: 1,
    });
  }
  put(k, o, { kind: 'needle', color: 'rust', phase });
}

/** One of them, for the workshop (core/works/bench.js). */
export const poplar = (ctx, i) => {
  const t = grow(ctx, POPLARS[i], i);
  return (k) => build(k, t);
};

/** Asleep by day, with one eye for you now and then; awake at night. Whoever touches it is looked at, and it tilts its head to hear better. */
function owlIn(ctx, t) {
  const heart = t.leader.getPointAt((HOLE.y + DOWN) / t.L),
    out = t.girth((HOLE.y + DOWN) / t.L) - 0.045,
    at = [heart.x + Math.sin(HOLE.a) * out, t.y + HOLE.y - HOLE.h * 1.0, heart.z + Math.cos(HOLE.a) * out],
    eyes = new Vector3(at[0], at[1] + 0.112, at[2]),
    rig = makeRig(ctx, { name: 'owl', bones: OWL_BONES, build: buildOwl, lod: [2.2], recipe: ['owl'] }),
    bird = rig.spawn({ scale: 0.1, shadow: false }),
    { head, lids } = bird.bones,
    to = new Vector3(),
    q = rng('owl');
  bird.root.position.set(...at);
  bird.root.rotation.y = HOLE.a;
  bird.root.visible = false;
  head.rotation.order = 'YXZ';
  ctx.scene.add(bird.root);
  let awake = 0,
    lid = 1,
    yaw = 0,
    pitch = 0.25,
    roll = 0,
    tilt = 0,
    peek = 40,
    blink = 3;
  const touch = ctx.touch.add({
    id: 'owl',
    name: 'Great horned owl',
    meaning: 'The bird of Alberta. It works nights',
    at: eyes.toArray(),
    r: 0.085,
    hidden: true,
    focus: { dist: 0.72, az: HOLE.a, el: 0.05 },
    act: () => {
      awake = 14;
      tilt = (tilt > 0 ? -1 : 1) * 0.5;
      ctx.audio.play('owl.hoot', { at: eyes.toArray(), gain: 0.5 });
    },
  });
  return {
    update(dt, time) {
      const near = ctx.camera.position.distanceTo(eyes) < 6;
      bird.root.visible = near;
      if (!near) return;
      bird.update(ctx.camera);
      const up = awake > 0 || (ctx.sky.night ?? 0) > 0.5;
      awake = Math.max(0, awake - dt);
      if (!awake) tilt *= Math.exp(-dt * 0.4);
      if ((peek -= dt) < -2.2) peek = q.range(35, 80);
      if ((blink -= dt) < -0.22) blink = q.range(2.5, 8);
      const shut = up ? (blink < 0 ? 1 : 0) : peek < 0 ? 0.45 : 1;
      lid += (shut - lid) * Math.min(1, dt * (blink < 0 ? 22 : 6));
      to.copy(ctx.camera.position).sub(eyes);
      const a = turn(Math.atan2(to.x, to.z) - HOLE.a),
        e = Math.atan2(to.y, Math.hypot(to.x, to.z)),
        f = 1 - Math.exp(-dt * (up ? 3.5 : 0.8));
      yaw += ((up ? clamp(a, -1.25, 1.25) : 0.12) - yaw) * f;
      pitch += ((up ? clamp(-e, -0.5, 0.45) : 0.22) - pitch) * f;
      roll += ((up ? tilt : 0.05) - roll) * f;
      head.rotation.set(pitch + (ctx.calm ? 0 : 0.012 * Math.sin(time * 1.1)), yaw, roll);
      lids.rotation.x = lerp(LIDS[0], LIDS[1], lid);
    },
    dispose() {
      ctx.touch.remove(touch);
      bird.dispose();
    },
  };
}

export default {
  id: 'poplars',
  order: 44,
  async init(ctx) {
    const grove = groveOf(ctx),
      trees = [];
    for (const [i, p] of POPLARS.entries()) {
      if (i) await nextFrame();
      const t = grow(ctx, p, i);
      trees.push(t);
      grove.add({
        id: `poplar${i}`,
        centre: t.centre,
        radius: t.radius,
        build: (k) => build(k, t),
        recipe: ['poplar', i],
        near: 1.9,
        mid: 6,
        solid: (k) =>
          put(
            k,
            sweep(t.leader, (u) => t.girth(u), { seg: 5, n: 2 }),
            { kind: 'poplarBark' },
          ),
      });
      ctx.colliders.add({ type: 'cyl', at: [t.x, t.y, t.z], r: t.R * 1.3, h0: 0, h1: t.H * 0.8 });
    }
    const q = trees[1],
      arm = q.limbs.find((l) => l.lvl === 1).pts.at(-1);
    ctx.touch.add({
      id: 'poplar',
      tree: 'poplar1',
      name: 'Balsam poplar',
      meaning: 'In spring its buds scent the whole river valley',
      at: q.leader.getPointAt(0.5).toArray(),
      r: 0.36,
      order: 39,
      focus: { dist: 3.1, az: 0.25, el: 0.1 },
      act: () => poke(ctx, arm.toArray(), { reach: 0.06, power: 0.7, radius: 0.5 }),
    });
    grove.commit();
    const owl = owlIn(ctx, trees[0]);
    return { trees, update: owl.update, dispose: owl.dispose };
  },
};
