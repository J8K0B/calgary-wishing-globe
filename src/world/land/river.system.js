// The Bow and the Elbow in winter: ice along the banks, open water where they meet, and the Saddledome standing in it on its head.
//   river/ice.js       where the ice broke, its mesh, a texture of cracks     river/water.js   how it looks
//   river/window.js    the clear ice one can look through, and its frost      river/skates.js  lines that skates have left
//   river/steam.js     what rises from it when it is cold              ground/mirror.js  the reflection pass
//
// ctx.river (core/services.js): thin, knock, rub, below, print, sing, far. And for those who need more: ripple(x, z, power), isOpenWater(x, z), open(0..1) lets one see through the
// window what really swims under it, clear says how much of it has been wiped. Anything put on LAYER.REFLECT alone exists only in the mirror.
import { Mesh, BufferGeometry, BufferAttribute, Vector4, Vector2, Color, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WATER, CONFLUENCE, GROUND_R } from '../../core/layout.js';
import { LAYER } from '../../core/layers.js';
import { nextFrame } from '../../core/context.js';
import { extend } from '../../core/services.js';
import { clamp, damp, smoothstep } from '../../core/random.js';
import { BOW_LINE, riverField } from '../../core/heightfield.js';
import { makeIce, riverGeometry, iceTextures, nearest, DRAFT, WINDOW } from './river/ice.js';
import { Mirror } from './ground/mirror.js';
import { rippleTexture } from './ground/ripples.js';
import { Wipe } from './river/window.js';
import { Skates } from './river/skates.js';
import { makeSteam } from './river/steam.js';
import * as look from './river/water.js';

const BUDGET = { things: 5600, trees: 3600 }; // triangles the mirror may spend besides the Dome, the mountains and the sky
const FIRST = ['dome', 'tower', 'hat', 'marquee', 'wheel']; // what one looks for in the water, if it does not look after its own reflection
const POOL = { x: 0.9, z: 6.3 }; // the middle of the dark water, where the Dome stands on its head
const LONG = 210; // seconds a plate of ice needs from the tongue to the glass

