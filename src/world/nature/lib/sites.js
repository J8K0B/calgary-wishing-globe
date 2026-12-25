import { GROUND_R } from '../../../core/layout.js';
import { smoothstep } from '../../../core/random.js';
import { landHeight } from '../../land/heightfield.js';

/** The land as it is drawn. Where the mountains meet the snow field both meshes dip a little below `heightAt` so that they cross cleanly; roots have to follow. */
export function footing(terrain, x, z) {
  const m = terrain.peaksAt(x, z) - landHeight(x, z),
    field = 0.16 * smoothstep(0.02, 0.5, m) * smoothstep(0.05, 0.6, GROUND_R - Math.hypot(x, z)),
    flank = 0.07 * (1 - smoothstep(-0.02, 0.22, m));
  return terrain.heightAt(x, z) - Math.min(field, flank);
}
