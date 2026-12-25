import { Vector3 } from 'three';

// A place from which one watches something happen. The camera comes to rest there, and the lens stays on those it is about, also while they run past.
//
//   await ctx.rig.focusOn(vantage(ctx, { at: [x, y, z], dist, az, el, who: (out) => out.set(...) }), { seconds })
//
// On a narrow screen the camera stands farther back than `dist`. room: but no farther than this, because a tree stands there.
const forward = new Vector3(),
  aim = new Vector3(),
  them = new Vector3();

export const vantage = (ctx, { at, who, dist, room = Infinity, ...pose }) => ({
  at,
  r: 0.12,
  focus: {
    ...pose,
    get dist() {
      return Math.min(dist, room * Math.sqrt(Math.min(1, ctx.camera.aspect)));
    },
    /** How far before the middle of the picture they are. */
    get front() {
      ctx.camera.getWorldDirection(forward);
      return aim.copy(ctx.view.target).sub(who(them)).dot(forward);
    },
  },
});
