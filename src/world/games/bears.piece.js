// Hidy and Howdy, the hosts of the winter of 1988, side by side at Olympic Way: a sister and a brother, white bears in cowboy hats.
//
//   ctx.bears.wave()                 both wave, first with the wrong paw
//   ctx.bears.dance()                a two-step, once round. Resolves when the hats are on again
//   ctx.bears.look(point | null)     where they look
//   ctx.bears.at                     where they are
//   ctx.bears.busy                   they are in the middle of something with a visitor
//
// They are built and moved in bears/: model.js and clothes.js, bear.js (one of them), duet.js (what they do together), place.js (where they stand).
import { extend } from '../../core/services.js';
import { Bear } from './bears/bear.js';
import { Duet } from './bears/duet.js';
import { GATE, away, build } from './bears/place.js';

export default {
  id: 'bears',
  anchor: 'bears',
  lod: [2.4, 10],
  static: build,
  setup(ctx, h) {
    const hidy = new Bear(ctx, 'hidy', { scale: 1.02, seed: 41 }),
      howdy = new Bear(ctx, 'howdy', { scale: 1.1, seed: 88 }),
      duet = new Duet(ctx, h, hidy, howdy),
      { at } = duet;
    h.api.duet = duet;
    extend(ctx.bears, {
      at,
      wave: () => duet.play('notice', duet.notice()),
      dance: () => duet.play('dance', duet.dance()),
      look: (p) => (duet.told = p ?? null),
      get busy() {
        return ['greet', 'together', 'dance', 'trick'].includes(duet.scene) && duet.act.busy;
      },
    });
    h.lamp({ at: [0, GATE.high - 0.12, GATE.z + 0.16], color: 'lantern', power: 0.62, radius: 0.85 });
    for (const s of [-1, 1]) h.solid({ type: 'cyl', at: [s * GATE.x, 0, GATE.z], r: 0.04, h0: 0, h1: GATE.high });
    h.solid({ type: 'box', at: [0, GATE.high - 0.2, GATE.z], size: [0.7, 0.24, 0.05] });
    h.solid({ type: 'box', at: [0.66, 0.07, -0.2], size: [0.3, 0.16, 0.18], h: -0.42 });

    // ---- say hi to one, and howdy to the other
    const touch = (b, i, o) =>
      ctx.touch.add({
        piece: 'bears',
        id: b.who,
        r: 0.2,
        order: 9 + i,
        at: [b.x, h.at.y + 0.3, b.z],
        focus: () => ({
          dist: duet.outing.on ? Math.min(1.35, 1.42 * Math.sqrt(Math.min(1, ctx.camera.aspect))) : 1.25, // before the lamp at the edge of the plaza
          az: duet.mid.h + (i ? -0.16 : 0.16),
          el: duet.outing.on ? 0.09 : 0.1,
          aim: [b.x, b.ground + 0.33 * b.scale, b.z],
          front: 0.1,
        }),
        act: () => void duet.greet(i),
        ...o,
      });
    const spots = [
      touch(hidy, 0, { name: 'Hidy', meaning: 'She is the sister, and her name comes from “hi”.' }),
      touch(howdy, 1, { name: 'Howdy', meaning: 'He is the brother, and his name comes from “how do you do”.' }),
    ];
    ctx.eggs.define('hidy-and-howdy', async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('hidy-and-howdy', 45);
      duet.met.clear();
      duet.outing.fetch();
      await ctx.rig.flyTo({ at: h.world([0, 0.37, 0]), dist: 1.95, az: h.at.h, el: 0.1, r: 0.55 });
      if ((await duet.greet(0)) && ctx.walk.leg === leg) await duet.greet(1);
      duet.outing.release();
      ctx.ceremony.end('hidy-and-howdy');
    });
    h.touch({
      id: 'bears-gate',
      name: 'A board that says Gone skating',
      meaning: 'Hidy and Howdy are over on the plaza, hand in hand.',
      at: [0, GATE.high - 0.4, GATE.z + 0.05],
      r: 0.14,
      order: 11,
      focus: { dist: 1.5, az: h.at.h, el: 0.08 },
      enabled: () => duet.outing.on,
      act() {
        ctx.audio.play('chime', { at, gain: 0.2 });
        ctx.say('They are over on the plaza. Follow the thumps.', { fresh: 4 });
      },
    });
    // the board leans against the bale (bears/place.js)
    const board = h.world([0.525, 0.08, -0.088]).toArray();
    let peek = 0;
    h.touch({
      id: 'bears-pins',
      name: 'A board full of pins',
      meaning: 'Hidy and Howdy trade pins with everybody who comes by, strangers first.',
      at: [0.525, 0.08, -0.088],
      r: 0.1,
      order: 12,
      focus: { dist: 0.78, az: h.at.h - 0.42, el: 0.34, clear: 0.7 },
      act() {
        ctx.audio.play('coin.land', { at: board, gain: 0.25, rate: 1.5, caption: 'A pin is pinned on' });
        ctx.vapour.puff({ at: board, count: 5, size: 0.007, spread: 0.09, color: 'goldLeaf', seconds: 0.9, opacity: 0.8 });
        if (duet.outing.on) return;
        duet.told = board;
        peek = 3;
        ctx.say('Two of mine for one of yours.', { who: 'howdy', seconds: 3, fresh: 3 });
      },
    });
    const gone = h.mesh('away', (k) => away(k, ctx), { at: [0, GATE.high - 0.36, GATE.z + 0.036], cast: false });
    gone.visible = false;
    return {
      update(dt) {
        duet.update(dt);
        if (peek > 0 && (peek -= dt) <= 0 && duet.told === board) duet.told = null;
        for (let i = 0; i < 2; i++) {
          const b = i ? howdy : hidy,
            t = spots[i].at;
          t[0] = b.x;
          t[1] = b.ground + (0.3 - 0.18 * b.lie) * b.scale;
          t[2] = b.z;
        }
        at[0] = (hidy.x + howdy.x) / 2;
        at[1] = hidy.ground + 0.3;
        at[2] = (hidy.z + howdy.z) / 2;
        gone.visible = duet.outing.on;
      },
      dispose: () => duet.dispose(),
    };
  },
};