export default {
  id: 'river',
  order: 21,
  async init(ctx) {
    let t0 = performance.now();
    const breathe = async () => {
      if (performance.now() - t0 > 9) {
        await nextFrame();
        t0 = performance.now();
      }
    };
    const { terrain, scene, bus, u: u0 } = ctx,
      ice = makeIce();
    await breathe();
    const mirror = new Mirror(ctx, WATER, ice.outline),
      shared = ctx.systems?.ground?.tRipple,
      own = shared ? null : { value: await rippleTexture(breathe) },
      tex = await iceTextures(ice, breathe),
      geometry = await riverGeometry(ice, breathe, (x, z) => terrain.heightAt(x, z));
    const wipe = new Wipe(),
      skates = new Skates(),
      four = (n) => Array.from({ length: n }, () => new Vector4()),
      u = {
        ...mirror.uniforms,
        tCrack: { value: tex.crack },
        tPlate: { value: tex.plate },
        tRipple: shared || own,
        tSkate: { value: skates.texture },
        tWipe: { value: wipe.texture },
        uSquash: { value: new Vector2(1, 1) }, // of the mirrored world: height and width
        uDeep: { value: 1 }, // and depth
        uStream: { value: ice.stream.map(([x, z, w]) => new Vector4(x, z, w, 0)) },
        uDrift: { value: 0 },
        uDrops: { value: Array.from({ length: 4 }, () => new Vector4(0, 0, -99, 0)) }, // x, z, start, power
        uSing: { value: new Vector4(0, 0, -99, 0) }, // x, z, start, power
        uRun: { value: four(look.RUN) }, // the crack that runs away: x, z, how far it has come there
        uRunBox: { value: new Vector4(0, -99, 0, 0) },
        uRunT: { value: new Vector2(-99, 0) }, // when it began, how fresh it is
        uWin: { value: new Vector4(WINDOW.x, WINDOW.z, WINDOW.rx, WINDOW.rz) },
        uWinSee: { value: 0 },
        uBelow: { value: four(4) },
        uBelowCol: { value: four(4) },
        uFar: { value: 0 },
      };
    // Where one may look in, the river is laid over what is under it (premultiplied, so everywhere else it covers as before). It joins the transparent things only while somebody is near.
    const mat = ctx.mat.make({
      name: 'river',
      params: { blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor },
      vertexPars: look.vertexPars,
      vertexWorld: look.vertexWorld,
      fragPars: look.fragPars,
      surface: look.surface,
      final: look.final,
      uniforms: u,
      depth: false,
    });
    const mesh = new Mesh(geometry, mat);
    mesh.name = 'river';
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = -5;
    mesh.layers.enable(LAYER.SOLID);
    scene.add(mesh);

    // Stills (the postcard) move the camera and draw without running the prepasses: the mirror then follows by itself.
    let fresh = false;
    mesh.frustumCulled = false;
    mesh.onBeforeRender = (r, s, camera) => {
      if (camera === ctx.camera) {
        if (!fresh) reflect(0, true);
        fresh = false;
      }
    };

    // the banks and what stands on them, for the mirror only
    const [home, front] = banks(terrain),
      far = new Mesh(home, ctx.mat.kit),
      near = new Mesh(front, ctx.mat.kit),
      trees = new Mesh(new BufferGeometry(), ctx.mat.kit);
    far.name = 'mirror:far';
    near.name = 'mirror:near';
    trees.name = 'mirror:trees';
    trees.visible = false;
    for (const m of [far, near, trees]) {
      m.matrixAutoUpdate = false;
      m.layers.set(LAYER.REFLECT);
      if (m !== trees) scene.add(m);
    }
    // looks after its own reflection
    const mirrors = (o) => {
      let yes = false;
      o?.traverse((m) => {
        yes ||= m.isMesh && m.layers.isEnabled(LAYER.REFLECT);
      });
      return yes;
    };
    /** On the side of the bench, or where the Dome stands? */
    const across = (x, z) => riverField(x, z) > -0.4 && nearest(BOW_LINE, x, z, at).w < 0 && x > -3.4,
      at = {};
    /** What stands near enough to be mirrored, nearest first: the far bank with its pieces, the front bank with its own, and the trees. Runs again if pieces arrive later. */
    const gather = () => {
      const pick = (list, reach, budget, first) => {
        const some = list
            .map(([g, c, r, rank = 9]) => ({ g, d: rank < 9 ? rank - 99 : Math.hypot(c.x - CONFLUENCE.x, c.z - CONFLUENCE.z) - r }))
            .filter((q) => q.g?.index && q.d < reach)
            .sort((a, b) => a.d - b.d),
          out = [...first];
        let n = 0;
        for (const { g } of some) {
          const k = g.index.count / 3;
          if (n + k > budget) continue;
          n += k;
          const c = g.clone();
          c.setIndex(Array.from(g.index.array));
          out.push(c);
        }
        return out.length ? mergeGeometries(out, false) : null;
      };
      const swap = (m, g) => {
        if (m.geometry !== home && m.geometry !== front) m.geometry.dispose();
        if (g) {
          g.computeBoundingSphere();
          m.geometry = g;
          scene.add(m);
        } else m.removeFromParent();
      };
      const pieces = [...ctx.stage.pieces.values()]
        .filter((h) => h.sphere && !mirrors(h.group))
        .map((h) => {
          const { center: c, radius } = h.sphere;
          return [h.geos[0], c, radius, FIRST.includes(h.id) ? FIRST.indexOf(h.id) : 9, h.id === 'shore' || across(c.x, c.z)]; // the stones and the grass stand on both banks: they wait for the honest mirror
        });
      swap(far, pick(pieces.filter((q) => !q[4]), 4.4, BUDGET.things, [home])); // prettier-ignore
      swap(near, pick(pieces.filter((q) => q[4]), 5, BUDGET.things / 2, [front])); // prettier-ignore
      const grove = ctx.engine.updaters.find((q) => q.items && q.batch); // nature/lib/grove.js keeps all trees
      swap(
        trees,
        pick(
          (grove?.items || []).map((t) => [t.geo?.[0], t.centre, t.radius]),
          3.4,
          BUDGET.trees,
          [],
        ),
      );
      scene.traverse((o) => {
        if (o.isLight) o.layers.enable(LAYER.REFLECT);
      });
    };
    /** From afar the mirror is there to show the Dome: trees sink out of its way, and what stands on the near bank would appear in the middle of the bent picture. By the water everything is there. */
    const reflect = (dt, now) => {
      const e = ctx.camera.position,
        s = 1 - smoothstep(13, 24, Math.hypot(e.x - CONFLUENCE.x, e.y - WATER, e.z - CONFLUENCE.z));
      trees.visible = s > 0.02;
      if (trees.visible && s !== trees.userData.s) {
        trees.userData.s = s;
        trees.matrix.makeScale(1, s, 1).setPosition(0, WATER * (1 - s), 0);
        trees.matrixWorldNeedsUpdate = true;
      }
      near.visible = mirror.deep > 0.9;
      mirror.render(dt, now);
      u.uSquash.value.set(mirror.flat, mirror.narrow);
      u.uDeep.value = mirror.deep;
    };
    const off = [
      bus.on('world:built', gather),
      bus.on('quality', () => mirror.resize()),
      bus.on('context:restored', () => {
        mirror.eye.set(1e3, 0, 0);
      }),
    ];

    let slot = 0,
      old = 0;
    const tint = new Color(),
      long = [];
    const ripple = (x, z, power = 0.5) => {
      u.uDrops.value[slot].set(x, z, ctx.engine.time, power);
      slot = (slot + 1) % 4;
    };
    const holds = (x, z) => ice.toShore(x, z) > 0 && Math.hypot(x, z) < GROUND_R && !ice.isOpen(x, z);
    /** A crack from here through the ice, away from the water and the banks: it hunts for the longest way out of a few. */
    const run = (x, z) => {
      long.length = 0;
      for (let k = 0; k < 10; k++) {
        const way = [[x, z, 0]];
        let dir = Math.random() * 6.2832,
          px = x,
          pz = z,
          s = 0;
        for (let i = 1; i < look.RUN; i++) {
          const l = 0.09 + 0.2 * Math.random();
          dir += (Math.random() - 0.5) * 0.75;
          px += Math.sin(dir) * l;
          pz += Math.cos(dir) * l;
          if (!holds(px, pz)) break;
          way.push([px, pz, (s += l)]);
        }
        if (way.length > long.length) long.splice(0, long.length, ...way);
      }
      let reach = 0;
      u.uRun.value.forEach((v, i) => {
        const q = long[Math.min(i, long.length - 1)];
        v.set(q[0], q[1], i < long.length ? q[2] : -1, 0);
        reach = Math.max(reach, Math.hypot(q[0] - x, q[1] - z));
      });
      u.uRunBox.value.set(x, z, reach + 0.06, 0);
      u.uRunT.value.set(ctx.engine.time, 1);
      old = 0;
    };
    extend(ctx.river, {
      mesh,
      uniforms: u,
      y: WATER - DRAFT,
      isOpenWater: ice.isOpen,
      /** Rings spread from here; power 1 is a stone, .2 a fish that rises. */
      ripple,
      /** Where the ice is clear: { x, z, r }, and rx, rz for whoever wants the whole oval. */
      thin: { x: WINDOW.x, z: WINDOW.z, r: WINDOW.rz, rx: WINDOW.rx, rz: WINDOW.rz, y: WATER },
      /** 0..1: how much of the window has been wiped. */
      get clear() {
        return wipe.clear;
      },
      /** A finger clears the frost. Says how much of it there was under the fingertip, 0..1. */
      rub: ({ x, z, r }) => wipe.rub(x, z, r),
      /** 0..1: what really swims under the window can be seen through it. */
      open(k) {
        u.uWinSee.value = k;
        mat.transparent = k > 0.001;
      },
      /** Somebody knocks on the ice: a crack runs away from there, and the ice gives a note. On open water it is a drop. */
      knock({ x, z, power = 1 }) {
        if (!holds(x, z)) {
          if (ice.isOpen(x, z)) {
            ripple(x, z, 0.5 * power);
            ctx.audio.play('drop', { at: [x, WATER, z] });
          }
          return false;
        }
        u.uSing.value.set(x, z, ctx.engine.time, 0.7 * power);
        ctx.audio.play('ice.knock', { at: [x, WATER, z], gain: 0.5 + 0.5 * power });
        if (power > 0.45) {
          run(x, z);
          ctx.audio.play('ice.crack', { at: [x, WATER, z], gain: 0.7 * power, delay: 0.12, caption: '' });
        }
        return true;
      },
      /** A ring of light along every fracture. Says whether there is ice that can sing. */
      sing(x = -4.6, z = 5.6, power = 1) {
        if (Math.hypot(x, z) > GROUND_R || ice.toShore(x, z) < -0.3) return false;
        u.uSing.value.set(x, z, ctx.engine.time, power);
        return true;
      },
      /** Skates leave a line. */
      print({ x, z, x2, z2, depth = 1 }) {
        if (holds(x, z) && holds(x2, z2)) skates.line(x, z, x2, z2, depth);
      },
      /** A shape under the surface, a trout by its outline. i 0..3; { x, z, heading, length, color, amount 0..1 }. amount 0 removes it. */
      below(i, { x = 0, z = 0, heading = 0, length = 0.3, color = 'bark', amount = 1 } = {}) {
        u.uBelow.value[i].set(x, z, heading, length);
        tint.copy(ctx.col(color));
        u.uBelowCol.value[i].set(tint.r, tint.g, tint.b, amount);
      },
      /** The water remembers another age: it lies still, and the light in the mirror is an older one. Whoever has something to show there puts it on LAYER.REFLECT. */
      far(on = true) {
        then = on ? 1 : 0;
      },
    });
    let then = 0;
    // Touched anywhere, the river answers there: rings on the water, a crack on the ice. A finger on the thing itself (the touchable below) comes with the place it met.
    const last = { x: CONFLUENCE.x, z: CONFLUENCE.z, t: -9 };
    const answer = (x, z, power) => {
      if (ice.isOpen(x, z)) {
        ripple(x, z, power);
        ctx.audio.play(power > 0.8 ? 'splash' : 'drop', { at: [x, WATER, z], gain: 0.8 });
      } else ctx.river.knock({ x, z, power });
    };
    const target = ctx.touch.add({
      id: 'river',
      name: 'Where the rivers meet',
      meaning: 'The Bow comes down from the Rockies, and the Elbow joins it here.',
      at: [POOL.x, WATER, POOL.z],
      r: 0.62,
      order: 40,
      // from over the water, so that nothing on the front bank gets into the picture: the Dome, and below it the Dome upside down. A narrow screen shows more height and needs it flatter
      focus: () =>
        ctx.camera.aspect < 0.85
          ? { aim: [0.9, WATER + 0.37, 5.8], dist: 2.2, az: 0.2, el: 0.12 }
          : { aim: [0.9, WATER + 0.27, 6], dist: 2.3, az: 0.24, el: 0.2 },
      act(_, how) {
        const near = how === 'tap' && ctx.engine.time - last.t < 0.5;
        answer(near ? last.x : POOL.x + 0.5 * (Math.random() - 0.5), near ? last.z : POOL.z, 0.7);
      },
    });
    off.push(
      () => ctx.touch.remove(target),
      bus.on('tap', ({ hit, touch }) => {
        if (!hit || Math.abs(hit.y - WATER) > 0.05 || riverField(hit.x, hit.z) > 0.1) return;
        last.x = hit.x;
        last.z = hit.z;
        last.t = ctx.engine.time;
        if (!touch && ctx.entered && ctx.camera.position.distanceTo(hit) < 14) answer(hit.x, hit.z, 0.6);
      }),
      bus.on('shake', ({ strength = 1 } = {}) => {
        for (let i = 0; i < 3; i++) ripple(-0.9 + i * 1.1, 6.5 + (i % 2) * 0.5, 0.35 * strength);
      }),
    );

    // Steam, while the air is colder than the water: thickest before the sun is up, hardly there at noon, and never in a chinook
    const steam = makeSteam(ctx, ice.isOpen);
    scene.add(steam.mesh);
    let cold = -1;
    const breath = () => {
      const k = clamp(
        0.16 + 0.84 * Math.max(0.8 * u0.uNight.value, smoothstep(0.42, 0.12, u0.uSunDir.value.y)) - 1.4 * (ctx.weather?.warm ?? 0),
      );
      if (Math.abs(k - cold) > 0.02) steam.set((cold = k));
    };

    return {
      mirror,
      ice,
      mesh,
      update(dt) {
        breath();
        u.uDrift.value += dt * ((1 + 1.5 * u0.uShake.value) / LONG);
        if (u.uFar.value !== then) u.uFar.value = Math.abs(u.uFar.value - then) < 0.004 ? then : damp(u.uFar.value, then, 0.9, dt);
        if (u.uRunT.value.y > 0 && (old += dt) > 14) u.uRunT.value.y = clamp(1 - (old - 14) / 30); // it heals
        skates.update(dt);
      },
      prepass: (dt) => {
        reflect(dt);
        fresh = true;
        wipe.update(dt);
      },
      dispose() {
        for (const f of off) f?.();
        steam.dispose();
        mirror.dispose();
        tex.crack.dispose();
        tex.plate.dispose();
        wipe.dispose();
        skates.dispose();
        own?.value.dispose();
        for (const m of [mesh, far, near, trees]) {
          m.geometry.dispose();
          m.removeFromParent();
        }
        home.dispose();
        front.dispose();
        mat.dispose();
      },
    };
  },
};

