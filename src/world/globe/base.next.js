import { Mesh } from 'three';
import { extend } from '../../core/services.js';
import { nextFrame } from '../../core/context.js';
import { look, updateLook, fitLook, traceCaustic } from './base/shade.js';
import { DataTexture, RGBAFormat, HalfFloatType, DataUtils, LinearFilter } from 'three';
import { buildBase } from './base/shape.js';
import { leatherMaterial } from './base/leather.js';
import { toolingTextures } from './base/tooling.js';
import { buildDesk } from './base/desk.js';

export default {
  init(ctx) {
    const { room } = ctx,
      leather = leatherMaterial(ctx),
      base = new Mesh(buildBase(), leather.mat);
    base.name = 'base';
    base.frustumCulled = false;
    room.add(base);
    const desk = buildDesk(ctx);
    const fit = () => fitLook(ctx.engine.cssW, ctx.engine.cssH);
    fit();
    ctx.bus.on('resize', fit);
    look.uFine.value = 1;
    toolingTextures(nextFrame).then((t) => leather.art(t));
    traceCaustic(nextFrame).then(({ data, w, h }) => {
      const half = new Uint16Array(data.length);
      for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
      const t = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
      t.minFilter = t.magFilter = LinearFilter;
      t.needsUpdate = true;
      look.tCaustic.value = t;
    });
    extend(ctx.base, { leather: (n) => leather.hide(n), dev: { leather } });
    return {
      update(dt, t) {
        updateLook(ctx, t);
        leather.update(dt);
      },
    };
  },
};
