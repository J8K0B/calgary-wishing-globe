import { Mesh, SphereGeometry, ShaderMaterial, FrontSide, Vector2, Vector3, Vector4 } from 'three';
import { R } from '../../core/layout.js';
import { smoothstep } from '../../core/random.js';
import { extend } from '../../core/services.js';
import { roomUniforms, updateRoom } from './roomlight.js';
import { Lens } from './glass/lens.js';
import { VERT, FRAG } from './glass/shader.js';
import { Ice } from './glass/ice.js';
import { Wet } from './glass/wet.js';
import { Breath } from './glass/breath.js';
import { Cracks } from './glass/cracks.js';
import { Bubble } from './glass/bubble.js';
import { Skin } from './glass/skin.js';

// The glass of the globe, seen from outside: a thick ball of water that bends the interior image and mirrors the room.
// engine.glassUniforms.tInterior receives the interior image each frame.
export default {
  id: 'glass',
  order: 5,
  room: true,
  init(ctx) {
    const { engine, camera } = ctx;
    const uniforms = {
      tInterior: { value: null },
      uFrame: engine.framing.u,
      uKeep: engine.framing.keep,
      uTime: ctx.u.uTime,
      uDist: { value: 46 },
      uBend: { value: 1 },
      uVeil: { value: 1 },
      uNear: { value: 0 },
      uPx: { value: 0.001 },
      uSoft: { value: 0.03 },
      uDetail: { value: 0 },
      uFocal: { value: 10 },
      uFrost: { value: new Vector4(0, 0, 0, 0) },
      uCreep: { value: new Vector4(0, 0, 1, 0) },
      uRinging: { value: 0 },
      ...roomUniforms,
    };
    const wet = new Wet(ctx.renderer),
      ice = new Ice(ctx, uniforms, wet);
    const cracks = new Cracks(ctx),
      bubble = new Bubble(ctx);
    Object.assign(uniforms, {
      tFilm: wet.film,
      tDrops: wet.drops,
      uWetFrame: wet.frame,
      uWet: { value: new Vector2(0, 0) },
      uDown: { value: wet.down },
      tCrack: cracks.map,
      uCrackFrame: cracks.frame,
      uCrack: cracks.u,
      uRing: cracks.rings,
      uBubble: bubble.u,
      uBubbleLook: bubble.look,
    });
    const mat = new ShaderMaterial({
      name: 'glass',
      uniforms,
      side: FrontSide,
      transparent: true,
      vertexShader: VERT,
      fragmentShader: FRAG,
    });
    const mesh = new Mesh(new SphereGeometry(R, 64, 28, 0, Math.PI * 2, 0, Math.acos(-0.45)), mat); // it ends inside the collar: a whole ball would stick out under the board
    mesh.name = 'glass';
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    ctx.room.add(mesh);
    engine.glassUniforms = uniforms;

    const lens = new Lens(camera),
      breath = new Breath(ctx, wet, lens);
    // Follows whatever camera is about to draw, the postcard's too.
    const aim = () => {
      const d = camera.position.length();
      uniforms.uDist.value = d;
      uniforms.uPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / engine.H;
      lens.amount = uniforms.uBend.value = smoothstep(R + 0.15, R + 5.5, d);
      uniforms.uVeil.value = smoothstep(R + 0.1, R + 2, d);
      uniforms.uNear.value = d - R < Math.max(1.3, camera.near * 2.5) ? 1 : 0;
      uniforms.uFocal.value = ctx.view.focus;
      uniforms.uSoft.value = 0.03 * smoothstep(12, 40, d);
      uniforms.uDetail.value = 1 - smoothstep(17, 26, d);
    };
    mesh.onBeforeRender = aim;

    extend(ctx.glass, {
      mesh,
      uniforms,
      lens,
      ice,
      wet,
      bend: (u, v) => {
        aim();
        return lens.bend(u, v);
      },
      /** The inverse of bend: where on the screen the glass shows a point of the interior image. */
      unbend: (u, v) => {
        aim();
        return lens.unbend(u, v);
      },
      point: (u, v) => lens.point(u, v),
      /** What part of the interior image the glass shows in this window, or null when all of it lies in the window. */
      reach: (out) => {
        aim();
        return lens.reach(out);
      },
      get frost() {
        return ice.amount;
      },
      set frost(v) {
        ice.set(v);
      },
      melt: (seconds) => ice.melt(seconds),
      creep: (amount, o) => ice.creep(amount, o),
      breathe: (u, v, amount, radius) => breath.breathe(u, v, amount, radius),
      wipe: (u, v, u2, v2, width) => breath.wipe(u, v, u2, v2, width),
      fogAt: (u, v) => breath.fogAt(u, v),
      knock: (u, v) => cracks.knock(u, v),
      /** True from the third knock in a row: a double tap now is two more knocks, not a wish to come nearer. */
      get knocking() {
        return cracks.knocking;
      },
      bubble: bubble.at,
      cracks,
    });
    ctx.eggs.define('breath', () => breath.show());
    ctx.eggs.define('kintsugi', () => {
      cracks.kept = null;
      return cracks.break(
        camera.position
          .clone()
          .normalize()
          .add(new Vector3(0.12, 0.16, 0))
          .normalize(),
      );
    });
    const skin = new Skin(ctx, uniforms);
    // Slipping through the glass sends a ring over the picture (drawn by the post chain).
    let slip = -1;
    const off = [
      ctx.bus.on('crossing', () => {
        if (!ctx.calm) slip = 0;
      }),
      ctx.bus.on('context:restored', () => {
        ice.restore();
        cracks.restore();
        wet.restore();
      }),
    ];
    let last = performance.now();
    return {
      update(dt) {
        // Ice and water keep real time even while the machine is busy building the world and frames are long.
        const now = performance.now(),
          real = ctx.flags.still ? dt : Math.max(dt, Math.min(0.25, (now - last) / 1000));
        last = now;
        updateRoom(ctx);
        aim();
        ice.update(real);
        bubble.update(dt);
        cracks.update(dt);
        breath.update(real);
        uniforms.uRinging.value = cracks.rings.value[0].w >= 0 || cracks.rings.value[1].w >= 0 ? 1 : 0;
        if (wet.on) {
          wet.down.copy(ctx.gravity);
          wet.update(real);
          if (wet.idle > 1.5 && ice.left <= 0) wet.close();
        }
        skin.update(ice.creepNow > 0 && !!ice.map.rt);
        if (slip >= 0) {
          slip += real / 1.25;
          const r = engine.post.look.ripple;
          r.x = r.y = 0.5;
          r.amount = slip < 1 ? slip : 0;
          if (slip >= 1) slip = -1;
        }
        uniforms.uWet.value.set(wet.on ? 1 : 0, wet.wipe0 && ice.left > 0 ? 1 : 0);
      },
      dispose() {
        ice.dispose();
        wet.dispose();
        breath.dispose();
        cracks.dispose();
        bubble.dispose();
        skin.dispose();
        for (const f of off) f?.();
        mat.dispose();
        mesh.geometry.dispose();
        mesh.removeFromParent();
      },
    };
  },
};
