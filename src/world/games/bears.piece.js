// Hidy and Howdy, the hosts of the winter of 1988, side by side at Olympic Way.
import { Vector3 } from 'three';
import { Bear } from './bears/bear.js';

export default {
  id: 'bears',
  anchor: 'bears',
  setup(ctx, h) {
    const two = ['hidy', 'howdy'].map((who, i) => {
      const b = new Bear(ctx, who, { scale: i ? 1.1 : 1.02, seed: 40 + i });
      const p = h.world([i ? 0.2 : -0.2, 0, 0]);
      b.put(p.x, p.z, h.at.h);
      return b;
    });
    h.api.two = two;
    const cam = new Vector3();
    return {
      update(dt) {
        cam.copy(ctx.camera.position);
        for (const b of two) {
          b.near = cam.distanceTo(b.root.position);
          b.gaze(b.near < 6 ? cam : null);
          b.update(dt);
        }
      },
      dispose() {
        for (const b of two) b.dispose();
      },
    };
  },
};
