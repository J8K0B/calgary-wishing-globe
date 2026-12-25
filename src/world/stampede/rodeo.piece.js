// The infield: an oval of rails, three chutes with the announcer over them, a grandstand of cold knees and warm blankets, a clown in his barrel.
// This is what stands still. Whoever moves there is in rodeo.system.js; from the desk they are pegs in this mesh.
import { groundOf } from './lib/parts.js';
import { peg } from './lib/bystanders.js';
import { BOOTH, CHUTE, POLES, STAND, booth, chutes, edge, fence, gateway, ink, stand, yard } from './rodeo.js';
import { PEOPLE, floorOf } from './rodeo-people.js';

export default {
  id: 'rodeo',
  anchor: 'rodeo',
  lod: [2.8, 11],
  static(k, ctx, h) {
    const ground = groundOf(ctx, h),
      I = ink(ctx);
    fence(k, ground);
    chutes(k, I, ground, { gate: !k.d });
    booth(k, I, ground);
    stand(k, ground);
    gateway(k, I, ground);
    yard(k, ground);
    if (!k.d)
      PEOPLE.forEach((p, i) => {
        if (p.id === 'rider' || (p.crowd && i % 2)) return;
        peg(k, { at: [p.at[0], floorOf(p, ground), p.at[1]], h: p.h, move: p.sits ? 'sit' : 'stand', o: { h: p.sits }, ...p.look });
      });
  },
  setup(ctx, h) {
    ink(ctx);
    const ground = groundOf(ctx, h);
    // two lamps on poles for the evening, and the lantern of the announcer
    for (const t of POLES) {
      const [x, z] = edge(t, -0.05);
      h.lamp({ at: [x, ground(x, z) + 0.8, z], color: 'lantern', power: 1.5, radius: 2 });
    }
    h.lamp({ at: [-0.2, BOOTH.floor + 0.3, BOOTH.z + 0.12], color: 'lantern', power: 0.5, radius: 0.9 });
    // what nobody can walk or fly through
    h.solid({ type: 'box', at: [0, 0.47, BOOTH.z], size: [BOOTH.w, 0.96, BOOTH.d], h: 0 });
    h.solid({ type: 'box', at: [0, 0.15, (CHUTE.z + CHUTE.back) / 2], size: [CHUTE.wide * 3, 0.34, CHUTE.z - CHUTE.back], h: 0 });
    h.solid({ type: 'box', at: [STAND.x - STAND.step * 1.5, 0.2, STAND.z], size: [STAND.step * 3, 0.42, STAND.long], h: 0 });
    return {};
  },
};
