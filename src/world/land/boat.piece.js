// A drift boat at the bank of the Bow, caught by the ice in December: bow a hand higher than the stern, one rail lower than the other. One oar is still in its lock,
// and the ice holds the blade. Somebody was here a minute ago: the cup beside the thermos steams. Tap it, and the oar knocks and the whole river answers.
import { Euler, Quaternion, Vector3 } from 'three';
import { WATER } from '../../core/layout.js';
import { compose } from '../../core/kit.js';
import { CUP, OAR, boat, oar, winter } from './bank/drift-boat.js';

const TILT = [-0.028, 0, 0.05],
  REST = [0, 0.016, 0];
/** The oar lies from the hand to the ice: its own +z points there, its blade stands on edge. */
const AIM = (() => {
  const a = new Vector3(...OAR.foot),
    d = a
      .clone()
      .sub(new Vector3(...OAR.hand))
      .normalize();
  return new Quaternion().setFromEuler(new Euler(-Math.asin(d.y), Math.atan2(d.x, d.z), 0.5, 'YXZ'));
})();
const LONG = new Vector3(...OAR.foot).distanceTo(new Vector3(...OAR.hand)) + 0.05;

export default {
  id: 'boat',
  anchor: 'boat',
  lod: [2.1, 10],
  y: WATER,
  static(k, ctx) {
    k.at(REST, TILT, () => {
      boat(k, ctx);
      if (k.d < 2) k.at(OAR.hand, AIM, () => oar(k, LONG)); // from near by it is a mesh of its own
    });
    winter(k);
  },
  setup(ctx, h) {
    const tilt = compose(REST, TILT),
      foot = new Vector3(...OAR.foot).applyMatrix4(tilt),
      q0 = new Quaternion().setFromEuler(new Euler(...TILT)).multiply(AIM),
      blade = h.mesh('oar', (k) => k.at([0, 0, 0.05 - LONG], () => oar(k, LONG)), { at: foot.toArray() }), // it turns about the place where the ice holds it
      lift = new Quaternion(),
      across = new Vector3(1, 0, 0),
      cup = h.world(new Vector3(...CUP).applyMatrix4(tilt).toArray()).toArray(),
      lock = h.world(new Vector3(...OAR.lock).applyMatrix4(tilt).toArray()).toArray(),
      at = h.world([0, 0.05, 0]).toArray();
    blade.quaternion.copy(q0);
    blade.visible = false;
    const steam = ctx.vapour.plume({ at: cup, rise: 0.3, size: 0.022, rate: 0, color: 'canvas', opacity: 0.5, spread: 0.12, area: 0.005 });
    h.solid({ type: 'box', at: [0, 0.02, -0.02], size: [0.34, 0.2, 0.86] });
    h.solid({ type: 'box', at: [0, 0.14, 0.46], size: [0.1, 0.22, 0.2] });
    let y = 0,
      v = 0,
      warm = false,
      creak = 70 + Math.random() * 60;
    h.touch({
      id: 'boat',
      name: 'The drift boat',
      meaning:
        'It waits for the ice to go out. Its name is a thank-you to the truck that broke down near Banff in 1925 with 45,000 young trout on board.',
      at: [0, 0.09, 0],
      r: 0.34,
      order: 45,
      focus: { dist: 1.75, az: h.at.h - 2.12, el: 0.36 },
      act() {
        v = ctx.calm ? 0.35 : 0.75;
        ctx.audio.play('creak', { at, gain: 0.4 });
        ctx.audio.play('ice.knock', { at: lock, gain: 0.8, delay: 0.22 });
        ctx.river.sing(h.at.x, h.at.z, 0.8);
        ctx.vapour.puff({ at: cup, count: 5, size: 0.02, spread: 0.06, color: 'canvas', seconds: 1.6, opacity: 0.45 });
      },
    });
    return {
      update(dt) {
        const near = h.shown === 2;
        blade.visible = near;
        if (near !== warm) steam.set({ rate: (warm = near) ? 0.8 : 0 });
        if (!near) return;
        if (y > 0 || v > 0) {
          // the handle is flung up and falls back into the lock, lower every time
          v -= 5.2 * dt;
          y += v * dt;
          if (y <= 0) {
            y = 0;
            v = v < -0.16 ? -0.42 * v : 0;
          }
          blade.quaternion.copy(q0).multiply(lift.setFromAxisAngle(across, y));
        }
        if ((creak -= dt) < 0) {
          creak = 80 + Math.random() * 90;
          ctx.audio.play('creak', { at, gain: 0.12, rate: 0.8, caption: '' });
        }
      },
      dispose() {
        steam.stop();
      },
    };
  },
};
