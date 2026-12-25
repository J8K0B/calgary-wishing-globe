import { Group, Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAYER } from './layers.js';
import { mosaic } from './mosaic.js';
import { sight } from './sight.js';
import { narrow } from './slices.js';

// What stands still throws shadows in two versions, so that the shadow pass never draws more than can be seen of it:
//   wide    when the map covers a large part of the land: every piece at its coarsest, merged into one draw
//   close   when it covers a few steps of ground: one mesh per piece, at detail 1 where one is looking and coarse beyond and where the lens is soft
// Of both only those pieces are drawn that stand in the light's view and whose shadow can fall into the picture. They take over from the single
// proxy of stage.js, which stays for the picture from above.
export class Casters {
  constructor(ctx) {
    this.ctx = ctx;
    this.close = null;
    this.wide = null;
    ctx.bus.on('world:built', () => this.build());
  }
  build() {
    const { stage, scene, mat } = this.ctx,
      kit = mat.kit,
      old = [this.close, this.wide];
    this.wide?.geometry.dispose();
    for (const o of old) o?.removeFromParent();
    const list = [...stage.pieces.values()].filter((h) => h.geos[0] && h.geos[1] && h.def.shadow !== false);
    if (!list.length || !stage.proxy) {
      this.close = this.wide = null;
      return;
    }
    const caster = (g, name) => {
      const m = new Mesh(g, kit);
      m.name = name;
      m.matrixAutoUpdate = false;
      m.castShadow = true;
      m.customDepthMaterial = kit.depthMaterial;
      m.layers.set(LAYER.SHADOW);
      return m;
    };
    this.close = new Group();
    this.close.name = 'casters-close';
    this.close.matrixAutoUpdate = false;
    for (const h of list) {
      const m = narrow(caster(h.geos[1], `${h.id}:caster`), this.ctx),
        one = h.def.shadowDetail;
      m.userData = { fine: h.geos[one ?? 1], coarse: h.geos[one ?? 0], ball: h.sphere };
      this.close.add(m);
    }
    const flat = list.map((h) => {
      const g = h.geos[h.def.shadowDetail ?? 0];
      if (g.index.array instanceof Uint32Array) return g;
      const c = g.clone();
      c.setIndex(Array.from(g.index.array));
      return c;
    });
    this.wide = caster(mergeGeometries(flat, false), 'casters-wide');
    this.wide.frustumCulled = false;
    let n = 0;
    mosaic(this.wide, this.ctx, [0, ...flat.map((g) => (n += g.index.count))], { shadow: true });
    scene.add(this.close, this.wide);
    stage.proxy.castShadow = false;
    stage.proxy.layers.disable(LAYER.SHADOW);
    this.choose(this.radius ?? 9.6);
    this.ctx.engine.shadowDirty = true;
  }
  /** radius: half the width of the land the shadow map covers now. centre: the middle of it. */
  choose(radius, centre = this.centre) {
    this.radius = radius;
    this.centre = centre;
    if (!this.wide) return;
    const near = radius < (this.ctx.quality.tier === 'high' ? 7 : 5);
    this.close.visible = near;
    this.wide.visible = !near;
    this.settle();
  }
  /** Who of the close ones is fine. The stage asks for this in every frame, for the lens moves without the light. */
  settle() {
    const { ctx, close, centre, radius } = this;
    if (!close?.visible) return;
    const s = sight(ctx),
      reach = radius * (ctx.quality.tier === 'high' ? 1 : 0.7);
    for (const m of close.children) {
      const {
          fine,
          coarse,
          ball: { center: c, radius: r },
        } = m.userData,
        away = s.eye.distanceTo(c),
        more = m.geometry === fine ? 1.1 : 1;
      m.geometry =
        !centre || (Math.hypot(c.x - centre.x, c.z - centre.z) - r < reach * more && s.blur(Math.max(0, away - r), away + r) < 0.02 * more)
          ? fine
          : coarse;
    }
  }
}
