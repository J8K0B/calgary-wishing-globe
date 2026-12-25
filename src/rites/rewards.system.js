import { Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../core/random.js';
import { manners } from './manners.js';
import { MITTS } from './rewards/mitts.js';
import { GIFTS, LEATHERS, count, giftById } from './rewards/row.js';
import { cutOf, pawIcon, slip } from './rewards/slip.js';
import { cornerTag } from '../ui/postcard/tag.js';
import { toGlobe } from './vote/views.js';

// What days in a row bring. Small things, and nobody makes a fuss of them.
//   2 a pin on the base   3 red mitts over the mailbox   5 the leather of the base, to choose   7 a golden ticket stub on the desk
//   10 a trophy buckle with their initials   14 fireworks whenever they like
// Kept in ctx.memory: 'rewards' [ids], for the Brand Book as well; 'leather' the hide that was chosen; 'row:best' the longest row so far.
//
//   ctx.rewards   { list, fresh, gifts, days, best, next, left, leather, choose(name), light(), look(id) }     event 'rewards' { list, fresh }
//   ctx.ui        slip 'rewards', a line under More, and a tag at the edge on a day that has brought something
//   ?days=7       pretends that this is the seventh day in a row, for whoever cannot wait a week. Nothing of it is kept
// The base and the desk listen to the event (world/globe/base.system.js). It comes twice: once behind the frost with what has long been there, and again
// with today's gift, when somebody can see how it is put on.
const LAND = 4.5, //  seconds after the frost, and it is there
  SHOW = 20; //       seconds of fireworks

export default {
  id: 'rewards',
  order: 72,
  init(ctx) {
    const { bus, clock, memory } = ctx,
      may = manners(ctx),
      mine = () => !!ctx.owner && ctx.owner.mine !== false,
      pretend = clamp(Math.floor(Number(ctx.flags.params?.get('days'))) || 0, 0, 99),
      keep = (key, v) => (pretend ? memory.map.set(key, v) : memory.set(key, v)), // pretended days are forgotten with the page
      mitts = ctx.stage.build(MITTS).api;
    let now = { list: [], fresh: [], next: GIFTS[0], left: 2 },
      days = 0,
      best = 0,
      tallied = '',
      due = -1, //  seconds until today's gift is put on
      burning = 0,
      tag = null;

    const api = (ctx.rewards = {
      gifts: GIFTS,
      get list() {
        return now.list;
      },
      get fresh() {
        return now.fresh;
      },
      get next() {
        return now.next;
      },
      get left() {
        return now.left;
      },
      get days() {
        return Math.max(1, days);
      },
      get best() {
        return best;
      },
      get leather() {
        const name = memory.get('leather');
        return now.list.includes('leather') && LEATHERS.some(([id]) => id === name) ? name : 'saddle';
      },
      choose(name) {
        if (!now.list.includes('leather') || !LEATHERS.some(([id]) => id === name)) return;
        keep('leather', name);
        ctx.base.leather(name);
        ctx.audio.play('creak', { gain: 0.4, rate: 0.8, caption: 'Leather creaks' });
        if (ctx.view.inside) ctx.rig.home();
        ctx.ui.announce?.(`The base wears ${name} leather now.`);
      },
      /** The fireworks belong to whoever has come fourteen days in a row. */
      light() {
        if (!now.list.includes('fireworks') || burning > 0 || ctx.ceremony.busy) return;
        burning = SHOW + 4;
        ctx.voices?.hush(SHOW + 4);
        ctx.ui.close();
        toGlobe(ctx);
        ctx.rig.home();
        ctx.fireworks.show(SHOW);
        ctx.say((ctx.sky.night ?? 1) > 0.5 ? 'Stand back.' : 'They are better after dark. But a deal is a deal.', { fresh: 6 });
      },
      look(id) {
        ctx.ui.close();
        const t = id === 'stub' ? desk() : ctx.touch.get({ pin: 'pin', mitts: 'mitts', buckle: 'small-buckle' }[id]);
        if (t) ctx.rig.focusOn(t, { seconds: 2.4 });
        else ctx.rig.home();
      },
    });

    /** Where the stub lies (base/objects.js). The desk turns with whoever looks, so it is always in front of them. */
    function desk() {
      const w = smoothstep(0.62, 1.45, ctx.camera.aspect),
        p = new Vector3(lerp(5.2, -3.4, w), -8, lerp(22.4, 19.6, w)).applyQuaternion(ctx.roomFrame.quaternion).add(ctx.roomFrame.position);
      return { at: p.toArray(), r: 2, focus: { dist: 9, az: ctx.rig.state.az, el: 0.5 } };
    }
    /** Once it is known whose globe this is: what is there today. */
    function tally() {
      const today = clock.dayKey();
      if (!mine() || tallied === today) return;
      if (pretend) ctx.visits = { count: pretend, days: pretend, streak: pretend, last: today, firstToday: true };
      if (!ctx.visits) return;
      tallied = today;
      days = ctx.visits.streak;
      best = memory.get('row:best', 0);
      if (days > best) keep('row:best', (best = days));
      now = count({ had: memory.get('rewards', []), days });
      const { list, fresh } = now,
        old = list.filter((id) => !fresh.includes(id));
      if (api.leather !== 'saddle') ctx.base.leather(api.leather);
      mitts.show(old.includes('mitts'));
      if (fresh.length) {
        keep('rewards', list);
        due = LAND;
      }
      bus.emit('rewards', { list: old, fresh: [] });
      if (ctx.ui.panel === 'rewards') ctx.ui.rebuild('rewards');
      tool();
    }
    /** Today's gift, before the eyes of whoever has earned it. */
    function bring() {
      const { list, fresh } = now,
        last = giftById[fresh.at(-1)];
      due = -1;
      bus.emit('rewards', { list, fresh });
      if (fresh.includes('mitts')) mitts.show(true, true);
      ctx.voices?.hush(48);
      ctx.say(last.said, { fresh: 20 });
      if (!ctx.ui.root) return;
      tag ??= cornerTag(ctx, { icon: pawIcon(), text: '', act: () => ctx.ui.open('rewards') });
      tag.say(`Day ${api.days} in a row`);
      tag.hidden = false;
    }
    function tool() {
      if (!ctx.entered) return;
      ctx.ui.tool({
        id: 'rewards',
        label: 'For coming back',
        icon: pawIcon,
        order: 11,
        hint: days > 1 ? `Day ${days} in a row.` : 'What days in a row bring.',
        panel: 'rewards',
        when: mine,
      });
      ctx.ui.tool({
        id: 'fireworks',
        label: 'Fireworks',
        icon: () => cutOf('fireworks'),
        order: 13,
        hint: 'Yours since day fourteen.',
        act: () => api.light(),
        when: () => mine() && now.list.includes('fireworks'),
      });
    }

    const off = [
      bus.on('ready', tally),
      bus.on('entered', () => {
        ctx.ui.define('rewards', slip(ctx, api));
        tally();
        tool();
      }),
      bus.on('visits', tally), // the page has been open since yesterday
      bus.on('panel', ({ id, open }) => {
        if (open && id === 'rewards' && tag) tag.hidden = true;
      }),
      bus.on('memory:cleared', () => {
        now = { list: [], fresh: [], next: GIFTS[0], left: 2 };
      }),
    ];
    return {
      update(dt) {
        if (burning > 0) burning -= dt;
        if (due >= 0 && ctx.entered && may.quiet() && (due -= dt) <= 0) bring();
      },
      dispose() {
        may.dispose?.();
        for (const f of off) f?.();
      },
    };
  },
};
