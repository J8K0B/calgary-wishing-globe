import { h, wait } from './dom.js';
import { checkBlock } from './check.js';
import { frostOver } from './gate.js';
import { listeners, privacy } from './kept.js';
import { useById } from '../../shared/uses.js';
import './settings.css';
export { privacy };

// Settings. Answers are given as on a ballot in this country: a circle, and an X in it.

const mark = () => h('span', { class: 'mark' });

/** A row with on and off, one of them marked. */
export function switchRow({ name, note, on, change }) {
  const opts = [
    ['On', true],
    ['Off', false],
  ].map(([t, v]) => {
    const m = mark();
    return { v, m, el: h('span', { class: 'opt' }, m, t) };
  });
  const b = h(
    'button',
    {
      class: 'row',
      type: 'button',
      role: 'switch',
      onclick: () => {
        set(!val);
        change(val);
      },
    },
    h('span', { class: 'row-text' }, h('span', { class: 'row-name', text: name }), note ? h('small', { text: note }) : null),
    h(
      'span',
      { class: 'choice', 'aria-hidden': 'true' },
      opts.map((o) => o.el),
    ),
  );
  b.setAttribute('aria-label', name);
  let val;
  const set = (v) => {
    val = !!v;
    b.setAttribute('aria-checked', String(val));
    for (const o of opts) o.m.classList.toggle('x', o.v === val);
  };
  set(on);
  return { el: b, set };
}
/** A question with several answers. */
export function choiceRow({ name, note, options, value, change }) {
  return h(
    'fieldset',
    { class: 'choice row-choice' },
    h('legend', { class: 'row-text' }, h('span', { class: 'row-name', text: name }), note ? h('small', { text: note }) : null),
    options.map(([v, t]) =>
      h(
        'label',
        { class: 'opt' },
        h('input', { type: 'radio', class: 'vh', name: `choice-${name}`, value: v, checked: v === value, onchange: () => change(v) }),
        mark(),
        t,
      ),
    ),
  );
}

export function defineSettings(ctx, slips, prefs) {
  const { bus } = ctx;
  slips.define('settings', {
    title: 'Settings',
    async build(el, data, api) {
      const mine = !!ctx.store?.session,
        sound = switchRow({ name: 'Sound', on: !ctx.audio.muted, change: (v) => prefs.sound(v) });
      const captions = switchRow({
        name: 'Captions',
        note: 'Sounds in words. Always on while the sound is off.',
        on: prefs.captions,
        change: (v) => {
          prefs.captions = v;
        },
      });
      const calm = switchRow({
        name: 'Calm mode',
        note: 'Slower, without shaking or sudden movement.',
        on: ctx.calm,
        change: (v) => prefs.calm(v),
      });
      api.sync = () => {
        sound.set(!ctx.audio.muted);
        calm.set(ctx.calm);
      };
      el.append(
        h(
          'ul',
          { class: 'rows' },
          [sound, captions, calm].map((r) => h('li', {}, r.el)),
          h(
            'li',
            {},
            choiceRow({
              name: 'Picture',
              note: 'Automatic keeps it smooth.',
              value: prefs.quality,
              options: [
                ['auto', 'Automatic'],
                ['high', 'High'],
                ['medium', 'Medium'],
                ['low', 'Low'],
              ],
              change: (v) => {
                prefs.quality = v;
              },
            }),
          ),
        ),
      );

      if (mine && ctx.store.session.hatCheck)
        el.append(h('section', { class: 'sect' }, heading('Your hat check'), checkBlock(ctx, ctx.store.session.hatCheck)));
      const vote = h('section', { class: 'sect' });
      if (mine) {
        el.append(vote);
        ballot(ctx, slips, vote);
      }
      el.append(
        h(
          'section',
          { class: 'sect small' },
          heading('What is kept'),
          privacy(ctx).map((t) => h('p', { text: t })),
        ),
      );
      if (mine && !ctx.flags.guest)
        el.append(...(ctx.store.leave && ctx.store.session.hatCheck ? [nextPerson(ctx, api)] : []), eraser(ctx, api)); // a guest leaves nothing behind
      el.append(listeners());
    },
  });
  for (const e of ['sound', 'calm']) bus.on(e, () => slips.current?.api.sync?.());
  for (const e of ['vote:saved', 'outcome'])
    bus.on(e, () => {
      const box = slips.panel === 'settings' && slips.el?.querySelector('.sect[data-ballot]');
      if (box) ballot(ctx, slips, box);
    });
}

