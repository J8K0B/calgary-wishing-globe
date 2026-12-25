import { h, s, ja, bdi, slot } from './dom.js';
import { icon, ink } from './icons.js';
import { whenText, spokenCountdown, calendarFile } from './when.js';
import './corner.css';

// One quiet line at the edge: when the year turns, and why to come back. The browser tab says it too.
const SITE = 'Fuji Wishing Globe';

export function createCorner(ctx, shell, slips) {
  const { clock, bus } = ctx;
  const line = h('button', { class: 'corner-line paper', 'data-edge': 't r b', type: 'button', onclick: () => slips.toggle('year') });
  const box = h('div', { class: 'corner', role: 'region', 'aria-label': 'When the year turns' }, line);
  shell.append(box);
  let shown = '',
    timer = 0;
  /** What the line says once the year has turned: the greeting while the pines stand at the gates, to the middle of January; then the season, if one is kept, or else the year. */
  const late = () => clock.date() >= new Date(2027, 0, 16);
  const motto = () =>
    !late()
      ? ['謹賀新年', 'kinga shinnen', 'Happy New Year']
      : ctx.season?.id
        ? [ctx.season.jp, ctx.season.reading, ctx.season.name]
        : ['未年', 'hitsuji-doshi', 'Year of the Sheep'];

  function tick() {
    clearTimeout(timer);
    const turned = clock.turned,
      words = turned && motto(),
      text = turned ? words[0] : clock.countdown(),
      ms = clock.msToChangeover();
    if (text !== shown) {
      shown = text;
      document.title = `${text} · ${SITE}`;
      line.replaceChildren(
        h('i', { class: 'dot' }),
        turned
          ? h('span', { class: 't' }, ja(words[0], words[1]), ` ${words[2]}`)
          : h(
              'span',
              { class: 't' },
              'The year turns in ',
              h('b', { 'aria-hidden': 'true', text }),
              h('span', { class: 'vh', text: spokenCountdown(clock) }),
            ),
      );
      if (turned && slips.panel === 'year') slips.rebuild('year');
    }
    if (slips.panel === 'year') count?.();
    // to the next whole second, or minute while days are left; past the end there is nothing more to count
    if (!turned) timer = setTimeout(tick, ms > 3.6e6 && slips.panel !== 'year' ? Math.min(30000, (ms % 60000) + 20) : (ms % 1000) + 15);
  }

  let count = null; // refreshes the numbers in the open note
  slips.define('year', {
    title: () => (!clock.turned ? 'The year turns' : late() ? motto()[2] : 'The year has turned'),
    build(el) {
      count = null;
      if (clock.turned) {
        const [jp, reading] = motto(),
          about = !late()
            ? 'respectful greetings for the New Year. 2027 is the Year of the Sheep.'
            : ctx.season?.id
              ? ctx.season.meaning
              : 'the Year of the Sheep, which 2027 is from its first day to its last.';
        el.append(
          h('p', { class: 'greeting-ja', lang: 'ja', text: jp }),
          h('p', {}, h('i', { class: 'yomi', text: reading[0].toUpperCase() + reading.slice(1) }), `: ${about}`),
          h('p', {
            text: 'The horse has handed the year to the sheep and lives in a painting now. If someone shares your wish, a second plaque hangs beside yours at the ema rack, tied to it with red thread.',
          }),
          h('p', { class: 'faint', text: 'A new wish may find its match by tomorrow. The fox keeps the notes.' }),
          ...(ctx.owner?.mine === false || late()
            ? []
            : [
                h(
                  'p',
                  {},
                  h('button', {
                    class: 'btn',
                    type: 'button',
                    onclick: () => slips.open('share', { view: 'card' }),
                    text: 'Send a New Year card',
                  }),
                ),
              ]),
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
      el.append(
        h(
          'div',
          { class: 'turning' },
          h('div', { class: 'turn', role: 'timer', 'aria-label': `The year turns in ${spokenCountdown(clock)}` }, cells),
          yearThread(matchMedia('(orientation: landscape)').matches ? 190 : 72),
        ),
        h('p', { text: `${whenText(clock)} the horse hands the year to the sheep. Come back then to learn who shares your wish.` }),
        h(
          'p',
          { class: 'remind' },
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

  /** The year as a red thread from the horse to the sheep, and a knot in it for today. Under the numbers on wide screens, beside them on tall ones. */
  function yearThread(w) {
    const gone = Math.min(1, Math.max(0, 1 - clock.msToChangeover() / (365 * 864e5))),
      a = 3,
      b = w - 3,
      x = a + gone * (b - a),
      sag = (u) => 8 + Math.sin(((u - a) / (b - a)) * Math.PI) * 6,
      n = Math.round(w / 11);
    const run = (from, to, p) =>
      ink(
        Array.from({ length: n + 1 }, (_, i) => {
          const u = from + ((to - from) * i) / n;
          return [u, sag(u), p(i)];
        }),
        w,
      );
    return h(
      'div',
      { class: 'thread-row', 'aria-hidden': 'true' },
      icon('horse', 30),
      s(
        'svg',
        { viewBox: `0 0 ${w} 22`, width: w, height: 22 },
        s('path', { class: 'to-come', d: run(x, b, () => 0.9) }),
        s('path', { class: 'gone', d: run(a, x, (i) => 1.5 + (i % 3) * 0.2) }),
        s('circle', { class: 'gone', cx: x, cy: sag(x), r: 3 }),
      ),
      icon('sheep', 30),
    );
  }

  /** The plain address of the page: it opens the visitor's own globe, also when they are looking into a friend's. */
  function remind(e) {
    const page = new URL('.', location.href).href,
      blob = new Blob([calendarFile(clock, page)], { type: 'text/calendar;charset=utf-8' }),
      url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: 'the-year-turns.ics' });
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
      { class: 'visiting paper', 'data-edge': 't r b' },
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
  bus.on('notice', () => slips.open('year'));
  tick();
  return { el: box, line, tick, visiting };
}