/** The banks, coarse, for the mirror only: without them the mirrored Dome would hang above the shore. First the side of the Dome, then the side of the bench. */
function banks(terrain) {
  const X = Array.from({ length: 41 }, (_, i) => -9 + i * 0.45),
    make = (rows, dir) => {
      const pos = [],
        idx = [],
        w = X.length;
      for (const f of rows)
        for (const x of X) {
          // the waterline in this column, found from the middle of the river outward
          let z = shoreAt(x, dir) + dir * f;
          const lim = Math.sqrt(Math.max(0, 9 * 9 - x * x));
          z = clamp(z, -lim, lim);
          pos.push(x, f ? terrain.heightAt(x, z) : WATER - 0.03, z);
        }
      for (let j = 0; j < rows.length - 1; j++)
        for (let i = 0; i < w - 1; i++) {
          const a = j * w + i,
            b = a + w;
          if (dir < 0) idx.push(a, a + 1, b, b, a + 1, b + 1);
          else idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      return kit(pos, idx);
    };
  return [make([0, 0.14, 0.35, 0.8, 1.5, 2.6, 4, 6.4, 10], -1), make([0, 0.14, 0.4, 0.9, 1.8], 1)];
}
/** The z of the waterline at x: dir -1 the bank of the Dome, 1 the front bank. */
function shoreAt(x, dir) {
  const line = BOW_LINE.reduce((m, p) => (Math.abs(p.x - x) < Math.abs(m.x - x) && p.z < 7.2 ? p : m), BOW_LINE[0]);
  let z = x < -2 ? 6.9 + (x + 2) * 0.42 : line.z;
  for (let i = 0; i < 90 && riverField(x, z) < 0.12; i++) z += dir * 0.03;
  return z;
}
/** Bare points and triangles as snow for the kit's material. */
function kit(pos, idx) {
  const n = pos.length / 3,
    g = new BufferGeometry(),
    mat = new Uint8Array(n * 4),
    col = new Uint8Array(n * 4),
    grain = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    mat.set([10, 219, 0, 255], i * 4);
    col.set([238, 243, 249, 0], i * 4);
    grain.set([pos[i * 3], pos[i * 3 + 2]], i * 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const f3 = g.attributes.normal.array,
    i8 = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) i8.set([f3[i * 3] * 127, f3[i * 3 + 1] * 127, f3[i * 3 + 2] * 127, 0], i * 4);
  g.setAttribute('normal', new BufferAttribute(i8, 4, true));
  g.setAttribute('aColor', new BufferAttribute(col, 4, true));
  g.setAttribute('aUv', new BufferAttribute(grain, 2));
  g.setAttribute('aInk', new BufferAttribute(new Uint16Array(n * 2), 2, true));
  g.setAttribute('aMat', new BufferAttribute(mat, 4, true));
  g.setAttribute('aMove', new BufferAttribute(new Uint8Array(n * 4), 4, true));
  g.computeBoundingSphere();
  g.name = 'banks';
  return g;
}
