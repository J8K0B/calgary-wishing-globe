import { flags } from './flags.js';
import { Casters } from './casters.js';

// Joins the picture to the rest of the world: what engine and lens cannot know by themselves.
export default {
  id: 'image',
  order: 1,
  init(ctx) {
    const { engine } = ctx;
    engine.post.bend = (u, v) => ctx.glass?.bend?.(u, v) ?? null; // depth of field looks through the glass the way the glass bends the picture
    engine.reach = (out) => ctx.glass?.reach?.(out) ?? null; // and the picture of the world inside holds what the glass will show
    engine.casters = new Casters(ctx);
    const given = new Set(); // what could not be built in its finest detail keeps its simpler shape: one bad piece never stops the rest
    /** Build one more thing in its finest detail, here on the page: all of them without a workshop, with it only what it had to refuse. */
    engine.meanwhile = () => {
      const { stage, camera, rigs, works } = ctx,
        far = (h) => h.sphere.center.distanceToSquared(camera.position);
      const next = stage
          .pending()
          .filter((h) => !given.has(h) && !works?.taken.has(h))
          .sort((a, b) => far(a) - far(b))[0],
        rig = next ? null : [...(rigs || [])].find((r) => r.pending && !given.has(r) && !works?.taken.has(r));
      try {
        if (next) {
          stage.detail(next, 2);
          next.shown = null;
        } else rig?.finish();
      } catch (e) {
        given.add(next || rig);
        console.error(`[detail] "${next?.id || rig?.name}" stays simple`, e);
      }
      return !!(next || rig);
    };
    if (flags.debug) import('./debug.js').then((m) => m.install(ctx)).catch((e) => console.error('[debug]', e));
  },
};
