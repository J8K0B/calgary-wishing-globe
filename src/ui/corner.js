import { h, bdi, slot } from './dom.js';
import { icon } from './icons.js';
import { domeCut } from './dome.js';
import { fromWall } from '../core/clock.js';
import { whenText, spokenCountdown, calendarFile } from './when.js';
import './corner.css';

// A ticket stub at the edge: whose globe this is, how long until New Year in Calgary, and how many lamps burn on the rim, one for every vote.
// The note behind it says more. The browser's tab counts the hours too.
const SITE = 'Calgary Wishing Globe';
const DAYS = 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '),
  MONTHS = 'January February March April May June July August September October November December'.split(' ');
/** Who is out tonight (ctx.rota), for those who read the note. */
const TONIGHT = {
  bears: 'Tonight Hidy and Howdy skate on the plaza.',
  hound: 'Tonight the hound walks his rounds about the Dome.',
  roper: 'Tonight somebody is roping under the lights, over by the horses.',
  train: 'Tonight the CTrain wears its holiday lights.',
  coyotes: 'Tonight three coyotes sing on the hill.',
  balloon: 'Tonight a hot-air balloon drifts past the Tower.',
};
const many = (n) => n.toLocaleString('en-CA');
const lampWords = (n) => (n == null ? '' : n === 0 ? 'No lamp is lit yet' : n === 1 ? 'One lamp is lit' : `${many(n)} lamps are lit`);

