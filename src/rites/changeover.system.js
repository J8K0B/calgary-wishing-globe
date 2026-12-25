import { HOUR, LIVE, START, isShort, lampsAt, wheelAt } from './changeover/when.js';
import { Show } from './changeover/show.js';
import { WORDS } from './changeover/words.js';

// The turning of the year, and the hour before it. The year turns at one instant for the whole world: ctx.clock.changeover, midnight in Calgary. Whoever is here
// sees it live, and in the same second as everybody else. Everybody else sees it once, on the first visit afterwards. Who has won is drawn by the server after
// that, and told by a letter (src/ui/letter): nobody waits for it here, and nothing here pretends to know.
//
//   when.js    the numbers: scenes, lamps, what the wheel writes         show.js    the script
//   seats.js   where the camera sits                                     words.js   what is said
//
// Events: changeover { live, rehearsal }        the show begins (rehearsal: only because somebody asked for it with ?egg=)
//         changeover:stroke { live, rehearsal } midnight itself
//         changeover:done { live, rehearsal }   it is over. If it was no rehearsal, memory 'midnight' is set
// ctx.systems.changeover
//   .due          the year has turned, and this visitor has yet to see how          .on  .s    it runs, and how many seconds from midnight it is
//   .burn(total)  how many of so many lamps burn just now. The lamps themselves are lit by ctx.systems.vote.lamps()
//   .skip()       enough
export default {
  id: 'changeover',
  order: 80,
  init(ctx) {
    const { clock, memory, bus } = ctx,
      show = new Show(ctx),
      stop = new AbortController();
    let age = 0,
      asked = !!ctx.flags.egg,
      minute = -1,
      lit = null;
    const seen = () => !!memory.get('midnight'),
      newcomer = () => {
        const since = +new Date(ctx.owner?.since ?? ctx.me?.visitor?.createdAt ?? NaN); // a number of milliseconds, or a date in words
        return !(since < clock.changeover);
      };
    // seen on another device: the brand is remembered for it, and when it was given
    bus.once('entered', () => {
      const d = ctx.me?.discoveries?.find((q) => q.eggId === 'names-in-the-hat');
      if (clock.turned && !seen() && Date.parse(d?.foundAt) >= clock.changeover) memory.set('midnight', true);
    });

    /** Is it time? Asked in every frame, answered with two comparisons. */
    function look(dt) {
      if (show.on || !ctx.entered || document.hidden) return;
      show.entered ??= ctx.engine.time;
      age += dt;
      const s = -clock.msToChangeover() / 1000;
      if (s < 0) {
        if (s >= START && age > 0.4) show.run({ kind: 'live' });
        return;
      }
      if (seen() || asked || (ctx.flags.tour && ctx.rig.busy)) return;
      if (s < LIVE) {
        if (age > 0.6) show.run({ kind: 'again' });
        return;
      }
      if (age < 4 || (age < 26 && (ctx.ui.panel || ctx.ceremony.busy))) return;
      show.run({ kind: 'late', short: isShort(clock.now(), clock.changeover), line: newcomer() ? WORDS.newcomer : WORDS.late });
    }

    /** The last hour. The wheel says every full minute, the lamps go out, and twice somebody says why. */
    function hour() {
      if (show.on || !ctx.entered) return;
      const left = clock.msToChangeover() / 1000;
      if (left <= 0 || left > HOUR) return;
      const m = Math.ceil(left / 60);
      if (m === minute) return;
      if (minute < 0 && !quiet()) return; // the first word of it waits until somebody can listen
      const first = minute < 0;
      minute = m;
      const w = first ? [String(m), 10] : wheelAt(Math.round(left));
      if (w) ctx.wheel.write(...w);
      if (!quiet()) return;
      if (first && left > 90) ctx.say(WORDS.hour, { fresh: 20 });
      else if (m === 5) ctx.say(WORDS.five, { fresh: 20 });
    }
    const quiet = () => !ctx.ceremony.busy && !ctx.ui.panel && !ctx.walk.busy && !document.hidden;
    const burn = (total) => (show.on ? show.burning(total) : clock.turned ? total : lampsAt(clock.msToChangeover() / 1000, total));
    /** The ring is only written when another lamp has gone out or come on. */
    function ring() {
      const { vote } = ctx.systems;
      if (!vote || !ctx.entered) return;
      const n = burn(vote.total);
      if (n === lit) return;
      lit = n;
      vote.lamps();
    }

    ctx.eggs.define('names-in-the-hat', () => {
      if (show.on) return show.whole;
      asked = false;
      const { turned } = clock,
        real = turned && !seen();
      show.touched = -99;
      show.entered ??= ctx.engine.time;
      return show.run({
        kind: real ? 'late' : 'egg',
        real,
        line: !turned ? WORDS.will : !real ? WORDS.did : newcomer() ? WORDS.newcomer : WORDS.late,
      });
    });
    bus.on('changeover:done', ({ rehearsal }) => {
      if (rehearsal) return;
      memory.set('midnight', true);
      if (ctx.store) ctx.ui.refresh(); // the hat has gone round: is there a name?
    });
    // whoever leaves after the stroke has seen it
    addEventListener('pagehide', () => show.on && show.real && show.struck != null && memory.set('midnight', true), {
      signal: stop.signal,
    });

    return {
      show,
      burn,
      get due() {
        return clock.turned && !seen() && !asked;
      },
      get on() {
        return show.on;
      },
      get s() {
        return show.on ? show.s : -clock.msToChangeover() / 1000;
      },
      skip: () => show.skip(),
      update(dt) {
        look(dt);
        show.update(dt);
        hour();
        ring();
      },
      dispose() {
        stop.abort();
        show.dispose();
      },
    };
  },
};
