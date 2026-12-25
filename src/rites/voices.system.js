import { GREETINGS, IDLE, LETTERS, REPLIES, TODAY, inWords } from './voices/lines.js';
import { manners } from './manners.js';

// Who speaks at the edge, and when: a greeting at the door, how many days are left to vote, who is out tonight, one riddle a visit from the Brand Book, a word
// when the lights come on. The lines are in voices/lines.js. Here is how it is done politely.
//   at most one line every forty seconds, counting what anybody else says          never the same one twice in a week
//   never over a ceremony, a walk, a flight of the camera, an open slip or a photograph, and never while somebody is writing
//
//   ctx.voices   { last, hush(seconds), reply(kind, { within }) }     reply: one of the REPLIES, if there is a quiet moment soon
const APART = 40, //  seconds between two lines
  WEEK = 7, //        days before one may be heard again
  ENOUGH = 7; //      lines in one visit. After that there is one only now and then
const LATER = [85, 145],
  RARELY = [420, 700],
  SECOND = 48; //     seconds of quiet before the next one, and before the second half of a greeting
/** Secrets that cannot be found just now are no use as a hint. */
const NOT_NOW = {
  'night-herd': (c) => c.hour > 4 && c.hour < 19,
  'midway-wheel': (c) => !c.night,
  'elbow-camp': (c) => !c.night,
  aurora: (c) => !c.night,
  'sun-in-the-saddle': (c) => (c.night ? !c.fullMoon : c.hour < 13),
  'eighty-eight': (c) => c.left <= 0 || c.left > 1,
  'names-in-the-hat': (c) => c.left <= 0 || c.left > 2,
  'first-sunrise': (c) => !(c.month === 12 && c.day === 31) && !(c.month === 1 && c.day === 1 && c.hour < 10.6), // it rises at 9:40
  'second-life': (c) => c.left <= 0 || c.voted,
};
const between = ([a, b]) => a + Math.random() * (b - a),
  oneOf = (list) => list[Math.floor(Math.random() * list.length)],
  rank = (l) => (typeof l[4] === 'number' ? l[4] : 0),
  amount = (l) => l.slice(4).find((k) => typeof k === 'function');
