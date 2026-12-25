import { extend } from '../core/services.js';
import { Bag } from './post/bag.js';
import { inView } from './manners.js';
import { CARDS, cardById, next } from './postcards.js';
import { sheet } from './post/paper.js';
import { Beat } from './vote/beat.js';
import { toGlobe } from './vote/views.js';

// The post. The coyote comes with something in their mouth, sits down beside the mailbox and waits as long as it takes. A touch, and it comes out of the globe
// to whoever looks in. What has been read lies in the mailbox. Letters before postcards, one thing at a time, never over a ceremony, and never in the first
// minute of a first visit.
//
//   ctx.post.put({ id, kind: 'letter' | 'postcard', title, open, read })     the same id again replaces it. read: true goes straight into the mailbox
//   ctx.post.take()       the visitor takes the first one         ctx.post.waiting    how many there are         ctx.post.kept    what lies in the mailbox
//   ctx.systems.post.bring(id)      that postcard, now, whatever day it is
//   events: letter { waiting, kind, here } whenever one of them changes (here: somebody sits there with it, or the flag is up)     postcard { id, fresh } when one is read
// Without a coyote it all works through the mailbox alone.
const FIRST = 60, //     seconds a first visitor has for themselves
  SETTLE = 8, //         and anybody else
  AFTER_VOTE = 14,
  EVE = 4 * 60e3; //     ms before midnight on New Year's Eve in which nobody delivers anything
const LINES = [
  'Post for you. It is signed with a C. No idea who that could be.',
  'Another card. I did not read it. The part about the ears is nice.',
  'Post. The corner was like that when I got it.',
  'One for you. I ran the last bit.',
  'Post again. Still C. Still no return address.',
  'Careful, the ink is fresh.',
  'A card for you. Slightly chewed. These things happen.',
];
const LETTER = 'This one is a letter. I washed my paws.',
  MORE = 'There is one more. I was sitting on it.',
  NOBODY = 'The flag on the mailbox is up. There is post for you.';

