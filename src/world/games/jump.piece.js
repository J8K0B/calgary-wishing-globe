// The ski jump over the plaza. Jumpers come and go; on the deck beside the run somebody in thick glasses waits for his turn.
import { BOARD, JUDGES, boardInk, build } from './jump/build.js';
import { Hill } from './jump/show.js';
import { vantage } from './lib/vantage.js';

export default {
  id: 'jump',
  anchor: 'jump',
  lod: [2.8, 11],
  static: build,
  setup(ctx, h) {
    boardInk(ctx);
    const hill = new Hill(ctx, h),
      { eagle } = hill,
      { audio, rig } = ctx;
    h.api.hill = hill;
    h.lamp({ at: [-0.3, 0.1, 1.9], color: 'window', power: 0.5, radius: 0.9 });
    h.solid({ type: 'box', at: [0, 1.28, -1.03], size: [0.52, 0.34, 0.46] });
    h.solid({ type: 'box', at: [JUDGES.x, -0.25, JUDGES.z0 + 0.25], size: [0.18, 0.7, 0.66] });
    h.solid({ type: 'box', at: [BOARD.x, -0.8, BOARD.z], size: [BOARD.w, 0.5, 0.06], h: BOARD.h });

    const him = h.touch({
      id: 'eagle',
      name: 'The jumper with the thick glasses',
      meaning: 'He is next, as soon as he can see something.',
      at: [eagle.x, eagle.y + 0.25, eagle.z],
      r: 0.17,
      order: 33,
      enabled: () => eagle.on && !eagle.away,
      focus: { dist: 1.3, az: h.at.h - 0.62, el: 0.14, front: 0.15 },
      act() {
        if (eagle.busy) return;
        if (eagle.y < 0) return void (hill.joy = Math.max(hill.joy, 3));
        along = ctx.view.inside && rig.distanceTo(him.at) < 3.4;
        void eagle.go();
      },
    });
    // whoever stands beside him goes ahead to the foot of the hill, sees him come, and is there to shake his hand. Unless they would rather look at something else
    let along = false;
    const watch = (at, dist, az, el, seconds) =>
      rig.focusOn(vantage(ctx, { at: h.world(at).toArray(), dist, az: h.at.h + az, el, who: (out) => out.set(...eagle.at(0.26)) }), {
        seconds,
      });
    hill.onStart = async () => {
      if (along) along = (await watch([0.04, -0.62, 1.62], 2.5, -0.15, 0.33, 3.1)) !== false;
    };
    hill.onLanding = (at) => ctx.discover('the-eagle', { at });
    hill.onStand = () => {
      if (along) void watch([0.03, eagle.y + 0.19, 2.56], 1.3, -0.46, 0.44, 2.4);
      along = false;
    };
    h.touch({
      id: 'jump-judges',
      name: 'The judges',
      meaning: 'There are five of them, and each has a card.',
      at: [JUDGES.x, hill.ground(JUDGES.x, JUDGES.z0) + 0.27, JUDGES.z0 + 0.25],
      r: 0.24,
      order: 34,
      // a narrow screen stands farther back, where two spruces are: there it looks more from the front, past them
      focus: () => (ctx.camera.aspect < 0.8 ? { dist: 1.2, az: h.at.h - 0.66, el: 0.24 } : { dist: 1.45, az: h.at.h - 1.05, el: 0.2 }),
      act() {
        hill.lift = 0;
        hill.cards(2.6);
        audio.play('paper', { at: h.world([JUDGES.x, 0, JUDGES.z0]).toArray(), gain: 0.3 });
      },
    });
    const murmur = audio.loop('crowd.murmur', { at: h.world([0, 0.1, 1.9]).toArray(), gain: 0.14 });
    ctx.eggs.define('the-eagle', async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('the-eagle', 50);
      if (!eagle.busy) hill.waiting();
      await rig.focusOn(him);
      if (ctx.walk.leg === leg && !eagle.busy) {
        along = true;
        await eagle.go();
      }
      ctx.ceremony.end('the-eagle');
    });
    return {
      update(dt, t) {
        hill.update(dt, t);
        const p = eagle.at(0.24);
        him.at[0] = p[0];
        him.at[1] = p[1];
        him.at[2] = p[2];
      },
      dispose() {
        murmur?.stop();
        hill.dispose();
      },
    };
  },
};
