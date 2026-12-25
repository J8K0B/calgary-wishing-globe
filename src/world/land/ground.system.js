// The snow field, Olympic Way and the footprints on them.
//   ground/path.js     where the paving and the trodden paths run     ground/field.js    the mesh
//   ground/slabs.js    paving stones in three levels of detail        ground/surface.js  how both look
//   ground/ripples.js  a tileable relief of wind-worked snow      ground/stubble.js  grass that stands through it
// It lies under everything and is in every picture, so each picture gets only the squares of snow, the tufts and the stones that are in it (core/mosaic.js).
import { Mesh, Vector3 } from 'three';
import { LAYER } from '../../core/layers.js';
import { nextFrame } from '../../core/context.js';
import { mosaic, squares } from '../../core/mosaic.js';
import { SOFT, sight } from '../../core/sight.js';
import { rng } from '../../core/random.js';
import { Walk, TRAILS, layPaving } from './ground/path.js';
import { groundGeometry, makeRelief } from './ground/field.js';
import { stubbleGeometry } from './ground/stubble.js';
import { pavingGeometry } from './ground/slabs.js';
import { rippleTexture } from './ground/ripples.js';
import * as look from './ground/surface.js';

/** Pause between slices of work so that the frost on the glass keeps moving. */
function breather(ms = 9) {
  let t = performance.now();
  return async () => {
    if (performance.now() - t > ms) {
      await nextFrame();
      t = performance.now();
    }
  };
}

export default {
  id: 'ground',
  order: 20,
  async init(ctx) {
    const { terrain, scene } = ctx,
      breathe = breather();
    const path = new Walk(terrain),
      stones = layPaving(path);
    const tRipple = { value: await rippleTexture(breathe) };
    const make = (stone) =>
      ctx.mat.make({
        name: 'ground',
        vertexPars: look.vertexPars,
        vertexWorld: look.vertexWorld,
        fragPars: look.fragPars,
        surface: look.surface,
        final: look.final,
        uniforms: { tRipple, uStone: { value: stone } },
      });

    const field = new Mesh(await groundGeometry(terrain, path, breathe), make(0));
    field.name = 'ground';
    field.receiveShadow = true;
    field.matrixAutoUpdate = false;
    field.layers.enable(LAYER.SOLID);
    scene.add(field);
    mosaic(field, ctx, squares(field.geometry));

    const relief = makeRelief(path),
      grass = new Mesh(
        stubbleGeometry(terrain, (x, z) => terrain.heightAt(x, z) + relief(x, z)),
        ctx.mat.kit,
      );
    await breathe();
    grass.name = 'stubble';
    grass.receiveShadow = grass.castShadow = true;
    grass.customDepthMaterial = ctx.mat.kit.depthMaterial;
    grass.matrixAutoUpdate = false;
    grass.visible = false;
    scene.add(grass);
    mosaic(grass, ctx, squares(grass.geometry, 2.4), { shadow: true });

    // the paving: three meshes, and each stone is drawn from one of them, as finely as it can be seen from here. A stone has as many triangles as the next one
    const mat = make(1),
      paving = [],
      detail = new Int8Array(stones.length).fill(1);
    for (const d of [0, 1, 2]) {
      const m = new Mesh(pavingGeometry(path, stones, d), mat);
      await breathe();
      m.name = `paving:${d}`;
      m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      scene.add(m);
      paving.push(m);
    }
    const laid = paving[0].geometry.attributes.position.count / 5,
      middle = [],
      v = new Vector3(),
      // the plainest stone: four corners and a middle
      set = (m, take, shadow = false) =>
        mosaic(
          m,
          ctx,
          Array.from({ length: laid + 1 }, (_, i) => (i * m.geometry.index.count) / laid),
          { take, shadow },
        );
    for (let i = 0; i < laid; i++) middle.push(v.fromBufferAttribute(paving[0].geometry.attributes.position, i * 5 + 4).clone());
    paving.forEach((m, d) => set(m, (i) => detail[i] === d));
    const shade = new Mesh(paving[1].geometry, mat);
    shade.name = 'paving:shadow';
    shade.matrixAutoUpdate = shade.visible = false;
    shade.castShadow = true;
    shade.layers.set(LAYER.SHADOW);
    shade.customDepthMaterial = mat.depthMaterial;
    scene.add(shade);
    set(shade, (i) => detail[i] === 2, true); // the finest stones throw the shadows of the plainer ones
    let was = 0;
    // what is fine stays so a little longer
    const deserves = (s, i, bias) => {
      const from = Math.max(0, s.eye.distanceTo(middle[i]) - 0.2),
        blur = s.blur(from, from + 0.4),
        more = detail[i] === 2 ? 1.1 : 1;
      return from < 2.1 * bias * more && blur < SOFT.fine * more ? 2 : from < 12 * bias && blur < SOFT.middle ? 1 : 0;
    };
    ctx.bus.on('ready', () => oldFootprints(ctx, path));

    return {
      path,
      stones,
      tRipple,
      update() {
        const c = ctx.camera.position,
          bias = ctx.quality.s.lodBias;
        grass.visible = c.length() < 9 + 13 * bias;
        if (grass.visible) {
          if (ctx.engine.view.dist < 5) grass.layers.enable(LAYER.SHADOW);
          else grass.layers.disable(LAYER.SHADOW);
        }
        const s = sight(ctx),
          aim = ctx.stage?.aim,
          soon = aim?.soon ? aim.then : null,
          rests = aim?.arrived === 1 && bias === was;
        was = bias;
        shade.visible = false; // like the pieces: ready for the arrival, and then nothing changes before the visitor's eyes, unless the tier does
        for (let i = 0; i < laid; i++) {
          let d = deserves(s, i, bias);
          if (soon?.sees(middle[i], 0.3)) d = Math.max(d, deserves(soon, i, bias));
          if (d !== detail[i] && !(rests && s.sees(middle[i], 0.3))) detail[i] = d;
          if (detail[i] === 2) shade.visible = true;
        }
      },
      dispose() {
        for (const m of [field, grass, shade, ...paving]) {
          m.geometry.dispose();
          m.removeFromParent();
        }
        tRipple.value.dispose();
        mat.dispose();
        field.material.dispose();
      },
    };
  },
};

