import { USES } from '../../../shared/uses.js';

// Where the camera stands for a ballot. Every place is written like a touchable, for ctx.rig.focusOn: that keeps the picture sharp there and finds its
// own way round whatever is built in between. `clear` lets it look through the roof, which is glass by then but still solid for whoever flies.
const { atan2, sin, cos } = Math;
export const isTall = (ctx) => ctx.camera.aspect < 0.8;

/** Enter and Space belong to the globe now. On a phone nothing keeps the focus, so that no frame is drawn round the picture. */
export function toGlobe(ctx) {
  if (matchMedia('(pointer: coarse)').matches) document.activeElement?.blur?.();
  else ctx.engine.canvas.focus({ preventScroll: true });
}

/** Down through the roof onto the floor of the Dome. From door to door the globe is turned a little further, the way one leafs through a book. */
export function intoDome(ctx, id, { more = 0, dist = 6.4 } = {}) {
  const i = USES.findIndex((u) => u.id === id),
    [x, y, z] = ctx.dome.floor;
  return {
    at: [x, y + 0.55, z],
    r: 0.9,
    focus: { dist, az: (i < 0 ? 0 : (i - (USES.length - 1) / 2) * 0.055) + more, el: 0.55, clear: 5, front: 0.5 },
  };
}

/** The mouth of the hat: where a stub has to go, a hand's breadth above and before it. */
export function overHat(ctx) {
  const [x, y, z] = ctx.hat.at,
    [fx, , fz] = ctx.hat.front;
  return [x + fx * 0.3, y + 0.68, z + fz * 0.3];
}
export function atHat(ctx) {
  const [x, y, z] = ctx.hat.at,
    [fx, , fz] = ctx.hat.front;
  return {
    at: [x, y + 0.2, z],
    r: 0.5,
    focus: { dist: 2.7, az: atan2(fx, fz) - 0.24, el: 0.3, clear: 0.6, front: 0.3 },
  };
}

const spot = [0, 0, 0];
/** Close to one lamp on the rim, from outside, with its neighbours running away to both sides. A tall picture is taken from nearer: it shows fewer of them,
 *  and leaves the houses behind the camera. */
export function atLamp(ctx, number, dist = isTall(ctx) ? 1.3 : 2.1) {
  const [x, y, z] = ctx.dome.lampAt(number, spot) ?? spot,
    az = atan2(x - ctx.dome.at[0], z - ctx.dome.at[2]);
  return {
    at: [x + sin(az) * 0.05, y, z + cos(az) * 0.05],
    r: 0.12,
    focus: { dist, az: az + 0.2, el: 0.1, clear: 0.25, front: 0 },
  };
}
