import { Beat } from './vote/beat.js';
import { changedVote, firstVote } from './vote/ceremony.js';
import { atLamp, toGlobe } from './vote/views.js';

// The visitor's ballot, and everything that happens around it. It is filled in on the slip in src/ui/vote, the store keeps it, the hat, the Dome and its
// lamps belong to others. This file is what connects them.
//
//   ctx.systems.vote
//     .ballot     { number, use, idea, why, flag, castAt, changedAt }, or null while they have not voted        .mine   is this their own globe?
//     .voters     how many have voted, or null while nobody has said           .total  so many lamps belong to somebody
//     .over       the year has turned, nothing can be changed any more
//     .draft      { use, idea, why }: chosen and written but not cast. It outlives a closed slip, a lost network and a reload
//     .opened     Set of the choices somebody has already had a look at
//     .cast({ use, idea, why })                 → { ballot, first }. Throws StoreError. Only one at a time
//     .perform({ ballot, first, stub })         the ceremony. stub: the paper in the air, see src/ui/vote/stub.js. Resolves when the last word has been said
//     .quietly()                                the lamp burns and nothing else happens (see shared/care.js)
//     .skip()                                   enough: all that is left of it happens at once, and the camera goes back to the whole globe
//     .look()                                   the camera goes to the visitor's own lamp
//     .phase      null, or how far the ceremony is: 'stub' 'hat' 'dropped' 'dome' 'lamp' 'burns'
//   events: vote:saved, vote:dropped, vote:shown { ballot, first }, vote:phase { phase }, vote:count { voters }
const EVERY = 120, // seconds after which the globe asks again how many have voted
  AWAY = 60e3; //    ms out of sight after which it asks at once