/** What the visitor has voted for, and the way to change it for as long as that is possible. */
function ballot(ctx, slips, box) {
  const b = ctx.me?.ballot,
    over = ctx.clock.turned,
    use = b && useById[b.use],
    open = (id, text) => (slips.has(id) ? button(text, () => slips.open(id)) : null);
  box.toggleAttribute('data-ballot', true);
  box.replaceChildren(
    heading('Your ballot'),
    ...(b
      ? [
          h(
            'p',
            {},
            `Number ${b.number.toLocaleString('en-CA')}, `,
            b.use === 'own' && b.idea ? h('q', { class: 'hand', dir: 'auto', text: b.idea }) : (use?.short ?? 'marked'),
            '.',
          ),
        ]
      : [h('p', { text: over ? 'No ballot from you this time.' : 'Still blank.' })]),
    h('div', { class: 'acts small' }, over ? open('results', 'See the count') : open('vote', b ? 'Change my vote' : 'Take a ballot')),
  );
}

const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act, text });
const heading = (text) => h('h3', { text });

/** Leaving in two plain steps inside the slip, never in a browser dialog. When it is done this browser knows nobody:
 *  frost grows over the globe and the gate asks again. o: { title, text, ask, sure, yes, no, done }; run() may throw a store error. */
function twoSteps(ctx, api, o) {
  const box = h('section', { class: 'sect' }, heading(o.title));
  const step = (text, ...buttons) => {
    box.replaceChildren(
      box.firstChild,
      h('p', { class: 'small', text }),
      ...(buttons.length ? [h('div', { class: 'acts' }, buttons)] : []),
    );
    api.fit();
  };
  const first = () => step(o.text, button(o.ask, second)),
    back = () => {
      first();
      box.querySelector('button').focus();
    };
  const second = () => {
    step(o.sure, button(o.yes, go, 'red'), button(o.no, back));
    box.querySelectorAll('button')[1].focus();
    box.scrollIntoView({ block: 'nearest' });
    ctx.ui.announce(o.sure);
  };
  const go = async (e) => {
    e.currentTarget.disabled = true;
    try {
      await o.run();
    } catch (err) {
      const why = `${err.code === 'offline' ? 'The line is down' : 'That did not work'}, so nothing has changed. Please try again in a moment.`;
      step(why, button('Try again', go, 'red'), button('Not now', back));
      box.querySelector('button').focus({ preventScroll: true }); // the button that was pressed is gone, and the focus with it
      ctx.ui.announce(why);
      return;
    }
    ctx.memory.clear();
    try {
      sessionStorage.clear();
    } catch {
      /* nothing stored */
    }
    step(o.done);
    ctx.ui.announce(o.done);
    await wait(1600);
    await frostOver(ctx);
    location.assign(new URL('.', location.href).href);
  };
  first();
  return box;
}
const eraser = (ctx, api) =>
  twoSteps(ctx, api, {
    title: 'Leave no trace',
    text: 'Your name, your ballot, your brands and your hat check: all of it can be deleted.',
    ask: 'Delete everything about me',
    sure: 'This cannot be undone. Your ballot leaves the hat, and your three words will open nothing. Delete everything?',
    yes: 'Yes, delete everything',
    no: 'No, keep my globe',
    run: () => ctx.store.erase(),
    done: 'Everything about you has been deleted.',
  });
const nextPerson = (ctx, api) =>
  twoSteps(ctx, api, {
    title: 'Somebody else’s turn',
    text: 'On a shared device, close your globe here, and somebody else can start their own.',
    ask: 'Close my globe here',
    sure: 'The three words on your hat check are the only way back to it. Have you written them down?',
    yes: 'Yes, close it',
    no: 'Not yet',
    run: () => ctx.store.leave(),
    done: 'Your globe is closed here. Your three words open it again.',
  });