export default {
  id: 'post',
  order: 74,
  init(ctx) {
    const { bus, clock, memory } = ctx,
      beat = new Beat(ctx),
      bag = new Bag();
    let state = null, // null, 'coming', 'waiting', 'open'
      now = null, //     what is being read
      paper = null, //   the sheet in the air
      since = 0, //      seconds since the frost has melted
      rest = 0, //       seconds in which nobody is to come yet
      photo = false,
      sits = false, //   the coyote is there and holds it
      told = '',
      check = 3,
      closed = null,
      order = null;
    const mine = () => ctx.owner?.mine !== false,
      name = () => ctx.owner?.firstName || '',
      visits = () => ctx.visits ?? { days: 1, count: 1 },
      days = () => Math.max(visits().days ?? 1, Number(ctx.flags.params?.get('days')) || 0),
      read = () => memory.get('postcards', {});

    // ---- who else has the stage ----------------------------------------------------------------------------------------------
    const midnight = () => {
      const c = ctx.systems.changeover,
        left = clock.msToChangeover();
      return !!(c?.due || c?.on) || (left > 0 && left < EVE);
    };
    const free = () => ctx.entered && !document.hidden && !photo && !ctx.ceremony.busy && !ctx.walk.busy && !midnight();
    const early = () => since < (visits().count > 1 || days() > 1 || ctx.me?.ballot ? SETTLE : FIRST) || rest > 0;

    function tell() {
      const n = api.waiting;
      ctx.stage.pieces?.get('mailbox')?.api.flag?.(n > 0);
      const t = ctx.coyote.touch;
      if (t && n > 0 !== (order != null)) {
        // while there is something, Tab finds it first
        if (n > 0) {
          order = t.order;
          t.order = 1;
        } else {
          t.order = order;
          order = null;
        }
        bus.emit('touchables');
      }
      const news = { waiting: n, kind: bag.waiting[0]?.kind ?? null, here: n > 0 && state === 'waiting' },
        key = Object.values(news).join();
      if (key !== told) {
        told = key;
        bus.emit('letter', news);
      }
    }

    // ---- the coyote --------------------------------------------------------------------------------------------------------------
    const here = () => !!ctx.coyote.touch && ctx.coyote.visible;
    /** Goes and gets it, and is back with it. Resolves with true when they sit there. */
    async function fetch() {
      const c = ctx.coyote;
      if (!c.touch) return false;
      if (c.visible) await beat.within(4.5, c.leave());
      if (!bag.waiting.length) return false;
      if (!ctx.calm) faces(bag.waiting[0]);
      c.note(true, { to: name(), kind: bag.waiting[0].kind });
      await beat.within(16, c.sit());
      return here();
    }
    /** Nobody wants anything of them any more: a bow, and back to their own affairs. */
    async function dismiss() {
      const c = ctx.coyote;
      sits = false;
      if (!here()) return;
      c.note(false);
      await beat.within(3, c.bow());
      if (!bag.waiting.length) c.home();
    }

    // ---- delivery ------------------------------------------------------------------------------------------------------------------
    async function deliver() {
      if (state) return;
      state = 'coming';
      while (bag.waiting.length && state === 'coming') {
        if (!free() || early()) {
          await beat.wait(0.6);
          continue;
        }
        ctx.voices?.hush(24); // nobody chats while they are on their way
        sits = await fetch();
        if (state !== 'coming') return; // the visitor was quicker
        if (!bag.waiting.length) break;
        if (!free()) {
          // something has begun meanwhile. They sit there with it, and say so afterwards
          while (!free()) await beat.wait(0.6);
          if (state !== 'coming') return;
        }
        announce();
        state = 'waiting';
        tell();
        return;
      }
      if (state === 'coming') state = null;
      tell();
    }
    function announce(again = false) {
      const q = bag.waiting[0],
        n = memory.get('post:lines', 0);
      if (!q) return;
      if (!sits) return ctx.say(NOBODY, { fresh: 20 });
      if (again) return ctx.say(q.kind === 'letter' ? LETTER : MORE, { who: 'coyote', fresh: 20 });
      if (q.kind !== 'letter') memory.set('post:lines', n + 1);
      ctx.say(q.kind === 'letter' ? LETTER : LINES[n % LINES.length], { who: 'coyote', fresh: 30 });
    }

    /** It comes out of the globe to whoever looks in. */
    async function take() {
      if (state === 'open' || !bag.waiting.length || ctx.ceremony.busy || !ctx.entered) return;
      const held = here() && ctx.coyote.noteAt;
      state = 'open';
      now = bag.shift();
      tell();
      ctx.voices?.hush(40);
      ctx.ui.quiet();
      ctx.ui.close();
      toGlobe(ctx);
      ctx.ceremony.begin('post', 40);
      const box = ctx.touch.get('mailbox'),
        to = held ? ctx.coyote.touch : box,
        q = now;
      try {
        const face = ctx.calm ? null : faces(q);
        if (to && !inView(ctx, to.at, 1.9)) await beat.within(3.4, ctx.rig.focusOn(to, { seconds: 2.2 }));
        const from = (held && ctx.coyote.noteAt) || (box ? [box.at[0], box.at[1] + 0.05, box.at[2]] : [1.15, -2.8, 8.12]);
        if (!held) ctx.stage.pieces?.get('mailbox')?.api.open?.(5);
        else ctx.coyote.note(false);
        const f = await beat.within(1.5, face);
        ready = { id: null, faces: null }; // the canvases go away with the sheet
        if (f && !document.hidden) {
          paper = sheet(ctx, f);
          await beat.within(6, paper.rise(from));
        }
      } catch (e) {
        console.error('[post]', e);
      }
      ctx.ceremony.end('post');
      const open = new Promise((r) => (closed = r)),
        p = paper;
      if (q.kind === 'postcard') bus.emit('postcard', { id: q.id, fresh: true });
      try {
        q.open?.(p);
      } catch (e) {
        console.error('[post]', e);
      }
      if (p && !p.landing) p.gone();
      bag.keep({ ...q, day: clock.dayKey() });
      if (q.kind === 'postcard') memory.set('postcards', { ...read(), [q.id]: clock.dayKey() });
      if (!ctx.ui.panel) closed();
      await open;
      closed = now = null;
      paper = null;
      // is there another one?
      state = 'coming';
      if (bag.waiting.length && here()) {
        await beat.wait(0.8);
        ctx.coyote.note(true, { to: name(), kind: bag.waiting[0].kind });
        sits = true;
        state = 'waiting';
        announce(true);
        tell();
        return;
      }
      if (bag.waiting.length) {
        state = null;
        return deliver();
      }
      tell();
      await dismiss();
      if (memory.once('post:kept')) ctx.say('It is in the mailbox now, if you want to read it again.', { kind: 'note', fresh: 12 });
      state = null;
      if (bag.waiting.length) deliver();
    }
    /** What can be seen of it on its way: its picture, and the side with the address. It is printed while the coyote is still running. */
    let ready = { id: null, faces: null };
    function faces(q) {
      if (ready.id === q.id) return ready.faces;
      const make = async () => {
        const { front, address, envelope } = await import('../ui/postcard/faces.js');
        return q.kind === 'postcard' ? { front: await front(ctx, q.id), back: await address(ctx, q.id), ratio: 1.5 } : envelope(ctx);
      };
      ready = { id: q.id, faces: make().catch((e) => console.error('[post]', e)) };
      return ready.faces;
    }

    function put(item) {
      if (!mine() || item?.id === now?.id) return;
      const news = bag.put(item);
      if (!ctx.entered) return;
      tell();
      if (news) deliver();
    }

    // ---- the postcards -------------------------------------------------------------------------------------------------------------
    const card = (id) => ({ id, kind: 'postcard', title: cardById[id].title, open: (sheet) => ctx.ui.open('postcard', { id, sheet }) });
    /** Puts the one that is due into the bag, if there is one. */
    function due() {
      if (!mine() || bag.waiting.some((q) => q.kind === 'postcard') || now?.kind === 'postcard') return;
      const id = next({ read: read(), day: clock.dayKey(), days: days(), voted: !!ctx.me?.ballot });
      if (id) put(card(id));
    }
    function lay() {
      if (!mine()) return;
      const had = read();
      for (const c of CARDS.filter((c) => had[c.id]).sort((a, b) => (had[a.id] < had[b.id] ? -1 : 1)))
        bag.keep({ ...card(c.id), day: had[c.id] });
    }

    const off = [
      bus.on('ready', () => {
        lay();
        // they have been here a while already, and go and get it while the frost melts
        if (!mine() || days() < 2 || midnight() || ctx.ceremony.busy) return;
        if (next({ read: read(), day: clock.dayKey(), days: days() })) ctx.coyote.leave?.();
      }),
      bus.on('entered', () => {
        due();
        tell();
        if (bag.waiting.length) deliver();
      }),
      bus.on('day', due),
      bus.on('visits', due),
      bus.on('vote:shown', () => {
        rest = Math.max(rest, AFTER_VOTE);
        due();
      }),
      bus.on('changeover:done', () => {
        rest = Math.max(rest, 5);
        due();
      }),
      bus.on('memory:cleared', () => {
        bag.kept = [];
      }),
      bus.on('photo', ({ on }) => {
        photo = !!on;
      }),
      // somebody came to look for themselves
      bus.on('mailbox', () => {
        if (ctx.ceremony.busy || state === 'open') return;
        if (bag.waiting.length) take();
        else ctx.ui.open('post'); // in a friend's globe it says whose it is
      }),
      bus.on('panel', ({ open }) => {
        if (open || !closed) return;
        // one slip may give way to the next (the letter to the results): the post waits until the paper is off the glass
        const done = closed;
        beat.wait(0.7).then(() => {
          if (!ctx.ui.panel && closed === done) done();
        });
      }),
    ];

    extend(ctx.post, {
      get waiting() {
        return bag.waiting.length;
      },
      get kept() {
        return bag.kept;
      },
      put,
      take,
    });
    const api = {
      get waiting() {
        return bag.waiting.length;
      },
      get state() {
        return state;
      },
      /** The coyote sits there with something. */
      get here() {
        return state === 'waiting' && sits && here();
      },
      bag,
      put,
      take,
      bring(id) {
        if (!cardById[id]) return false;
        since = Math.max(since, FIRST);
        rest = 0;
        put(card(id));
        return true;
      },
      update(dt) {
        if (ctx.entered) since += dt;
        if (rest > 0) rest -= dt;
        beat.update(dt);
        paper?.update(dt);
        // somebody else has sent them away, or midnight has. They come back with it
        if (state === 'waiting' && (check -= dt) < 0) {
          check = 3;
          if (ctx.coyote.touch && free() && !here()) {
            state = null;
            deliver();
          }
        }
      },
      dispose() {
        off.forEach((f) => f());
        paper?.gone(0);
      },
    };
    return api;
  },
};
