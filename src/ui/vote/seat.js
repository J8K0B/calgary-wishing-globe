import { intoDome } from '../../rites/vote/views.js';

// While a slip about the twelve choices lies open, the camera sits in the Dome, and the Dome becomes whatever the slip is talking of. When it is closed,
// everything goes back to where it was.
//
//   const seat = createSeat(ctx)
//   await seat.look(id, { idea, seconds })     true once it stands, unless something else has been asked for meanwhile
//   seat.leave({ stay })                       stay: somebody else has plans for the camera and the Dome
const FOREVER = { seconds: Infinity, quick: true };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function createSeat(ctx) {
  let from = null, // where the visitor was
    mine = 0, //      the last time we took the camera (rig.taken)
    turn = 0;
  /** Into the Dome, unless the visitor has turned the globe by hand since we last did and can still see the floor. */
  function sit(id, seconds) {
    const { rig, view: v } = ctx;
    if (!from) {
      const p = rig.pilot?.pose?.();
      from = { inside: v.inside, pose: p && { at: p.T.toArray(), dist: p.d, az: p.az, el: p.el } };
    } else if (rig.taken === mine) {
      if (ctx.calm) return; // the picture stays where it is, only the Dome changes
    } else {
      const p = rig.project(ctx.dome.floor);
      if (v.inside && p.visible && p.dist < 13) return;
    }
    rig.focusOn(intoDome(ctx, id), { seconds });
    mine = rig.taken;
  }
  return {
    async look(id, { idea = '', seconds = 1.3 } = {}) {
      const now = ++turn;
      sit(id, seconds);
      await Promise.race([ctx.dome.show(id, { ...FOREVER, idea }), wait(2600)]);
      return now === turn && !!from;
    },
    /** Other words for the idea on the board, the camera stays. */
    write: (idea) => ctx.dome.show('own', { ...FOREVER, idea }),
    leave({ stay = false } = {}) {
      const was = from;
      from = null;
      turn++;
      if (stay || !was) return;
      ctx.dome.rest();
      const { rig } = ctx;
      if (rig.taken !== mine || ctx.walk.playing || ctx.ceremony.busy) return;
      if (was.inside && was.pose) rig.flyTo({ ...was.pose, seconds: 1.8 });
      else rig.home({ seconds: 2.2 });
    },
  };
}
