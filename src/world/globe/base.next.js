import { Mesh } from 'three';
import { extend } from '../../core/services.js';
import { nextFrame } from '../../core/context.js';
import { look, updateLook, fitLook, traceCaustic } from './base/shade.js';
import { DataTexture, RGBAFormat, HalfFloatType, DataUtils, LinearFilter } from 'three';
import { buildBase } from './base/shape.js';
import { leatherMaterial } from './base/leather.js';
import { toolingTextures } from './base/tooling.js';
import { buildDesk } from './base/desk.js';
import { RoomKit } from './base/roomkit.js';
import { stuffMaterial, madeOf } from './base/stuff.js';
import { buildBuckle, buildEngraving } from './base/buckle.js';
import { buildBull, wakingBull } from './base/bull.js';
import { buildKey, concho } from './base/key.js';
import { buildGifts, gifts } from './base/gifts.js';

export default {
  init(ctx) {
    const { room } = ctx,
      leather = leatherMaterial(ctx),
      base = new Mesh(buildBase(), leather.mat);
    base.name = 'base';
    base.frustumCulled = false;
    room.add(base);
    const metal = stuffMaterial(ctx, { name: 'buckle', moving: true }),
      k = new RoomKit({ detail: 2, name: 'buckle' });
    buildBuckle(k);
    const a = k.triangles;
    buildBull(k);
    const b = k.triangles;
    concho(k);
    buildGifts(k);
    const buckle = new Mesh(k.build(), metal);
    buckle.name = 'buckle';
    buckle.frustumCulled = false;
    madeOf(metal, buckle);
    room.add(buckle);
    const key = buildKey(ctx, metal),
      text = buildEngraving(ctx),
      bull = wakingBull(ctx, () => {}),
      given = gifts(ctx);
    console.info(
      'base',
      base.geometry.index.count / 3,
      'buckle',
      a,
      'bull',
      b - a,
      'concho',
      k.triangles - b,
      'key',
      key.key.geometry.index.count / 3,
    );
    text.name(new URLSearchParams(location.search).get('who') || 'Riley');
    ctx.bus.on('ready', () => text.repaint());
    document.fonts.ready.then(() => text.repaint());
    const desk = buildDesk(ctx);
    const fit = () => fitLook(ctx.engine.cssW, ctx.engine.cssH);
    fit();
    ctx.bus.on('resize', fit);
    look.uFine.value = 1;
    text.chase(nextFrame).then(() =>
      toolingTextures(nextFrame).then((t) => {
        leather.art(t);
        ctx.base.dev.done = true;
      }),
    );
    traceCaustic(nextFrame).then(({ data, w, h }) => {
      const half = new Uint16Array(data.length);
      for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
      const t = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
      t.minFilter = t.magFilter = LinearFilter;
      t.needsUpdate = true;
      look.tCaustic.value = t;
    });
    extend(ctx.base, {
      leather: (n) => leather.hide(n),
      wake: () => bull.wake(),
      wind: () => key.wind(),
      dev: { leather, text, bull, key, given },
    });
    return {
      update(dt, t) {
        updateLook(ctx, t);
        leather.update(dt);
        text.update(dt);
        bull.update(dt);
        key.update(dt);
      },
    };
  },
};
