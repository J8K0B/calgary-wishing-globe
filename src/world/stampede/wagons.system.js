import { extend } from '../../core/services.js';
import { GROUND } from '../../core/layout.js';
import { damp, smoothstep } from '../../core/random.js';
import { TEAMS, slate } from './barns.js';
import { FINISH, Race, SET } from './wagons-race.js';
import { Show } from './wagons-show.js';
import { ride } from './wagons-ride.js';

// The half-mile. Three chuckwagons wait before the barns, twelve horses in harness and three under the saddle. Whoever squeezes the klaxon sends them round their barrels and once
// round the Dome, on the road that is there for it, and a different one wins every time (wagons-race.js: the course, wagons-show.js: what one sees, wagons-ride.js: from where).
//
//   ctx.wagons.race()      resolves when the first of them has crossed the line        .racing     from the klaxon until they stand in line again
//   ctx.wagons.lead        { x, y, z } of whoever is in front, or null                 .order      the numbers of the teams (barns.js, TEAMS) as they wait
// On the bus: race { on }, for everybody who walks on that road.
const { min, sin, PI } = Math,
  READY = 2.6; // seconds from the klaxon to the start: heads go up, hands go to the stoves, and whoever watches gets there in time

export default {
  id: 'wagons',
  order: 44,
  init(ctx) {
    const { bus, audio, touch, memory } = ctx,
      kept = memory.get('wagons'),
      race = new Race(Array.isArray(kept) && [0, 1, 2].every((n) => kept.includes(n)) ? kept.slice(0, 3) : [0, 1, 2]),
      show = new Show(ctx, race),
      lead = { x: 0, y: GROUND, z: 0 };
    let ready = 0, //      counts down from the klaxon to the start
      won = false,
      settle = null,
      asked = null,
      hooves = null,
      wheels = null,
      loud = 0,
      watching = false;
    const results = () => ctx.ink.regions.has('barns:slate') && ctx.ink.paint('barns:slate', slate(told() ? race.order : null)),
      told = () => !!kept || race.ran === true;

    /** The klaxon. Whoever is still on the road has time to step aside. */
    function sound() {
      show.squeeze = 1;
      show.bow = 1;
      ready = READY;
      won = false;
      audio.play('klaxon', { at: show.hornAt, gain: 1, caption: 'A klaxon: a-oo-gah' });
      audio.play('horse.nicker', { at: show.wagons[1].at.toArray(), gain: 0.5, delay: 0.7 });
      audio.prepare('crowd.cheer', 'gallop', 'wagon');
      bus.emit('race', { on: true });
      return (asked = new Promise((r) => (settle = r)));
    }
    async function start({ watch = true } = {}) {
      if (race.phase !== 'wait' || ready > 0) {
        // they are at it already
        if (watch && !watching && race.t < FINISH - 3) follow();
        return asked;
      }
      if (!show.settled) {
        show.squeeze = 1;
        audio.play('klaxon', { at: show.hornAt, gain: 0.5, rate: 0.82, caption: 'The klaxon, a little out of breath' });
        ctx.say?.('One minute. The horses are still telling each other about it.', { seconds: 5 });
        return null;
      }
      const done = sound();
      if (watch) follow();
      return done;
    }
    /** The camera offers to come along. It does not insist. */
    async function follow() {
      if ((!ctx.view.inside && !ctx.entered) || ctx.ceremony.busy) return; // everybody is looking at something else already
      const { leg } = ctx.walk;
      watching = true;
      const whole = await ride(ctx, race, () => ready);
      watching = false;
      if (!whole || leg !== ctx.walk.leg) return;
      const mine = ctx.rig.taken;
      await new Promise((r) => setTimeout(r, 2600));
      if (ctx.rig.taken === mine) ctx.rig.homeIf(mine);
    }
    function finish() {
      won = true;
      const w = TEAMS[race.winner];
      ctx.say?.(w.wins, { seconds: 7 });
      ctx.marquee.say?.([w.name, 'BY A NOSE'], 16);
      audio.play('crowd.cheer', { at: [-4.9, GROUND + 0.5, 1.2], gain: 0.9, caption: 'People cheer' });
      audio.play('applause', { at: [-5.6, GROUND + 0.4, 2.2], gain: 0.5, delay: 0.5 });
      ctx.discover?.('half-mile');
      settle?.(w.id);
      settle = null;
    }

    // ---- what one can touch
    const horn = touch.add({
      id: 'klaxon',
      name: 'The klaxon',
      meaning: 'One squeeze, and three wagons race once round the Dome.',
      at: show.hornAt,
      r: 0.16,
      order: 44,
      focus: { aim: [show.hornAt[0] - 0.08, show.hornAt[1], show.hornAt[2]], dist: 0.72, az: -0.3, el: 0.14 }, // past the horse that waits beside it
      act: () => start(),
    });
    const carts = TEAMS.map((t, i) =>
      touch.add({
        id: `wagon-${t.id}`,
        name: t.say,
        meaning: t.about,
        at: [0, 0, 0],
        r: 0.24,
        order: 45 + i * 0.1,
        focus: { dist: 1.75, az: 0.75, el: 0.17 },
        act: () => start(),
      }),
    );
    // while they stand, nobody can walk or fly through them
    const solids = TEAMS.flatMap(() => [0, 1].map(() => ({ type: 'cyl', at: [0, 0, 0], r: 0.2, h0: 0, h1: 0.42, moves: true })));
    let free = null;
    function stand(on) {
      if (free) for (const f of free) f();
      free = null;
      if (!on) return;
      const p = { x: 0, z: 0 };
      race.teams.forEach((o, i) =>
        [0.5, 1.2].forEach((d, j) => {
          const s = solids[i * 2 + j];
          o.track.behind(o.q, d, p);
          s.at[0] = p.x;
          s.at[1] = ctx.terrain.heightAt(p.x, p.z);
          s.at[2] = p.z;
          s.r = j ? 0.24 : 0.28;
        }),
      );
      free = solids.map((s) => ctx.colliders.add(s));
    }
    stand(true);

    extend(ctx.wagons, {
      get racing() {
        return race.phase !== 'wait' || ready > 0;
      },
      get lead() {
        return race.phase === 'wait' ? null : lead;
      },
      get order() {
        return race.order;
      },
      race: (o) => start(o),
    });
    ctx.eggs.define('half-mile', () => start());
    const off = [bus.on('world:built', results)];

    return {
      race,
      show,
      start,
      /** Whether there has been a race whose order means something. */
      get told() {
        return told();
      },
      /** The iron horse on the roof goes round. */
      spin() {
        show.vane.v += show.vane.v < 0 ? -9 : 9;
      },
      update(dt, t) {
        if (ready > 0 && (ready -= dt) <= 0) {
          ready = 0;
          stand(false);
          race.begin();
          show.home = 99;
        }
        const was = race.phase;
        race.step(dt);
        if (race.phase === 'race' || race.phase === 'cool') {
          show.bow = race.t < SET ? 1 : 0;
          if (!won && race.t >= FINISH) finish();
        } else if (was !== 'wait') {
          // home again, in the order in which they came in
          race.ran = true;
          memory.set('wagons', [...race.order]);
          show.rest();
          stand(true);
          results();
          bus.emit('race', { on: false });
        }
        show.update(dt, t);
        const { at } = show.herd[race.leader.i * 5];
        lead.x = at.x;
        lead.y = at.y + 0.3;
        lead.z = at.z;
        for (let i = 0; i < 3; i++) {
          const w = show.wagons[i],
            c = carts[i];
          c.at[0] = w.at.x;
          c.at[1] = w.at.y + 0.24;
          c.at[2] = w.at.z;
        }
        noise(dt, t);
      },
      prepass() {
        show.draw();
      },
      dispose() {
        for (const f of off) f?.();
        stand(false);
        touch.remove(horn);
        for (const c of carts) touch.remove(c);
        hooves?.stop();
        wheels?.stop();
        show.dispose();
      },
    };

    /** Forty-eight hooves and twelve wheels. */
    function noise(dt, t) {
      const v = race.phase === 'wait' ? 0 : race.leader.v,
        want = smoothstep(0.3, 2, v);
      if (!want && loud < 0.01) {
        if (hooves) {
          hooves.stop();
          wheels.stop();
          hooves = wheels = null;
          loud = 0;
        }
        return;
      }
      if (!hooves) {
        const at = [lead.x, lead.y, lead.z];
        hooves = audio.loop('gallop', { at, gain: 0 });
        wheels = audio.loop('wagon', { at, gain: 0 });
      }
      loud = damp(loud, want, want > loud ? 4 : 1.6, dt);
      const w = show.wagons[race.leader.i].at;
      hooves.set({ at: [lead.x, lead.y, lead.z], gain: 0.9 * loud, rate: 0.75 + 0.3 * min(1.1, v / 2.2) });
      wheels.set({ at: [w.x, w.y, w.z], gain: 0.5 * loud * (0.85 + 0.15 * sin(t * PI * 0.7)), rate: 0.8 + 0.25 * min(1.1, v / 2.2) });
    }
  },
};
