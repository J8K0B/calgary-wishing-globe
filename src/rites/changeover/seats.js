import { isTall } from '../vote/views.js';

// Where the camera sits at midnight. A tall picture shows less from left to right, so it looks at the wheel from nearer to it, and over the hat from farther away.
//   wide    the Dome from the river, with the Tower behind it and the wheel on the left
//   hat     into the great white hat
//   count   the wheel, with its numbers, and the Dome
//   sky     low before the Dome, looking up: the roof is the edge of the picture, and the rest of it belongs to the fireworks
//   toss    from the bank, with the hat before the Dome: the ballots wind up round it
//   far     after the gold one, over the Dome to the Rockies
//   coyote  down at the mailbox, with the lit Dome behind him
// A seat is what ctx.rig.flyTo takes, or a touchable for ctx.rig.focusOn if it matters what is sharp.
export function seat(name, ctx) {
  const tall = isTall(ctx);
  switch (name) {
    case 'wide':
      return { at: [0, -1.5, 0], dist: tall ? 9.2 : 9, az: -0.12, el: 0.17 };
    case 'count': // sharp on the wheel: on a phone it is the middle of the picture, with the end of the Dome beside it
      return {
        at: tall ? [-6.05, -1.2, -1.2] : [-2.7, -0.9, -1],
        r: 0.6,
        focus: { dist: tall ? 5.4 : 9.2, az: tall ? 0.28 : 0.03, el: 0.06, clear: 0.4, front: 0 },
      };
    case 'sky':
      return { at: [0, tall ? 1.5 : 2.4, -1], dist: 9.8, az: -0.05, el: tall ? -0.03 : -0.12 };
    case 'toss': // sharp where the golden one is going to hang, well before the middle of the picture
      return { at: [-0.1, tall ? -0.5 : -0.8, 1.2], r: 0.6, focus: { dist: 7.9, az: 0.02, el: -0.02, clear: 0.4, front: 2.2 } };
    case 'coyote': {
      const { coyote } = ctx;
      if (!coyote.visible) return seat('far', ctx);
      const [x, y, z] = coyote.touch?.at ?? coyote.at;
      return { at: [x - (tall ? 0 : 0.1), y, z], r: 0.25, focus: { dist: tall ? 1.05 : 1.2, az: 0.03, el: 0.1, clear: 0.25, front: 0 } };
    }
    case 'far':
      return { at: [0, tall ? 1.6 : 1.3, -2], dist: 10.4, az: -0.02, el: 0 };
  }
}
