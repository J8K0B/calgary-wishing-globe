import { h, s, ja, bdi, slot, kern, wait } from './dom.js';
import { ink } from './icons.js';
import { charmBlock } from './charm.js';
import { frostOver } from './gate.js';
import { listeners, privacy } from './kept.js';
import './settings.css';
export { privacy };

// Settings. On a Japanese form one circles the answer, so that is what the choices do.
const arc = (sx) =>
  Array.from({ length: 25 }, (_, i) => {
    const a = -2.1 + (i / 24) * 6.75,
      k = 1 + (i / 24) * 0.05;
    return [30 + Math.cos(a) * sx * k, 20 + Math.sin(a) * 16.5 * k, 1 + 1.5 * Math.sin((i / 24) * 3.1)];
  });
const ring = (seed) =>
  s(
    'svg',
    { viewBox: '0 0 60 40', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' },
    s('path', { d: ink(arc(27), seed), fill: 'currentColor' }),
  );

/** A row with on and off, one of them circled. */
export function switchRow({ name, note, on, change }) {
  const opts = [
    ['on', true],
    ['off', false],
  ].map(([t, v], i) => ({ v, el: h('span', { class: 'opt' }, t, ring(i + name.length)) }));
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
    for (const o of opts) o.el.classList.toggle('on', o.v === val);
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
    options.map(([v, t], i) =>
      h(
        'label',
        { class: 'opt' },
        h('input', { type: 'radio', name: `choice-${name}`, value: v, checked: v === value, onchange: () => change(v) }),
        t,
        ring(i + 3),
      ),
    ),
  );
}

const day = (t) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(t));

export function defineSettings(ctx, slips, prefs) {
  const { bus } = ctx;
  slips.define('settings', {
    title: 'Settings',
    async build(el, data, api) {
      const mine = !!ctx.store?.session,
        sound = switchRow({ name: 'Sound', on: !ctx.audio.muted, change: (v) => prefs.sound(v) });
      const captions = switchRow({
        name: 'Captions',
        note: 'Sounds in words. Always on while muted.',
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
              name: 'Quality',
              note: 'Automatic keeps the picture smooth.',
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

      if (mine && ctx.store.session.hatCheck) {
        const words = h(
          'p',
          { class: 'small' },
          'These three words are your omamori, ',
          ja('お守り'),
          `, a charm to carry. They bring this globe back ${ctx.store.kind === 'api' ? 'on another device' : 'in this browser'}.`,
        );
        el.append(h('section', { class: 'sect' }, heading('Your charm'), words, charmBlock(ctx.store.session.hatCheck)));
      }

      const wishes = h('ul', { class: 'wishes' }),
        wsect = h('section', { class: 'sect' }, heading('Your wishes'), wishes);
      if (mine) el.append(wsect);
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
      if (mine) await listWishes(ctx, wishes, api);
    },
  });
  for (const e of ['sound', 'calm']) bus.on(e, () => slips.current?.api.sync?.());
  bus.on('wish:saved', () => slips.panel === 'settings' && slips.rebuild('settings'));
  bus.on('wish:hung', () => slips.panel === 'settings' && slips.rebuild('settings'));
}

async function listWishes(ctx, ul, api) {
  let wishes = ctx.me?.wishes;
  try {
    const me = await ctx.store.me();
    wishes = me.wishes;
    ctx.me = me;
  } catch {
    /* show what is known */
  }
  if (!ul.isConnected) return;
  const say = h('p', { class: 'small', role: 'status' });
  ul.replaceChildren(
    ...(wishes || []).map((w) => {
      const real = w.status === 'came_true',
        state = real
          ? 'came true'
          : w.status === 'hidden'
            ? w.flag === 'threat'
              ? 'not hung'
              : 'taken off the rack by the keeper'
            : 'hanging on the rack';
      const li = h(
        'li',
        { class: real ? 'true' : '' },
        h('q', { dir: 'auto', text: w.text }),
        h('p', { class: 'small faint' }, `${day(w.createdAt)}, ${state}`, w.aboutName ? slot(', about {0}', bdi(w.aboutName)) : null),
        h('div', { class: 'acts small' }),
      );
      const acts = li.lastChild,
        open = !real && !w.flag && w.status !== 'hidden'; // what was answered with care is not something to mark as come true
      const rest = () => acts.replaceChildren(...(open ? [doing('It came true', cameTrue)] : []), doing('Take it down', sure));
      const sure = () => {
        acts.replaceChildren(
          h('span', {
            text: `This deletes the wish.${ctx.systems.wish?.today?.()?.id === w.id ? ' The next one can be made tomorrow.' : ''}`,
          }),
          doing('Delete it', remove, 'warn'),
          doing('Keep it', () => {
            rest();
            land(acts);
          }),
        );
        land(acts);
      };
      const cameTrue = async () => {
        await ctx.store.cameTrue(w.id);
        ctx.bus.emit('wish:true', { id: w.id });
        api.rebuild();
      };
      const remove = async () => {
        await ctx.store.removeWish(w.id);
        ctx.bus.emit('wish:removed', { id: w.id });
        ctx.ui.announce('The wish is deleted.');
        await listWishes(ctx, ul, api);
        land(ul);
      };
      rest();
      return li;
    }),
  );
  if (!wishes?.length) ul.append(h('li', { class: 'faint', text: 'None yet. The ema rack at the shrine is waiting for one.' }));
  /** The button with the focus is gone: go on from the next one, or from the title. */
  function land(near) {
    (near.querySelector('button') ?? ul.closest('.slip')?.querySelector('h2'))?.focus({ preventScroll: true });
  }
  /** A button that waits for the store, and says so beside the wish if that fails. */
  function doing(text, act, cls = '') {
    return button(
      text,
      async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try {
          await act();
        } catch (err) {
          b.disabled = false;
          say.textContent =
            err.code === 'offline' ? 'The keeper does not answer. Please try again in a moment.' : 'That did not work. Please try again.';
          b.closest('li')?.append(say);
        }
      },
      cls,
    );
  }
  api.fit();
}

const button = (text, act, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', onclick: act, text });
const heading = (text) => kern(h('h3', { text }));

/** A farewell in two plain steps inside the slip, never in a browser dialog. When it is done this browser knows nobody:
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
    step(o.sure, button(o.yes, go, 'seal'), button(o.no, back));
    box.querySelectorAll('button')[1].focus();
    box.scrollIntoView({ block: 'nearest' });
    ctx.ui.announce(o.sure);
  };
  const go = async (e) => {
    e.currentTarget.disabled = true;
    try {
      await o.run();
    } catch (err) {
      const why = err.code === 'offline' ? 'The keeper does not answer' : 'That did not work';
      step(`${why}, so nothing has changed. Please try again in a moment.`, button('Try again', go, 'seal'), button('Not now', back));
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
    text: 'Your name, your wishes, your stamps and your charm: all of it can be deleted.',
    ask: 'Delete everything about me',
    sure: 'This cannot be undone, and the charm code will open nothing afterwards. Delete everything?',
    yes: 'Yes, delete everything',
    no: 'No, keep my globe',
    run: () => ctx.store.erase(),
    done: 'Everything about you has been deleted.',
  });
const nextPerson = (ctx, api) =>
  twoSteps(ctx, api, {
    title: 'Someone else’s turn',
    text: 'On a shared device, close your globe here and somebody else can start their own.',
    ask: 'Close my globe here',
    sure: 'Your three words are the only way back to it. Have you kept them?',
    yes: 'Yes, close it',
    no: 'Not yet',
    run: () => ctx.store.leave(),
    done: 'Until next time.',
  });