export function createCorner(ctx, shell, slips) {
  const { clock, bus } = ctx;
  const name = h('span', { class: 'corner-name' }),
    when = h('span', { class: 'corner-when' }),
    lit = h('span', { class: 'corner-lamps' });
  const line = h(
    'button',
    { class: 'corner-line paper', 'data-edge': 'r', type: 'button', onclick: () => slips.toggle('year') },
    name,
    when,
    lit,
  );
  const box = h('div', { class: 'corner', role: 'region', 'aria-label': 'This globe and New Year' }, line);
  shell.append(box);
  let shown = '',
    timer = 0,
    voters = null;
  /** The greeting stands until the middle of January. After that the season has the line, if the calendar keeps one, or else the year. */
  const late = () => clock.now() >= fromWall(2027, 1, 16);
  const motto = () => (!late() ? 'Happy New Year' : ctx.season?.name || `Calgary, ${clock.monthDay().year}`);
  const today = () => {
    const { month, day, weekday } = clock.monthDay();
    return `${DAYS[weekday]}, ${MONTHS[month - 1]} ${day}`;
  };

  function tick() {
    clearTimeout(timer);
    const turned = clock.turned,
      text = turned ? motto() : clock.countdown(),
      ms = clock.msToChangeover();
    if (text !== shown) {
      shown = text;
      document.title = `${text} · ${SITE}`;
      when.replaceChildren(
        ...(turned
          ? [text]
          : ['New Year in ', h('b', { 'aria-hidden': 'true', text }), h('span', { class: 'vh', text: spokenCountdown(clock) })]),
      );
      if (turned && slips.panel === 'year') slips.rebuild('year');
    }
    if (slips.panel === 'year') count?.();
    // to the next whole second, or minute while days are left; past the end there is nothing more to count
    if (!turned) timer = setTimeout(tick, ms > 3.6e6 && slips.panel !== 'year' ? Math.min(30000, (ms % 60000) + 20) : (ms % 1000) + 15);
  }
  function lamps(n) {
    if (Number.isFinite(n)) voters = n;
    lit.textContent = lampWords(voters);
    lit.hidden = voters == null;
  }
  bus.on('owner', (o) => {
    name.replaceChildren(...slot('{0}’s globe', bdi(o.firstName)));
  });
  bus.on('vote:count', ({ voters: n }) => lamps(n));
  bus.once('entered', async () => {
    if (voters == null) lamps(ctx.systems.vote?.voters ?? (await ctx.store?.stats?.().catch(() => null))?.voterCount);
  });
  lamps();

  let count = null; // refreshes the numbers in the open note
  slips.define('year', {
    title: () => (clock.turned ? motto() : 'New Year in Calgary'),
    kicker: today,
    build(el) {
      count = null;
      const mine = ctx.owner?.mine !== false,
        ballot = mine ? ctx.me?.ballot : null,
        art = domeCut({ lamps: voters ?? 0 });
      const news = h('p', { class: 'small' }),
        more = [
          ctx.season?.id && !(late() && clock.turned) ? `${ctx.season.name}. ${ctx.season.meaning}` : '',
          TONIGHT[ctx.rota?.tonight],
        ].filter(Boolean);
      news.textContent = more.join(' ');

      if (clock.turned) {
        el.append(
          h('div', { class: 'turning done' }, art),
          h('p', {
            text: !late()
              ? 'It is 2027 in Calgary. The ballots flew up over the Dome, and the count is open.'
              : ctx.season?.meaning || 'The count was opened at New Year. Everyone may look at it.',
          }),
          h('p', { text: voters ? `${lampWords(voters)} on the rim. They stay on.` : 'The lamps on the rim stay on.' }),
          ...(more.length ? [news] : []),
          h(
            'p',
            { class: 'acts' },
            slips.has('results')
              ? h('button', { class: 'btn red', type: 'button', onclick: () => slips.open('results'), text: 'See the count' })
              : null,
            mine && !late() && slips.has('share')
              ? h('button', {
                  class: 'btn',
                  type: 'button',
                  onclick: () => slips.open('share', { view: 'card' }),
                  text: 'Send a New Year card',
                })
              : null,
          ),
        );
        return;
      }
      const nums = [0, 1, 2, 3].map(() => h('b', { text: '0' })),
        units = ['day', 'hour', 'minute', 'second'],
        names = units.map(() => h('span'));
      const cells = nums.map((n, i) => h('div', {}, n, names[i]));
      count = () => {
        const s = Math.max(0, Math.floor(clock.msToChangeover() / 1000)),
          v = [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
        v.forEach((x, i) => {
          const t = String(x);
          if (nums[i].textContent === t && names[i].textContent) return;
          nums[i].textContent = t;
          names[i].textContent = x === 1 ? units[i] : `${units[i]}s`;
        });
        cells[0].hidden = !v[0];
        cells[3].hidden = !!v[0]; // seconds only on the last day
      };
      count();
      const draw = ctx.store?.counted !== false; // a globe without a server, or a guest's, has a count but no draw
      el.append(
        h(
          'div',
          { class: 'turning' },
          h('div', { class: 'turn', role: 'timer', 'aria-label': `New Year in ${spokenCountdown(clock)}` }, cells),
          art,
        ),
        h('p', {
          text: `${whenText(clock)} the ballots fly up over the Dome${
            draw
              ? ', the count is opened, and one name comes out of the hat. That person gets a snow globe made only for them.'
              : ' and the count is opened.'
          }`,
        }),
        h('p', {
          text: ballot
            ? `Your ballot, number ${many(ballot.number)}, is in there.${voters > 1 ? ` So are ${voters === 2 ? 'one other' : `${many(voters - 1)} others`}.` : ''}`
            : voters
              ? `${voters === 1 ? 'One ballot is' : `${many(voters)} ballots are`} in the hat, and every one lights a lamp on the rim.`
              : 'Every ballot lights a lamp on the rim of the Dome.',
        }),
        ...(more.length ? [news] : []),
        h(
          'div',
          { class: 'remind' },
          mine && !ballot && slips.has('vote')
            ? h('button', { class: 'btn red', type: 'button', onclick: () => slips.open('vote'), text: 'Take a ballot' })
            : null,
          h('button', { class: 'btn', type: 'button', onclick: remind }, icon('remind', 24), 'Remind me'),
          h('span', { class: 'small faint', 'data-told': '', text: 'A file for your own calendar.' }),
        ),
      );
      tick();
    },
    onClose() {
      count = null;
      tick();
    },
  });

  /** The plain address of the page: it opens the visitor's own globe, also when they are looking into a friend's. */
  function remind(e) {
    const page = new URL('.', location.href).href,
      blob = new Blob([calendarFile(clock, page)], { type: 'text/calendar;charset=utf-8' }),
      url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'new-year-in-calgary.ics' });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    const told = e.currentTarget.parentElement.querySelector('[data-told]');
    told.textContent = 'Saved. Open the file to add it to your calendar.';
    ctx.ui.announce('Calendar file saved.');
  }

  /** The strip a friend sees: whose globe this is, and the way to one's own. */
  let strip = null;
  function visiting(owner, start) {
    strip?.remove();
    strip = null;
    if (!owner || owner.mine) return;
    strip = h(
      'div',
      { class: 'visiting paper', 'data-edge': 'r' },
      h('p', {}, slot('You’re looking into {0}’s globe.', bdi(owner.firstName))),
      h(
        'button',
        { class: 'btn', type: 'button', onclick: start },
        ctx.store?.session ? 'Back to your own' : 'Start your own',
        icon('next', 20),
      ),
    );
    box.append(strip);
  }
  for (const e of ['changeover', 'changeover:done', 'day', 'season']) bus.on(e, tick);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) tick();
  });
  tick();
  return { el: box, line, tick, visiting };
}
