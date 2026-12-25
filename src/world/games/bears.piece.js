// Hidy and Howdy, the hosts of the winter of 1988, side by side at Olympic Way.
import { puppet, puppetSkin, Looks } from '../creatures/lib/skin.js';
import { BONES, HEAD } from './bears/anatomy.js';
import { build } from './bears/model.js';
import { BEAR_SURFACE } from './bears/look.js';

export default {
  id: 'bears',
  anchor: 'bears',
  setup(ctx, h) {
    const looks = new Looks(),
      skin = puppetSkin(ctx, looks, { name: 'bears', wears: ['fur', 'wool', 'ice', 'skin', 'metal', 'cloth', 'paint'], surface: BEAR_SURFACE });
    const two = ['hidy', 'howdy'].map((who, i) => {
      const a = puppet(ctx, { name: who, bones: BONES, build: (k, B) => build(ctx, k, B, who), lod: [2.7, 7], shadowDetail: 1 }, skin, {
        scale: i ? 1.1 : 1.02,
      });
      const p = h.world([i ? 0.2 : -0.2, 0, 0]);
      a.root.position.set(p.x, ctx.terrain.heightAt(p.x, p.z), p.z);
      a.root.rotation.y = h.at.h;
      a.bones.head.scale.setScalar(HEAD.size);
      a.bones.head.position.y += HEAD.drop;
      a.bones.skateL.scale.setScalar(0.001);
      a.bones.skateR.scale.setScalar(0.001);
      a.root.updateMatrixWorld(true);
      return a;
    });
    return {
      update() {
        for (const a of two) a.update(ctx.camera);
      },
      dispose() {
        for (const a of two) a.dispose();
        skin.dispose();
      },
    };
  },
};
