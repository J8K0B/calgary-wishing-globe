// The infield: an oval of rails, three chutes with the announcer over them, a grandstand of cold knees and warm blankets, a clown in his barrel.
import { groundOf } from './lib/parts.js';
import { peg } from './lib/bystanders.js';
import { BARREL, CLOWN, booth, chutes, fence, gateway, ink, stand, yard } from './rodeo.js';

export default {
  id: 'rodeo',
  anchor: 'rodeo',
  lod: [2.8, 11],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      I = ink(ctx);
    fence(k, ground);
    chutes(k, I, ground);
    booth(k, I, ground);
    stand(k, ground);
    gateway(k, I, ground);
    yard(k, ground);
    if (!k.d) peg(k, { at: [BARREL[0], ground(...BARREL), BARREL[1]], h: 0.4, ...CLOWN });
  },
  setup(ctx, h) {
    ink(ctx);
    return {};
  },
};