/** A name that runs from right to left keeps to itself: the sentence round it still runs from left to right, even when the name comes first. */
const apart = (name) => (/[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/.test(name || '') ? `\u2068${name}\u2069` : name || '');
const reading = (t) => Math.min(13, Math.max(3.2, 1.7 + Math.max(t.split(/\s+/).length * 0.36, [...t].length * 0.066))); // as long as ui/say.js shows it

export default {
  id: 'voices',
  order: 73,
  init(ctx) {
    const { bus, clock, memory, sky } = ctx,
      polite = manners(ctx),
      clockwork = () => performance.now() / 1000,
      today = () => Math.floor(+clock.wall() / 864e5);
    let book = null, //    { said: { id: day }, last, night, friends }
      away = 0,
      friends = 0,
      last = -1e9,
      until = 0,
      came = Infinity,
      next = Infinity,
      spoken = 0,
      greeting = false,
      riddle = false,
      want = null,
      also = null,
      alt = null,
      wait = 0;
    const keep = () => memory.set('voices', book);
    /** What is remembered from earlier visits. Whose globe this is has to be known first. */
    function open() {
      const day = today();
      book = memory.get('voices') || {};
      book.said ||= {};
      away = book.last == null ? 0 : day - book.last;
      for (const id in book.said) if (day - book.said[id] >= WEEK || day < book.said[id]) delete book.said[id];
      const now = ctx.me?.visitor?.friends ?? 0;
      friends = book.friends == null || away < 0 ? 0 : Math.max(0, now - book.friends);
      if (ctx.owner?.mine === false) return;
      book.last = day;
      book.friends = now;
      keep();
    }

    /** Everything a line may want to know. */
    function moment() {
      const { month, day, weekday } = clock.monthDay(),
        w = clock.wall(),
        mine = ctx.owner?.mine !== false,
        v = ctx.visits || { count: 1, streak: 1, firstToday: true },
        left = clock.msToChangeover() / 864e5,
        ballot = mine ? ctx.me?.ballot : null,
        card = memory.get('fortune');
      return {
        n: ctx.visitor?.firstName || (mine && ctx.owner?.firstName) || '',
        o: ctx.owner?.firstName || '',
        mine,
        month,
        day,
        weekday,
        hour: w.getUTCHours() + w.getUTCMinutes() / 60,
        left,
        days: left > 0 ? Math.floor(left) : -1,
        turned: clock.turned,
        since: -left,
        voted: !!ballot,
        lamp: ballot?.number,
        lamps: ctx.systems.vote?.voters ?? 0,
        first: mine && v.count === 1,
        again: mine && !v.firstToday,
        firstToday: !!v.firstToday,
        streak: v.streak,
        away: mine && v.firstToday && v.count > 1 && v.streak < 2 ? away : 0,
        friends: mine && v.count > 1 ? friends : 0,
        night: (sky.sunAlt ?? 30) < -4,
        fullMoon: !!sky.state?.fullMoon && sky.state.moon.alt > 0.12,
        weather: ctx.weather.kind === 'mist' && (ctx.weather.mix?.mist ?? 0) < 0.1 ? 'calm' : ctx.weather.kind,
        hockey: (ctx.dome.use ?? 'hockey') === 'hockey',
        found: ctx.eggs.found.size,
        name: ctx.systems.trodden?.depth ?? 0,
        tomorrow: mine && !memory.guest && ctx.rewards?.left === 1 ? ctx.rewards.next?.id : null,
        card: mine && !!card && card.day !== clock.dayKey(),
        minutes: (clockwork() - came) / 60,
      };
    }
    const fresh = (id) => book.said[id] == null,
      may = (l, c) => fresh(l[0]) && (c.n || !l[2].includes('{n}')) && (!l[3] || l[3](c));
    const choose = (list, c) => {
      const all = list.filter((l) => may(l, c)),
        top = Math.max(0, ...all.map(rank));
      return all.length ? oneOf(all.filter((l) => rank(l) === top)) : null;
    };

    function speak(l, c, more = {}) {
      const [id, who, text] = l,
        k = amount(l)?.(c) ?? '',
        count = typeof k === 'number' ? inWords(k) : k,
        word = { k: count, K: count && count[0].toUpperCase() + count.slice(1), ...more, n: apart(c.n), o: apart(c.o) };
      book.said[id] = today();
      spoken++;
      next = clockwork() + (also ? SECOND : between(spoken > ENOUGH ? RARELY : LATER));
      keep();
      ctx.say(
        text.replace(/\{(\w)\}/g, (_, q) => word[q] ?? ''),
        { who },
      );
      return true;
    }
    const heard = ({ text, kind, seconds } = {}) => {
      if (kind === 'sound') return;
      last = clockwork();
      until = Math.max(until, last) + (seconds || reading(String(text ?? ''))) + 0.5;
    };
    const quiet = () => polite.quiet() && clockwork() > until;
    const reply = (kind, { within = 20, ...more } = {}) => {
      if (!book) return;
      const l = choose(REPLIES[kind] || [], moment());
      if (l) want = { l, more, from: clockwork() + (kind === 'shake' ? 3.5 : 0.5), to: clockwork() + within };
    };
    ctx.voices = {
      get last() {
        return last;
      },
      hush(seconds = 60) {
        next = Math.max(next, clockwork() + seconds);
        last = Math.max(last, clockwork() + seconds - APART);
      },
      reply,
    };

    /** The first word. It waits for what a newcomer must know: how to move. */
    function greet(now) {
      if (now > came + 70 || ctx.rewards?.fresh.length) {
        greeting = false; // a gift has words of its own
        next = Math.min(next, Math.max(now, came) + between(LATER));
        return;
      }
      const c = moment();
      if (now < came + (c.first ? 3 : c.mine ? 2.2 : 15) || !quiet() || (!c.mine && now - last < APART)) return;
      greeting = false;
      let said = false;
      also = null;
      for (let i = 0; i < GREETINGS.length && !also && (c.mine || !i) && (!said || i < TODAY); i++) {
        const l = choose(GREETINGS[i], c);
        if (l && said) also = l;
        else if (l) said = speak(l, c);
      }
      if (also) next = now + SECOND;
      else if (next === Infinity) next = now + between(LATER);
    }
    /** Nothing else is going on: who has something to say? */
    function idle(c) {
      if (also) {
        const l = also;
        also = null;
        return speak(l, c);
      }
      const { night } = ctx.rota,
        h = c.night && ctx.rota.out && book.night !== night ? ctx.rota.hint?.() : null;
      if (h && fresh(h.text)) {
        book.night = night;
        return speak([h.text, h.who, h.text], c);
      }
      const l = choose(IDLE, c);
      if (l && rank(l)) return speak(l, c);
      if (!riddle && c.mine && clockwork() - came > 140) {
        // one riddle a visit, about something that is there to be found now
        const all = ctx.eggs.catalog.filter((e) => !ctx.eggs.found.has(e.id) && fresh(`riddle-${e.id}`) && !NOT_NOW[e.id]?.(c)),
          e = all.length ? oneOf(all) : null,
          by = e && (choose(LETTERS, c) ?? oneOf(LETTERS.filter((q) => c.n || !q[2].includes('{n}')))); // the riddle is new, even if the messenger is not
        if (by) {
          riddle = true;
          book.said[`riddle-${e.id}`] = today();
          return speak(by, c, { r: e.riddle });
        }
      }
      if (l) return speak(l, c);
      next = clockwork() + 240;
      return false;
    }

    const off = [
      bus.on('say', heard),
      bus.on('entered', () => {
        open();
        came = clockwork();
        greeting = !ctx.flags.still && !ctx.flags.egg;
        next = ctx.flags.egg ? came + 60 : Infinity;
      }),
      bus.on('memory:cleared', () => book && ctx.entered && open()),
      bus.on('trodden', ({ dawn } = {}) => reply(dawn ? 'dawn' : 'roof', { within: 16 })),
      bus.on('shake', ({ strength = 1 } = {}) => {
        if (!book || strength < 0.45) return;
        if (ctx.shaker.total === 50) reply('many', { within: 60 });
        else if (Math.random() < 0.4) reply('shake', { within: 14 });
      }),
    ];
    return {
      update(dt) {
        if (!book || (wait -= dt) > 0) return;
        wait = 0.4;
        const now = clockwork();
        // the lights come on while somebody is looking (by the clock's sun, not by one that has been borrowed)
        const a = sky.sunAlt;
        if (a != null && !sky.shifted && clock.scrubHours == null) {
          if (alt != null && alt - a < 1 && alt > -3 && a <= -3) reply('dusk', { within: 240 });
          alt = a;
        } else alt = null;
        if (greeting) return greet(now);
        if (want) {
          if (now > want.to) want = null;
          else if (now > want.from && now - last > APART && quiet()) {
            const { l, more } = want;
            want = null;
            speak(l, moment(), more);
          }
          return;
        }
        if (now > next && now - last > APART && quiet()) idle(moment());
      },
      dispose() {
        polite.dispose?.();
        for (const f of off) f?.();
      },
    };
  },
};
