import { h, bdi, slot } from '../dom.js';
import { CLAIM_DAYS } from '../../../shared/config.js';
import { possessive } from '../../../shared/names.js';
import { kept } from '../vote/ticket.js';
import { claimForm } from './claim.js';
import { ownGlobe } from './globe.js';
import './letter.css';

// The New Year letter. The hat has gone round and one name has come out of it: everybody gets post, and there are three kinds of it. Whoever was drawn hears
// it here, and says what should be in the globe that will be made only for them. The coyote brings the letter (ctx.post). Where there is no post, it opens by
// itself as soon as nothing else is going on.
//
//   ctx.ui.open('letter')     what fits: won, claim, sent, voted, missed, alone (a globe without a server, or an empty hat: nobody was drawn)
const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act }, text);
const many = (n, one, more) => `${n.toLocaleString('en-CA')} ${n === 1 ? one : more}`;
/** The day in Calgary, "January 31". */
const day = (ms) => new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long', timeZone: 'Etc/GMT+6' }).format(new Date(ms));
/** Seconds between two questions whether the hat has gone round. */
const AGAIN = [4, 8, 15, 30, 60, 120, 300];

export function installLetter(ctx) {
  const { bus, clock, store } = ctx;
  const own = () => ctx.owner?.mine !== false && !!store?.session,
    name = () => ctx.owner?.firstName || '',
    outcome = () => (own() ? (ctx.me?.outcome ?? null) : null);
  let now = null, // the open slip's api
    view = '',
    feted = false;

  // ---- the letters ---------------------------------------------------------------------------------------------------------------
  const count = (o) => many(o.voters, 'ballot', 'ballots'),
    votesFor = (o, use) => o.results.find((r) => r.use === use)?.votes ?? 0;
  const hello = () => slot('Happy New Year, {0}.', bdi(name()));
  const results = (cls = 'red') => button('See the results', () => ctx.ui.open('results'), cls);
  const lamp = (b) =>
    button('Show me my lamp', () => {
      ctx.ui.close('letter');
      ctx.systems.vote?.look();
    });
  const show = (v) => {
    now?.rebuild({ view: v });
    now?.el.querySelector('h2')?.focus({ preventScroll: true });
    if (now) now.body.scrollTop = 0;
  };

  /** The most beautiful one. */
  function won(el, api, o) {
    const b = ctx.me.ballot,
      at = store.counted === false ? clock.changeover : Date.parse(o.at), // the play without a server draws when somebody looks, and means midnight
      until = at + CLAIM_DAYS * 864e5,
      late = at > clock.changeover + 864e5, // the server was asleep at midnight, or somebody else was drawn first and has not answered
      globe = ownGlobe({ use: b?.use ?? 'own', plaque: o.claim.plaque || name(), lamps: o.voters });
    api.title('It is yours.');
    el.append(
      h(
        'p',
        { class: 'letter-lead' },
        slot(
          `{0}, ${
            ctx.memory.get('letter:other')
              ? 'the hat has gone round once more, and this time the one that turned to gold'
              : late
                ? 'the hat has gone round, and the one that turned to gold'
                : `the hat went round at midnight with ${count(o)} in it. The one that turned to gold`
          } was number ${b?.number ?? ''}.`,
          bdi(name()),
        ),
      ),
      h(
        'div',
        { class: 'letter-prize' },
        globe.el,
        h('div', { class: 'letter-gold', 'aria-hidden': 'true' }, h('span', { text: 'No.' }), h('b', { text: b?.number ?? '' })),
      ),
      h('p', { text: 'Now there will be one more snow globe in the world, made only for you. What belongs in it?' }),
      h(
        'p',
        {},
        button('Claim my globe', () => show('claim'), 'red'),
      ),
      h('p', {
        class: 'small faint',
        text:
          clock.now() < until
            ? `Take your time. The hat waits for you until ${day(until)}.`
            : `The hat was going to wait until ${day(until)}. It is still waiting, so please answer soon.`,
      }),
    );
    if (!feted) {
      feted = true;
      setTimeout(globe.shake, 900);
      ctx.audio.play('chime', { gain: 0.9, delay: 0.5 });
      ctx.snow.gold(60);
      ctx.fireworks.show(10);
      ctx.dome.crowd.cheer(1);
      ctx.wheel.write('*', 30); // a heart
      ctx.marquee.say(['IT IS YOURS', name().toUpperCase()], 90);
    }
  }
  function claim(el, api, o) {
    const globe = ownGlobe({ use: ctx.me.ballot?.use ?? 'own', plaque: o.claim.plaque || name(), lamps: o.voters });
    api.title('Your globe');
    el.append(
      globe.el,
      claimForm(ctx, {
        claim: o.claim,
        name: name(),
        plaque: globe.write,
        sent(next) {
          if (next) ctx.me.outcome = next;
          bus.emit('outcome', { outcome: ctx.me.outcome });
          ctx.snow.gold(20);
          show('sent');
        },
      }),
    );
  }
  function sent(el, api, o) {
    const c = o.claim,
      gone = !c.plaque; // whoever makes it has thrown the claim away, because the globe has been sent
    api.title(gone ? 'Your globe is out in the world' : 'Thank you. We have it all.');
    if (gone) {
      el.append(
        ownGlobe({ use: ctx.me.ballot?.use ?? 'own', plaque: name(), lamps: o.voters }).el,
        h('p', { text: 'We hope it snows in there every time you want it to.' }),
        h('p', {}, results('')),
      );
      return;
    }
    el.append(
      ownGlobe({ use: ctx.me.ballot?.use ?? 'own', plaque: c.plaque, lamps: o.voters }).el,
      h('p', { text: 'Somebody will write to you, and then your globe gets made.' }),
      h(
        'dl',
        { class: 'letter-list' },
        h('dt', { class: 'kicker', text: 'In it' }),
        h('dd', { class: 'hand', dir: 'auto', text: c.inside || 'The Dome, and snow' }),
        h('dt', { class: 'kicker', text: 'On the plaque' }),
        h('dd', { class: 'hand', dir: 'auto', text: c.plaque }),
      ),
      h('p', {
        class: 'small',
        text: c.shown ? 'The others can read your first name beside the results.' : 'Nobody else hears that it was you.',
      }),
      h(
        'p',
        { class: 'letter-acts' },
        button('Put something right', () => show('claim')),
        results(''),
      ),
    );
  }

  function voted(el, api, o) {
    const b = ctx.me.ballot,
      others = b ? votesFor(o, b.use) - 1 : 0,
      same =
        others < 1
          ? b?.use === 'own'
            ? 'Nobody else dropped in an idea of their own. Keep yours.'
            : 'You were the only one behind that door. Somebody has to be first.'
          : b.use === 'own'
            ? `${many(others, 'other person', 'others')} dropped in an idea of their own, too.`
            : `${many(others, 'other person', 'others')} chose the same door.`;
    ctx.memory.set('letter:other', true); // should their own name come out after all, the letter says that this is news
    api.title('Thank you for your vote');
    el.append(
      h('p', { class: 'letter-lead' }, hello()),
      h(
        'p',
        {},
        o.winner
          ? slot(
              `The hat went round at midnight with ${count(o)} in it. The one that turned to gold was {0}.`,
              bdi(possessive(o.winner.firstName)),
            )
          : `The hat went round at midnight with ${count(o)} in it. One turned to gold, and this time it was somebody else’s.`,
      ),
      b ? kept(b) : '',
      h('p', { text: `${b ? `${same} Lamp ${b.number} stays on. ` : ''}The Dome has a whole new year ahead of it.` }),
      h('p', { class: 'letter-acts' }, results(), b ? lamp(b) : null),
    );
  }
  function missed(el, api, o) {
    const fresh = !(+new Date(ctx.owner?.since ?? NaN) < clock.changeover);
    api.title(fresh ? 'What happened at midnight' : 'A letter from the Dome');
    el.append(
      h('p', { class: 'letter-lead' }, hello()),
      h('p', {
        text: `The great white hat went round with ${count(o)} in it. The question was what the Saddledome could be next, and people had ideas.`,
      }),
      h(
        'p',
        {},
        o.winner
          ? slot('One name came out of the hat: {0}.', bdi(o.winner.firstName))
          : 'One name came out of the hat, and a letter is waiting for whoever it belongs to.',
      ),
      h('p', { text: 'The twelve doors stay open. Have a look at what people chose, and walk in.' }),
      h('p', {}, results()),
    );
  }
  /** No server, or not one ballot: no draw. */
  function alone(el, api, o) {
    const b = ctx.me.ballot;
    api.title('A letter from the Dome');
    el.append(
      h('p', { class: 'letter-lead' }, hello()),
      b
        ? h('p', {
            text: 'This globe runs in your browser alone, so there was one ballot in the hat, and it won. A clear result.',
          })
        : h('p', {
            text: `${
              store.counted === false ? 'This globe runs in your browser alone, so the' : 'Nobody had dropped a ballot in, so the'
            } hat was very quiet at midnight. The twelve doors are open to you all the same.`,
          }),
      b ? kept(b) : '',
      h('p', {
        text: b
          ? `Lamp ${b.number} stays on, and the Dome has a whole new year ahead of it.`
          : 'The Dome has a whole new year ahead of it.',
      }),
      h('p', { class: 'letter-acts' }, b ? lamp(b) : results()),
    );
  }

  const views = { won, claim, sent, voted, missed, alone };
  /** There will be no draw, and nothing to wait for. */
  const nobody = (o) => store.counted === false || !o.voters;
  function choice(asked) {
    const o = outcome();
    if (!o) return '';
    if (!o.drawn) return nobody(o) ? 'alone' : '';
    if (o.you !== 'won') return o.you;
    return ['won', 'claim', 'sent'].includes(asked) ? asked : o.claim.sentAt ? 'sent' : 'won';
  }
  ctx.ui.define('letter', {
    title: 'A letter from the Dome',
    kicker: () => (name() ? `For ${name()}` : 'New Year’s post'),
    className: 'letter-slip',
    build(el, data, api) {
      now = api;
      view = choice(data?.view);
      api.el.dataset.view = view;
      if (!view) {
        el.append(
          h('p', {
            text: clock.turned
              ? 'The hat is still going round. Your letter comes as soon as a name is out of it.'
              : 'There is no letter yet. On New Year’s Eve the hat goes round, and after that everybody gets post.',
          }),
        );
        return;
      }
      views[view](el, api, outcome());
      read();
    },
    onClose() {
      now = null;
      view = '';
    },
  });
  /** It has been opened. The coyote need not bring it again, on whatever device. */
  function read() {
    const o = outcome();
    if (!o || o.readAt) return;
    o.readAt = new Date(clock.now()).toISOString();
    Promise.resolve(store.letterRead()).catch(() => {});
  }

  // ---- the post --------------------------------------------------------------------------------------------------------------------
  const open = () => ctx.ui.open('letter');
  let sentOut = null, // which draw the coyote has been told of
    tries = 0,
    timer = 0;
  const quiet = () => ctx.entered && !document.hidden && !ctx.ceremony.busy && !ctx.ui.panel && !ctx.walk.busy;
  /** Never into the middle of midnight. And without a coyote as soon as nothing else is going on either. */
  function send(read) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const c = ctx.systems.changeover;
      if (c?.due || c?.on || (!ctx.systems.post && !quiet())) send(read);
      else if (ctx.systems.post) ctx.post.put({ id: 'draw', kind: 'letter', title: 'From the Dome, about the hat', open, read });
      else open();
    }, 1800);
  }
  function deliver() {
    if (!clock.turned || !own()) return;
    const o = outcome();
    if (!o || (!o.drawn && !nobody(o))) return ask();
    if (sentOut === o.at) return;
    // read once, on whatever device, is enough, but whoever was drawn is asked again on every visit until they have answered
    const read = !!o.readAt && (o.you !== 'won' || !!o.claim.sentAt);
    if (read && !ctx.systems.post) return;
    sentOut = o.at;
    send(read);
  }
  /** The year has turned and nobody has been drawn yet: that takes the server a moment, or the line is down. */
  function ask() {
    clearTimeout(timer);
    timer = setTimeout(
      async () => {
        if (!document.hidden && !ctx.systems.changeover?.on) {
          tries++;
          await ctx.ui.refresh();
        }
        deliver();
      },
      AGAIN[Math.min(tries, AGAIN.length - 1)] * 1000,
    );
  }
  bus.on('outcome', deliver);
  bus.on('changeover:done', deliver);
  bus.on('day', () => clock.turned && !outcome() && own() && ctx.ui.refresh());
  addEventListener('online', () => {
    tries = 0;
    deliver();
  });
  // a guest’s page begins without knowing anything of New Year
  if (clock.turned && own()) {
    if (outcome()) deliver();
    else ctx.ui.refresh().then(deliver);
  }
}
