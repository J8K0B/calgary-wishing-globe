import { RANKS, cast } from './fortune/cast.js';
import { inView } from './manners.js';
import { sheet } from './post/paper.js';
import { Beat } from './vote/beat.js';
import { toGlobe } from './vote/views.js';

// The daily fortune. At the entrance of the midway sits an old rodeo announcer behind glass (world/stampede/fortune.piece.js). Touch him, and he thinks, taps on
// a card, and the gopher under the table hands it out. One a day. What it says is settled by who asks and on which day, so asking twice gives the same
// answer, here and on every other machine. A poor one can be fed to the gopher, or given to the coyote, who knows a place where nobody digs.
//   ctx.systems.fortune
//     today()   the card of the day, drawn or not: { day, rank, verse, number, note, advice: [{ id, name, line }], name, drawn, gone: '' | 'gopher' | 'coyote' }
//     ask()     what the button on the strip does: the whole way there and back, or only the card if it has been drawn
//     feed()  give()
// Kept as ctx.memory 'fortune' { day, number, rank, text, gone }: words for the Brand Book. The card itself is dealt again when it is shown.
const AGAIN = [
  'One a day. This is still today’s.',
  'He is firm about it: one a day, and this is the one.',
  'It has not changed its mind since you last looked.',
];
const EATEN = [
  'Gone, bones and all. The day starts over, and it starts with you.',
  'The gopher chews every one of them thirty times. Your day is clean.',
  'The gopher says it tasted of brake lights. Off you go, a fresh day.',
];
const BURIED = [
  'It is under a tree now. Do not ask me which one.',
  'I dropped it in the river. The river did not mind.',
  'I gave it to the magpie. That should teach them both.',
];

export default {
  id: 'fortune',
  order: 70,
  init(ctx) {
    const { bus, clock, memory } = ctx,
      beat = new Beat(ctx);
    let busy = false,
      paper = null,
      asked = 0;
    const who = () => ctx.visitor?.id || ctx.visitor?.firstName || ctx.owner?.firstName || 'nobody',
      name = () => ctx.visitor?.firstName || (ctx.owner?.mine !== false && ctx.owner?.firstName) || 'friend';
    /** Who asks, and on which day. ?seed= holds the day still, and then the name has to do: a guest's id is a new one every time. */
    const lot = () =>
      clock.seedOverride == null ? [who(), clock.dayKey()] : [name(), `2027-01-${10 + (Number(clock.seedOverride) % 20 || 0)}`];
    const kept = () => {
      const f = memory.get('fortune');
      return f?.day === clock.dayKey() ? f : null;
    };
    const today = () => ({ ...cast(...lot()), day: clock.dayKey(), name: name(), drawn: !!kept(), gone: kept()?.gone ?? '' });
    const keep = (s, gone = '') =>
      memory.set('fortune', {
        day: s.day,
        number: s.number,
        gone,
        rank: gone ? '' : RANKS[s.rank].name,
        text: gone
          ? `${gone === 'gopher' ? 'The gopher ate it.' : 'The coyote carried it off.'} The day started over, and this page stayed empty.`
          : s.verse.join(' '),
      });

    /** The one way to stand before the cabinet without a carousel horse in the picture. */
    const booth = () => {
      const t = ctx.touch.get('fortune');
      return t && { at: t.at, r: 0.2, focus: { dist: 0.82, az: t.focus.az - 0.35, el: 0.22, clear: 0.2, front: 0.2 } };
    };
    /** To the place where it happens, unless one stands there already. */
    async function there(t, near = 1.5) {
      if (t && !inView(ctx, t.at, near)) await beat.within(3.6, ctx.rig.focusOn(t, { seconds: 2.4 }));
    }
    /** A small act of its own: nothing else is said or done meanwhile. */
    async function act(seconds, run) {
      if (busy || !ctx.entered || ctx.ceremony.busy || ctx.walk.busy) return false;
      busy = true;
      ctx.ceremony.begin('fortune', seconds);
      ctx.ui.close();
      ctx.ui.quiet();
      toGlobe(ctx);
      try {
        await run();
      } catch (e) {
        console.error('[fortune]', e);
      }
      ctx.ceremony.end('fortune');
      busy = false;
      return true;
    }

    async function draw() {
      const s = today();
      let p = null;
      const ran = await act(26, async () => {
        const faces = ctx.calm ? null : import('../ui/fortune/pictures.js').then((m) => m.faces(s.rank));
        await there(booth());
        await beat.within(9, ctx.fortune.draw({ number: s.number }));
        const f = await beat.within(2.5, faces);
        if (!f || document.hidden) return;
        paper = p = sheet(ctx, { ...f, small: 0.06 });
        await beat.within(6, p.rise(ctx.touch.get('fortune-gopher')?.at ?? ctx.fortune.at ?? [-5.85, -2.9, 1]));
      });
      if (!ran) return;
      keep(s);
      ctx.ui.open('fortune', { sheet: p });
      if (p && !p.landing) p.gone();
      if (s.rank === 'yahoo') {
        ctx.snow.gold(20);
        ctx.audio.play('whoop', { gain: 0.5 });
        ctx.audio.play('chime', { gain: 0.5, delay: 0.3 });
      }
    }
    async function feed() {
      const s = today();
      if (!s.drawn || s.gone || !RANKS[s.rank].kick) return;
      const ran = await act(20, async () => {
        await there(booth());
        keep(s, 'gopher');
        await beat.within(8, ctx.fortune.feed());
      });
      if (ran) ctx.say(EATEN[s.number % EATEN.length], { who: 'announcer' });
    }
    /** The coyote has to have nothing else in their mouth. */
    const helper = () => !!ctx.coyote.touch && !ctx.systems.post?.state;
    async function give() {
      const s = today(),
        c = ctx.coyote;
      if (!s.drawn || s.gone || !RANKS[s.rank].kick || !helper()) return;
      const ran = await act(30, async () => {
        // wherever they are about, they come to their place beside the mailbox, and so does the camera
        const come = c.sit();
        await there(ctx.touch.get('mailbox') ?? c.touch);
        await beat.within(12, come);
        await there(c.touch, 1.3);
        c.note(true, { to: name(), kind: 'postcard' });
        ctx.audio.play('card', { gain: 0.4, caption: ' ' });
        ctx.say('Give it here. I know a place where nobody digs.', { who: 'coyote' });
        keep(s, 'coyote');
        await beat.wait(3.4);
        await beat.within(6, c.leave());
        c.note(false);
      });
      if (ran) ctx.say(BURIED[s.number % BURIED.length], { who: 'coyote' });
    }

    function ask() {
      if (ctx.ui.panel === 'fortune') return ctx.ui.close();
      const f = kept();
      if (!f) return draw();
      if (!busy) ctx.ui.open('fortune', { again: AGAIN[asked++ % AGAIN.length] });
    }
    // touched, or its lever pulled
    const off = bus.on('fortune', () => {
      if (busy) return;
      if (kept()?.gone) ctx.say('One a day, and the gopher does not lay eggs. Come back tomorrow.', { who: 'announcer', fresh: 6 });
      else ask();
    });
    return {
      today,
      ask,
      draw,
      feed,
      give,
      helper,
      get busy() {
        return busy;
      },
      update(dt) {
        beat.update(dt);
        paper?.update(dt);
      },
      dispose() {
        off?.();
        paper?.gone(0);
      },
    };
  },
};