export default {
  id: 'vote',
  order: 72,
  init(ctx) {
    const { bus, memory } = ctx,
      beat = new Beat(ctx);
    let phase = null,
      cut = false,
      asked = false, // it was the visitor who had seen enough
      voters = null,
      saving = null,
      stub = null,
      now = null, // { ballot, first } while the ceremony runs
      since = 0,
      greeted = false;
    const mine = () => ctx.owner?.mine !== false && !!ctx.store?.session,
      name = () => ctx.owner?.firstName || '',
      ballot = () => (mine() ? (ctx.me?.ballot ?? null) : null);
    const go = (to) => {
      phase = to;
      bus.emit('vote:phase', { phase });
    };

    // ---- the lamps on the rim ----------------------------------------------------------------------------------------------
    /** All that are known, without any fuss. */
    function lamps() {
      const own = ballot()?.number ?? null,
        all = total(),
        midnight = ctx.systems.changeover;
      if (voters == null && own == null && !midnight?.on) return;
      ctx.dome.setLamps(all, { mine: own, gold: midnight?.gold() ?? 0 }); // in the last hour of the year they turn to gold one by one
    }
    const total = () => Math.max(voters ?? 0, ballot()?.number ?? 0);
    /** Somebody somewhere has voted since we last asked: their lamps come on while one is looking, at most three of them one after the other. */
    async function company(from, to) {
      const idle = () => !phase && !ctx.ceremony.busy && !ctx.walk.busy && !ctx.ui.panel;
      if (to <= from || !idle() || document.hidden || ctx.systems.changeover?.gold()) return lamps();
      ctx.dome.setLamps(Math.max(from, to - 3), { mine: ballot()?.number ?? null });
      for (let n = Math.max(from, to - 3) + 1; n <= to; n++) {
        if (!idle()) break;
        await beat.within(2.5, ctx.dome.light({ number: n }));
        await beat.wait(0.5);
      }
      lamps();
      if (!greeted && idle()) {
        greeted = true;
        ctx.say(
          to - from === 1 ? 'A new lamp on the rim. Somebody just voted.' : `${to - from} new lamps on the rim. The hat is filling up.`,
          {
            kind: 'note',
            fresh: 12,
          },
        );
      }
    }
    async function count() {
      since = 0;
      const before = voters;
      try {
        voters = (await ctx.store.stats()).voterCount;
        memory.set('voters', voters);
      } catch {
        voters ??= memory.get('voters');
      }
      if (voters == null) return;
      if (voters !== before) bus.emit('vote:count', { voters });
      if (phase) return; // the ceremony lights them itself
      if (before == null || !ctx.entered) lamps();
      else company(before, voters);
    }
    /** What the Dome goes back to by itself: what they have voted for, if its words are fit to stand there. */
    function home() {
      const b = ballot();
      ctx.dome.setHome(b ? b.use : 'hockey', { idea: b && !b.flag ? b.idea : '' });
    }
    /** In a friend's globe: does their lamp burn as well? */
    async function friend() {
      if (ctx.owner?.mine !== false || !ctx.owner.shareId) return;
      try {
        if ((await ctx.store.globe(ctx.owner.shareId)).voted === true) ctx.dome.friend(ctx.owner.firstName);
      } catch {
        /* then it stays dark */
      }
    }
    bus.on('ready', () => {
      if (!ctx.store) return;
      voters = memory.get('voters');
      lamps();
      if (ballot()) home();
      count();
      friend();
    });
    // ctx.me is fresh
    for (const e of ['notices', 'outcome'])
      bus.on(e, () => {
        if (phase || !ctx.entered) return;
        lamps();
        if (ballot() && ctx.dome.home !== ballot().use) home();
      });
    let left = 0;
    const seen = () => {
      if (document.hidden) left = Date.now();
      else if (left) {
        const gone = Date.now() - left;
        left = 0;
        if (gone > AWAY && ctx.entered && ctx.store && !phase) {
          if (mine()) ctx.ui.refresh();
          count();
        }
      }
    };
    document.addEventListener('visibilitychange', seen);

    // ---- casting -------------------------------------------------------------------------------------------------------------
    async function send(words) {
      const first = !ballot(),
        { ballot: b } = await ctx.store.vote(words);
      if (ctx.me) ctx.me.ballot = b;
      memory.remove('vote:draft');
      if (first) {
        voters = Math.max((voters ?? 0) + 1, 1);
        memory.set('voters', voters);
        bus.emit('vote:count', { voters });
      }
      bus.emit('vote:saved', { ballot: b, first });
      return { ballot: b, first };
    }

    // ---- the ceremony --------------------------------------------------------------------------------------------------------
    const stage = {
      ctx,
      beat,
      stopped: () => cut,
      get name() {
        return name();
      },
      get stub() {
        return stub;
      },
      step(to) {
        go(to);
        if (to === 'dropped') bus.emit('vote:dropped', { ...now });
        if (to === 'burns') bus.emit('vote:shown', { ...now });
      },
    };
    async function perform({ ballot: b, first = false, stub: paper = null }) {
      if (phase) {
        paper?.remove();
        return;
      }
      now = { ballot: b, first };
      stub = paper;
      beat.calm();
      asked = false;
      cut = !ctx.ceremony.begin('vote', first ? 90 : 45);
      const late = cut && ctx.systems.changeover?.on; // dropped in during the last minute of the year
      go('stub');
      toGlobe(ctx);
      ctx.ui.quiet(); // whatever was being said is over
      ctx.ui.announce(first ? 'Your stub flies into the great white hat.' : 'Your new stub flies into the great white hat.');
      if (cut) beat.rush();
      try {
        await (first ? firstVote : changedVote)(stage, b);
      } catch (e) {
        console.error('[vote]', e);
      } finally {
        stub?.remove();
        stub = now = null;
        beat.calm();
        go(null);
        ctx.ceremony.end('vote');
        lamps();
        if (late) ctx.say(`That was close. Your ballot is in the hat, and lamp ${b.number} is yours.`, { fresh: 8 });
        else if (asked)
          ctx.say(first ? `Lamp ${b.number} is yours. It stays on.` : `Changed. Lamp ${b.number} is still yours.`, { fresh: 6 });
      }
    }
    function skip({ by = 'visitor' } = {}) {
      if (!phase || cut) return;
      cut = true;
      asked = by === 'visitor';
      ctx.ui.quiet();
      stub?.remove();
      if (asked && !ctx.ui.panel) ctx.rig.home({ seconds: 2.4 });
      beat.rush();
    }
    // Midnight takes the stage, or the guided walk goes on: no more words or flights from here, and nothing is left in the air.
    bus.on('ceremony', ({ id, on }) => {
      if (phase && ((id === 'changeover' && on) || (id === 'vote' && !on))) skip({ by: 'stage' });
    });

    return {
      perform,
      skip,
      lamps,
      home,
      quietly() {
        lamps();
        home();
      },
      cast: (words) =>
        (saving ??= send(words).finally(() => {
          saving = null;
        })),
      look() {
        const b = ballot();
        if (b) ctx.rig.focusOn(atLamp(ctx, b.number), { seconds: ctx.calm ? undefined : 2.8 });
      },
      get saving() {
        return !!saving;
      },
      get ballot() {
        return ballot();
      },
      get mine() {
        return mine();
      },
      get name() {
        return name();
      },
      get voters() {
        return voters;
      },
      get total() {
        return total();
      },
      get phase() {
        return phase;
      },
      get over() {
        return ctx.clock.turned;
      },
      get draft() {
        return { use: '', idea: '', why: '', ...memory.get('vote:draft') };
      },
      set draft(d) {
        if (d && (d.use || d.idea || d.why)) memory.set('vote:draft', { use: d.use, idea: d.idea, why: d.why });
        else memory.remove('vote:draft');
      },
      get opened() {
        return new Set(memory.get('vote:opened', []));
      },
      open(id) {
        const all = memory.get('vote:opened', []);
        if (!all.includes(id)) memory.set('vote:opened', [...all, id]);
      },
      update(dt) {
        beat.update(dt);
        stub?.update(dt);
        if (ctx.entered && ctx.store && !document.hidden && (since += dt) > EVERY && !phase) count();
      },
      dispose() {
        document.removeEventListener('visibilitychange', seen);
        stub?.remove();
      },
    };
  },
};
