import { atText } from '../ui/when.js';
import { installWord } from '../ui/fortune/word.js';
import { manners } from './manners.js';
import { Hats } from './words/hats.js';
import { IDS, hear, read } from './words/lexicon.js';
import { StarName } from './words/starname.js';
import { toGlobe } from './vote/views.js';

// Words that are answered. Type on the page, outside any field: what people here shout when things go well, the name of the team, a greeting, a place, one's own
// name. On a phone there is "Say a word" under More. The spellings are in words/lexicon.js.
//   ctx.systems.words.say(text)    answers if it knows the word: returns its id, or null
//   event 'word' { id }            secret: say-the-word
// Letters count only when they follow each other quickly. Letter shortcuts wait for a letter that stands alone (ui/lens/hotkey.js), so neither gets in the way
// of the other. Nothing is swallowed here.
const GAP = 1100, // ms: the longest pause between two letters, as pressed, not as a busy machine gets round to them
  SLOW = 620; //     ms to wait for the rest of a longer word

export default {
  id: 'words',
  order: 71,
  init(ctx) {
    const { bus, clock } = ctx,
      may = manners(ctx),
      hats = new Hats(ctx),
      stars = new StarName(ctx),
      timers = new Set(),
      told = {};
    const name = () => ctx.visitor?.firstName || (ctx.owner?.mine !== false && ctx.owner?.firstName) || '',
      to = () => (name() ? `, ${name()}` : '');
    const later = (s, f) => {
      const id = setTimeout(() => {
        timers.delete(id);
        f();
      }, s * 1000);
      timers.add(id);
    };
    const wait = (s) => new Promise((r) => later(s, r));
    const say = (text, who = 'narrator', o) => ctx.say(text, { who, fresh: 12, ...o }),
      pick = (id, ...list) => list[(told[id] = (told[id] ?? -1) + 1) % list.length],
      play = (n, o) => ctx.audio.play(n, o),
      night = () => (ctx.sky.sunAlt ?? 0) < -4,
      act = (id) => ctx.touch.get(id)?.act?.(ctx, 'word');
    /** Go and look, but only from far off and only when nobody else has the camera. What is to be seen begins on arrival, or soon anyway. */
    const visit = (id, then) => {
      const t = ctx.touch.get(id),
        far = t && !ctx.ceremony.busy && ctx.rig.distanceTo(t.at) > 7;
      let done = !then;
      const begin = () => {
        if (done) return;
        done = true;
        then();
      };
      if (far) {
        Promise.resolve(ctx.rig.focusOn(id)).then(begin);
        later(5, begin);
      } else later(0.08, begin);
    };
    /** The whole plaza at once, and enough sky over it for what is thrown. On a phone from nearer by, or a hat would be a crumb. */
    const plaza = () => {
      const tall = ctx.camera.aspect < 0.8;
      return ctx.rig.flyTo({ at: [0.5, tall ? -1.25 : -1.75, 3.4], dist: tall ? 6.2 : 7, az: 0.03, el: tall ? 0.1 : 0.16, seconds: 2.4 });
    };

    // ---- the one that is a secret -----------------------------------------------------------------------------------------------------------
    let shouting = false;
    async function yahoo() {
      if (shouting) return;
      shouting = true;
      const stage = ctx.ceremony.begin('say-the-word', 14);
      play('whoop', { gain: 0.9, caption: 'Yahoo!' });
      if (stage) {
        toGlobe(ctx);
        plaza();
      }
      await wait(0.55);
      say('Yaaaahoo!', 'crowd', { seconds: 2.6 });
      ctx.dome.crowd.cheer(1);
      await wait(stage && !ctx.calm ? 0.75 : 0.2);
      hats.toss({ narrow: ctx.camera.aspect < 0.8 });
      ctx.voices?.hush(30);
      ctx.discover('say-the-word');
      ctx.marquee.say(['YAHOO!'], 14);
      ctx.bears.wave();
      later(0.7, () => play('whoop', { gain: 0.7, rate: 1.12, caption: '' }));
      later(1.5, () => ctx.hat.tip());
      later(2, () => ctx.horse.nicker());
      later(2.6, () => play('whoop', { gain: 0.5, rate: 0.9, caption: '' }));
      later(3.2, () =>
        say(pick('yahoo', 'Everybody will find their own hat again. Nobody knows how.', 'The horse said it too, in her way.')),
      );
      await wait(6.4);
      ctx.ceremony.end('say-the-word');
      shouting = false;
    }

    // ---- the others -------------------------------------------------------------------------------------------------------------------------
    const ANSWERS = {
      yahoo,
      flames() {
        const { crowd } = ctx.dome;
        crowd.fill(1, 1.5);
        crowd.wear('red');
        crowd.cheer(1);
        ctx.tower.flame(true, 30);
        play('organ', { at: ctx.dome.at, gain: 0.5 });
        later(24, () => crowd.wear(null));
        say(pick('flames', 'It was in.', 'Go Flames go.', 'Somebody says it here every day. It was in.'), 'crowd');
      },
      goal() {
        ctx.dome.horn();
        ctx.dome.crowd.cheer(1);
        ctx.dome.board(['GOAL'], 6);
        ctx.marquee.say(['GOAL!'], 14);
        say(
          pick('goal', 'Goal for Calgary, scored by somebody with a keyboard.', 'And another one. The goalie would like a word with you.'),
          'announcer',
        );
      },
      howdy() {
        visit('hidy', () => ctx.bears.wave());
        say(
          pick('howdy', 'Howdy says hidy. Hidy says howdy. They can do this all day.', 'Howdy. It works on everybody here, at any hour.'),
        );
      },
      hello() {
        const h = clock.hours();
        play('hat.tip', { gain: 0.5 });
        ctx.hat.tip();
        say(`${h < 4 || h >= 17 ? 'Good evening' : h < 12 ? 'Good morning' : 'Good afternoon'}${to()}. The hat says so too.`);
      },
      oki() {
        play('chime', { gain: 0.35 });
        say('Oki. That is hello in Blackfoot, and a good word to know around here.');
      },
      giddyup() {
        ctx.wagons.race();
        ctx.horse.nicker();
        say(pick('giddyup', 'You heard the visitor. Wagons!', 'Again? They have only just sat down to supper.'), 'announcer');
      },
      whoa() {
        ctx.horse.nicker();
        say('The horse was standing still already. She takes full credit.');
      },
      chinook() {
        ctx.weather.chinook(45);
        say('Say it, and it blows. Mind your hat.');
      },
      stampede() {
        ctx.wheel.write('YAHOO', 12);
        ctx.marquee.say(['STAMPEDE', 'ALL YEAR', 'IN HERE'], 24);
        if (night()) ctx.fireworks.show(9);
        else play('klaxon', { gain: 0.5 });
        toGlobe(ctx);
        ctx.rig.home();
        say('Out there it is ten days in July. In here nobody has ever taken the bunting down.');
      },
      eightyeight() {
        ctx.tower.flame(true, 40);
        visit('hidy', () => ctx.bears.dance());
        say(
          pick(
            'eightyeight',
            'Sixteen days in February, and the whole town stayed up past its bedtime.',
            '1988. They have not forgotten a single step.',
          ),
        );
      },
      moosejaw() {
        say(pick('moosejaw', 'Nothing happens. But it was nice of you to mention it.', 'Still nothing. It is a very relaxed place.'));
      },
      sorry() {
        ctx.bears.look?.(null);
        say('Sorry.', 'hidy', { seconds: 2.2 });
        say('No, I am sorry.', 'howdy', { seconds: 2.6 });
        say('This may take a while.');
      },
      thanks() {
        visit('horse', () => ctx.horse.bow(ctx.camera.position.toArray()));
        say(pick('thanks', 'You are welcome. The horse bows. She was brought up well.', 'Any time.'));
      },
      please() {
        visit('hat', () => ctx.hat.tip());
        say(pick('please', 'It does that for anybody who asks nicely.', 'There. This one was for you.'));
      },
      snow() {
        ctx.snow.blizzard(16);
        say(pick('snow', 'It was about to anyway.', 'You could have asked for anything.'));
      },
      pancakes() {
        visit('griddle', () => act('griddle'));
        say(pick('pancakes', 'Coming up. How many? Never mind, that was not a real question.', 'There is always one more.'), 'cook');
      },
      coyote() {
        visit('coyote', () => ctx.coyote.howl());
        say(pick('coyote', 'You called? I was in the middle of something. It was a nap.', 'That is me. Did you bring anything?'), 'coyote');
      },
      magpie() {
        ctx.magpie.cry();
        say(pick('magpie', 'Second. By twenty points. I hardly ever mention it.', 'Was that something shiny?'), 'magpie');
      },
      horse() {
        ctx.horse.nicker();
        visit('horse');
        say(pick('horse', 'Yes? If it is about a carrot, yes.', 'That is my name. It is also a coin.'), 'horse');
      },
      vote() {
        const ballot = ctx.owner?.mine !== false ? ctx.me?.ballot : null;
        if (clock.turned) say('The hat has gone round. The count is open, and everybody may look at it.');
        else if (ballot) say(`Your ballot is in the hat${to()}. It is in good company.`);
        else if (ctx.ui.has('vote')) ctx.ui.open('vote');
      },
      calgary() {
        ctx.dome.ring();
        say(pick('calgary', 'That is here.', 'You said it. The lamps know their name.'));
      },
      mohkinstsis() {
        visit('river');
        say('Mohkinstsis. The elbow, where the two rivers meet. People have met here for a very long time.');
      },
      dome() {
        ctx.dome.ring();
        ctx.dome.crowd.cheer(0.6);
        say(pick('dome', 'It heard you. Look at the lamps.', 'Everybody here can draw it in one line. You could try, on the glass.'));
      },
      newyear() {
        const left = clock.msToChangeover(),
          days = Math.floor(left / 864e5),
          { month, day } = clock.monthDay();
        if (left > 0)
          return say(
            days
              ? `Not yet. Hold that thought for ${days === 1 ? 'one more day' : `${days} more days`}.`
              : 'Not yet. Hold that thought until midnight.',
          );
        play('bell.sleigh', { gain: 0.5 });
        if (month !== 1 || day > 15) return say(`Happy New Year${to()}. A little late, but it keeps.`);
        ctx.snow.gold(9);
        say(`Happy New Year${to()}. The same to you, and to whoever is standing next to you.`);
      },
      train() {
        ctx.train.pass();
        say('Stand behind the yellow line, please. Thank you. That was lovely.', 'conductor');
      },
      bow(word) {
        if (word.startsWith('elbow')) {
          visit('river');
          return say('That one is a river too. Please keep yours off the table.');
        }
        visit('horse', () => ctx.horse.bow(ctx.camera.position.toArray()));
        say('The river rhymes with snow. The horse has understood the other one.');
      },
      rockies() {
        visit('rockies');
        ctx.hawk.cry();
        say('They heard you. It takes a moment, they are an hour away.');
      },
      tower() {
        visit('tower-top', () => ctx.tower.flame(true, 40));
        say('There. That can be seen from a long way off.');
      },
      edmonton() {
        ctx.dome.crowd.cheer(0.3);
        say(pick('edmonton', 'We can hear you, you know.', 'You are welcome here. Leave the jersey in the car.'), 'crowd');
      },
      gingerbeef() {
        say('Ginger beef was invented here. So was the Caesar. We do not like to brag.');
      },
      eh() {
        say('Eh?', 'crowd', { seconds: 2.4 });
      },
      night() {
        ctx.tower.flame(true, 60);
        say(
          night()
            ? `Good night${to()}. We will leave the Tower on for you.`
            : `Good night${to()}. It is the middle of the day, but you know best.`,
        );
      },
      love() {
        ctx.dome.ring();
        say('The globe has heard that. It is too shy to say it back, so it does this with the lamps.');
      },
      canada() {
        ctx.bears.wave();
        say('Somewhere a goose has just stood up a little straighter.');
      },
      help() {
        if (ctx.ui.has('about')) ctx.ui.open('about');
      },
      name: () => signature(name()),
    };

    /** The visitor's own name: it gets dark, the lamps on the rim run round once, and stars write it over the mountains. */
    async function signature(who) {
      if (!who || stars.on) return;
      const stage = ctx.ceremony.begin('name', 34),
        day = !night(),
        gloomy = (ctx.weather.mix?.gloom ?? 0) > 0.3,
        { kind } = ctx.weather;
      play('chime', { gain: 0.35, rate: 0.7 });
      if (day) ctx.sky.shift(21, ctx.calm ? 2 : 4.5);
      if (gloomy) ctx.weather.set('clear', 5);
      if (stage) {
        const c = ctx.camera;
        toGlobe(ctx);
        await (c.aspect < 1.05
          ? ctx.rig.home()
          : ctx.rig.flyTo({ at: [0, 0.5, 0], dist: 25, az: Math.atan2(c.position.x, c.position.z), el: 0.1, seconds: 3.4 }));
      } else if (day) await wait(3.2);
      ctx.dome.ring();
      await wait(0.8);
      await stars.write(who);
      later(6.4, () => say(pick('name', `${who}. A good name. The whole city can read it.`, `${who}. It looks well up there.`)));
      later(stars.seconds, () => {
        ctx.ceremony.end('name');
        if (day) ctx.sky.shift(null, 8);
        if (gloomy) ctx.weather.set(kind, 20);
      });
    }

    /** Answers a word that was heard. */
    function answer({ id, word }) {
      if (!['vote', 'help'].includes(id)) ctx.ui.close();
      ANSWERS[id]?.(word);
      bus.emit('word', { id });
      return id;
    }
    const speak = (text) => {
      const w = may.free() ? read(text, name()) : null;
      return w ? answer(w) : null;
    };

    // ---- the keyboard -----------------------------------------------------------------------------------------------------------------------
    let typed = '',
      last = -1e4,
      pending = 0;
    const field = (e) =>
      e.target?.closest?.(
        'input:not([type=range],[type=radio],[type=checkbox],[type=button]),textarea,select,[contenteditable=""],[contenteditable=true]',
      );
    const down = (e) => {
      if (!ctx.entered || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || field(e) || !/^[\p{L}\p{N}]$/u.test(e.key)) {
        if (e.key?.length === 1 && !" '’-!?,.".includes(e.key)) typed = '';
        return;
      }
      const now = e.timeStamp || performance.now();
      if (now - last > GAP) typed = '';
      last = now;
      typed = (typed + e.key).slice(-32);
      clearTimeout(pending);
      const w = hear(typed, name());
      if (!w) return;
      const go = () => {
        typed = '';
        if (may.free()) answer(w);
      };
      if (w.more) pending = setTimeout(go, SLOW);
      else go();
    };
    addEventListener('keydown', down, true);

    ctx.eggs.define('say-the-word', yahoo);
    const off = bus.on('entered', () => installWord(ctx, { say: speak, turned: () => clock.turned, when: () => atText(clock) }));

    return {
      say: speak,
      words: IDS,
      hats,
      stars,
      update(dt) {
        hats.update(dt);
        stars.update(dt);
      },
      dispose() {
        off?.();
        may.dispose?.();
        removeEventListener('keydown', down, true);
        for (const id of timers) clearTimeout(id);
        clearTimeout(pending);
        stars.dispose();
        hats.dispose();
      },
    };
  },
};
