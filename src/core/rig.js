import { SkinnedMesh, Skeleton, Bone, Group, Sphere, Vector3 } from 'three';
import { Kit } from './kit.js';
import { LAYER } from './layers.js';
import { SOFT, sight } from './sight.js';
import { shade } from './slices.js';

// Creatures: one skinned mesh per animal, so one draw call each.
//
//   const sheep = makeRig(ctx, {
//     name: 'sheep',
//     bones: { root: [null, [0, 0, 0]], body: ['root', [0, .2, 0]], head: ['body', [0, .3, .16]] }, // positions in MODEL space at rest
//     build(k, B) { k.ball(.12, { kind: 'wool', color: 'wool', bone: B.body, at: [0, .2, 0] }); },   // geometry in MODEL space at rest
//     lod: [2.5],        // camera distance beyond which detail 1 is used instead of 2 (add a second number for detail 0). Out of focus it is used sooner;
//                        // but the animal one has come to look at always has its finest body
//   });
//   const a = sheep.spawn();          // shares geometry, has its own bones
//   ctx.scene.add(a.root); a.bones.head.rotation.x = .3; a.update(camera) picks the LOD
//
// Detail 2 is built in idle time after the globe is on screen (ctx.rigs), so creatures cost little at start.
// Sculpt bodies with Clay (clay.js): give each volume a `bone` and the skin weights follow the blend.
//
// Local +z is the animal's nose, +y up, feet at y = 0. Rest rotations are identity, so bone axes equal model axes.
export function makeRig(ctx, { name, bones, build, lod = [2.5], shadowDetail = 0, two = false, recipe }) {
  const names = Object.keys(bones);
  const B = Object.fromEntries(names.map((n, i) => [n, i]));
  const geos = new Map();
  const geo = (detail) => {
    if (!geos.has(detail)) {
      let made = ctx.works?.take(name, detail); // from the workshop, if it was quick enough
      if (!made) {
        const k = new Kit({ detail, name: `${name}`, skinned: true });
        build(k, B);
        made = k.build();
      }
      geos.set(detail, made);
    }
    return geos.get(detail);
  };
  const details = [2, 1, 0].slice(0, lod.length + 1),
    spawned = new Set();

  function spawn({ scale = 1, shadow = true } = {}) {
    const root = new Group();
    root.name = name;
    root.scale.setScalar(scale);
    const b = {},
      list = [];
    for (const n of names) {
      const [parent, pos] = bones[n];
      const bone = new Bone();
      bone.name = n;
      const pp = parent ? bones[parent][1] : [0, 0, 0];
      bone.position.set(pos[0] - pp[0], pos[1] - pp[1], pos[2] - pp[2]);
      bone.userData.rest = bone.position.clone();
      (parent ? b[parent] : root).add(bone);
      b[n] = bone;
      list.push(bone);
    }
    root.updateMatrixWorld(true);
    const skeleton = new Skeleton(
      list,
      list.map((x) => x.matrixWorld.clone().premultiply(root.matrixWorld.clone().invert()).invert()),
    );
    const mat = two ? ctx.mat.kitTwo : ctx.mat.kit;
    const make = (detail) => {
      if (detail === 2 && details.length > 1 && !geos.has(2)) return null; // later, in idle time
      const g = geo(detail);
      const m = new SkinnedMesh(g, mat);
      m.name = `${name}:${detail}`;
      m.boundingSphere = new Sphere(g.boundingSphere.center.clone(), g.boundingSphere.radius * 1.6);
      m.customDepthMaterial = mat.depthMaterial;
      m.receiveShadow = true;
      root.add(m);
      m.bind(skeleton, m.matrixWorld.clone().identity());
      return m;
    };
    const lods = details.map(make);
    if (shadow) {
      // a cheap twin casts the shadow
      const s = lods[Math.max(details.length > 1 ? 1 : 0, Math.min(lods.length - 1, 2 - shadowDetail))];
      const c = shade(new SkinnedMesh(s.geometry, mat), ctx);
      c.name = `${name}:shadow`;
      c.boundingSphere = s.boundingSphere;
      c.customDepthMaterial = mat.depthMaterial;
      c.castShadow = true;
      c.layers.set(LAYER.SHADOW);
      root.add(c);
      c.bind(skeleton, c.matrixWorld.clone().identity());
    }
    const wp = new Vector3(),
      size = lods.find(Boolean).boundingSphere.radius / 1.6;
    let at = 9;
    const level = (s, r) => {
      // the detail for one look at the place wp
      const d = s.eye.distanceTo(wp),
        blur = s.blur(Math.max(0, d - r), d + r),
        bias = Math.min(1, ctx.quality?.s.lodBias ?? 1);
      let i = 0;
      while (i < lod.length) {
        const keep = at <= i ? 1.06 : 1;
        if (d <= lod[i] * bias * keep && blur <= (i ? SOFT.middle : SOFT.fine) * keep) break;
        i++;
      }
      return i; // what stands on the line does not switch back and forth
    };
    const inst = {
      root,
      bones: b,
      skeleton,
      lods,
      /** Reset every bone to its rest pose. */
      rest() {
        for (const n of names) {
          b[n].position.copy(b[n].userData.rest);
          b[n].rotation.set(0, 0, 0);
          b[n].scale.set(1, 1, 1);
        }
      },
      update(camera) {
        const s = sight(ctx, camera),
          soon = camera === ctx.camera && ctx.stage?.aim?.soon ? ctx.stage.aim.then : null,
          r = size * root.scale.x;
        root.getWorldPosition(wp);
        let i = 0;
        // what it will need on arrival it has underway
        if (!(s.goal && Math.hypot(s.goal.at[0] - wp.x, s.goal.at[1] - wp.y, s.goal.at[2] - wp.z) < r * 1.5)) {
          i = level(s, r);
          if (soon?.sees(wp, r)) i = Math.min(i, level(soon, r));
        }
        at = i;
        if (!lods[i]) i++;
        lods.forEach((m, j) => {
          if (m) m.visible = j === i;
        });
      },
      finish() {
        if (!lods[0]) lods[0] = make(2);
      },
      dispose() {
        spawned.delete(inst);
        skeleton.dispose();
        root.removeFromParent();
      },
    };
    spawned.add(inst);
    inst.update(ctx.camera);
    return inst;
  }
  const rig = {
    name,
    recipe,
    spawn,
    geo,
    B,
    spawned,
    get pending() {
      return !geos.has(2) && spawned.size > 0;
    },
    finish(made) {
      if (made && !geos.has(2)) geos.set(2, made);
      geo(2);
      for (const a of spawned) a.finish();
    },
  };
  (ctx.rigs ??= new Set()).add(rig);
  return rig;
}