/** People were here before you: cowboy boots down the middle of the walk, winter boots everywhere else. */
function oldFootprints(ctx, path) {
  const r = rng('footprints'),
    q = {},
    walk = (at, len, shape, size, gait, spread) => {
      let side = 1;
      for (let s = 0.2 + r() * 0.2; s < len; s += gait * r.range(0.9, 1.1)) {
        at(s, q);
        side = -side;
        const w = side * spread;
        ctx.snow.stamp({
          x: q.x - q.tz * w,
          z: q.z + q.tx * w,
          r: size,
          depth: r.range(0.55, 0.9),
          h: Math.atan2(q.tx, q.tz) + side * 0.12,
          shape,
        });
      }
    };
  walk((s, o) => path.at(s, 0.4, o), path.length * 0.62, 'boot', 0.036, 0.15, 0.034);
  walk(
    (s, o) => {
      path.at(path.length * 0.9 - s, -0.38, o);
      o.tx = -o.tx;
      o.tz = -o.tz;
    },
    path.length * 0.8,
    'foot',
    0.033,
    0.135,
    0.03,
  );
  for (const t of TRAILS) {
    const n = t.p.length - 1,
      ds = t.length / n,
      along = (dir) => (s, o) => {
        const f = Math.min(n - 1e-3, (dir > 0 ? s : t.length - s) / ds),
          i = Math.max(0, f | 0),
          a = t.p[i],
          b = t.p[i + 1],
          u = f - i,
          l = a.distanceTo(b);
        o.x = a.x + (b.x - a.x) * u;
        o.z = a.z + (b.z - a.z) * u;
        o.tx = (dir * (b.x - a.x)) / l;
        o.tz = (dir * (b.z - a.z)) / l;
      };
    walk(along(1), t.length, 'foot', 0.036, 0.16, 0.036);
    if (t.length > 3)
      walk(
        (s, o) => {
          along(-1)(s, o);
          const k = 0.09;
          o.x -= o.tz * k;
          o.z += o.tx * k;
        },
        t.length,
        'foot',
        0.033,
        0.14,
        0.032,
      );
  }
  // a coyote went along the bank, each paw set into the print before it; a jackrabbit crossed the park in a hurry
  const coyote = [
      [5.55, 7.15],
      [4.75, 7.55],
      [3.6, 8.25],
      [2.2, 8.55],
      [0.6, 8.6],
    ],
    hare = [
      [4.95, -1.7],
      [5.3, -0.25],
      [5.12, 0.7],
      [4.92, 1.8],
      [5.05, 2.6],
    ];
  const along = (pts, step, f) => {
    let carry = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i],
        [bx, bz] = pts[i + 1],
        l = Math.hypot(bx - ax, bz - az),
        h = Math.atan2(bx - ax, bz - az);
      for (let s = carry; s < l; s += step) f(ax + ((bx - ax) * s) / l, az + ((bz - az) * s) / l, h);
      carry = Math.ceil((l - carry) / step) * step + carry - l;
    }
  };
  let k = 0;
  along(coyote, 0.085, (x, z, h) => {
    const w = 0.012 * (k++ % 2 ? 1 : -1);
    ctx.snow.stamp({
      x: x + Math.cos(h) * w,
      z: z - Math.sin(h) * w,
      r: 0.02,
      depth: r.range(0.6, 0.9),
      h: h + r.range(-0.15, 0.15),
      shape: 'paw',
    });
  });
  along(hare, 0.3, (x, z, h) => {
    const f = Math.sin(h),
      g = Math.cos(h);
    for (const [a, b, q] of [
      [0, 0, 0.013],
      [0.045, 0.006, 0.013],
      [0.1, -0.022, 0.021],
      [0.105, 0.024, 0.021],
    ])
      ctx.snow.stamp({ x: x + f * a + g * b, z: z + g * a - f * b, r: q, depth: 0.75, h, shape: q > 0.02 ? 'foot' : 'round' });
  });
}
