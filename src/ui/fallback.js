import { h } from './dom.js';
import { makePaper } from './paper.js';
import { domeCut } from './dome.js';
import { checkBlock } from './check.js';
import { helpline } from './kept.js';
import { whenText, spokenCountdown } from './when.js';
import { Clock } from '../core/clock.js';
import { flags } from '../core/flags.js';
import { createStore } from '../store/index.js';
import { careReply } from '../../shared/care.js';
import { checkFirstName } from '../../shared/names.js';
import { LIMITS } from '../../shared/config.js';
import { USES, useById } from '../../shared/uses.js';
import '../core/fonts.js';
import './settings.css';
import './corner.css';
import './fallback.css';

// No WebGL 2: no globe. What remains is a handbill with the Dome on it, the time until New Year, and the ballot, which needs nothing but paper.
const SITE = 'Calgary Wishing Globe';
const many = (n) => n.toLocaleString('en-CA');

export async function noWebGL(root) {
  const clock = new Clock({ time: flags.time, seed: flags.seed }),
    meta = Date.parse(document.querySelector('meta[name=changeover]')?.content);
  if (Number.isFinite(meta)) clock.changeover = meta;
  clock.start();
  document.getElementById('globe')?.remove();
  makePaper();
  const count = h('p', { class: 'count' }),
    note = h('p', { class: 'small' }),
    here = h('span'),
    art = h('div', {}, domeCut()),
    below = h('div', { class: 'plain-vote' });
  let turned = () => {}; // what there is to do when midnight finds this page open
  function tick() {
    here.textContent = clock.turned ? 'The count is right here.' : 'The vote works right here.';
    if (clock.turned) {
      count.textContent = 'Happy New Year';
      note.textContent = 'It is 2027 in Calgary, and the count is open.';
      document.title = `Happy New Year · ${SITE}`;
      turned();
      return;
    }
    const left = clock.countdown();
    count.textContent = `New Year in ${left}`;
    count.setAttribute('aria-label', `New Year in ${spokenCountdown(clock)}`);
    document.title = `${left} · ${SITE}`;
    note.textContent = `${whenText(clock)} the count is opened.`;
    setTimeout(tick, clock.msToChangeover() > 3.6e6 ? 20000 : 1000);
  }
  tick();
  root.append(
    h(
      'main',
      { class: 'plain' },
      h(
        'article',
        { class: 'plain-sheet paper', 'data-edge': 't b' },
        art,
        h('h1', { class: 'title', text: SITE }),
        h('hr', { class: 'rule' }),
        h(
          'p',
          {},
          'The Saddledome under glass, with snow on the Rockies behind it. This browser cannot draw it. That takes WebGL 2, which is missing here or switched off. Another browser or a phone will show you the whole globe. ',
          here,
        ),
        count,
        note,
        below,
      ),
    ),
  );

  const ctx = { flags, clock };
  let store;
  try {
    store = ctx.store = await createStore(ctx);
  } catch (e) {
    console.error('[plain]', e);
    below.append(h('p', { text: 'The ballots are out of reach just now. Please try again in a moment.' }));
    return;
  }
  let me = null;
  const stats = async () => {
    const s = await store.stats().catch(() => null);
    if (s?.voterCount) art.replaceChildren(domeCut({ lamps: s.voterCount }));
    return s;
  };
  if (store.session) me = await store.me().catch(() => null);
  const s = await stats();
  if (clock.turned) below.replaceChildren(...drawn(ctx, me), results(s, me), ...(me ? [eraser()] : []));
  else {
    if (me?.ballot) thanks();
    else ballot();
    turned = () => setTimeout(open, 4000); // the hat goes round first
  }

  async function open() {
    if (store.session) me = await store.me().catch(() => me);
    const s = await stats();
    below.replaceChildren(...drawn(ctx, me), results(s, me), ...(me ? [eraser()] : []));
  }

  /** What was marked, and how to change it. There is no other place on this page where the hat check could be found again. */
  function thanks(flag = '') {
    const b = me.ballot,
      care = careReply(flag, { firstName: me.visitor?.firstName, helplineUrl: helpline() });
    below.replaceChildren(
      ...(care
        ? [h('p', {}, care.text), h('p', {}, h('a', { class: 'link', href: care.link.href, rel: 'noopener', text: care.link.text }))]
        : []),
      h(
        'p',
        { role: 'status', tabindex: '-1' },
        h('b', { text: `Your ballot is number ${many(b.number)}. ` }),
        `You voted for ${b.use === 'own' && b.idea ? `“${b.idea}”` : useById[b.use]?.short}. It is in the hat, and one lamp on the rim is yours.`,
      ),
      ...(store.counted
        ? []
        : [h('p', { class: 'small faint', text: 'This ballot stays in this browser. It does not take part in the draw.' })]),
      checkBlock(ctx, store.session?.hatCheck),
      h('p', {}, h('button', { class: 'btn', type: 'button', onclick: ballot, text: 'Change my vote' })),
      eraser(),
    );
    below.querySelector('[role=status]').focus({ preventScroll: true });
  }

  /** Everything about the visitor goes, after one more question. */
  function eraser() {
    const box = h('div', { class: 'small' }),
      act = (text, onclick, cls = '') => h('button', { class: `btn ${cls}`, type: 'button', text, onclick }),
      ask = () => {
        const sure = h('p', {
          tabindex: '-1',
          text: `This cannot be undone. ${clock.turned ? 'Your' : 'Your ballot leaves the hat, and your'} three words will open nothing. Delete everything?`,
        });
        box.replaceChildren(sure, h('div', { class: 'acts' }, act('Yes, delete everything', erase, 'red'), act('Keep it', back)));
        sure.focus({ preventScroll: true });
      },
      rest = () => box.replaceChildren(act('Delete everything about me', ask)),
      onto = () => box.querySelector('button').focus({ preventScroll: true }), // the button that was pressed is gone, and the focus with it
      back = () => {
        rest();
        onto();
      };
    async function erase(e) {
      e.target.disabled = true;
      try {
        await store.erase();
      } catch (err) {
        box.replaceChildren(h('p', { role: 'alert', text: err.message }), act('Try again', erase));
        onto();
        return;
      }
      me = null;
      const s = await stats(),
        gone = h('p', { role: 'status', tabindex: '-1', text: 'Everything about you has been deleted.' });
      below.replaceChildren(
        gone,
        ...(clock.turned
          ? [results(s, me)]
          : [h('p', {}, h('button', { class: 'btn', type: 'button', onclick: ballot, text: 'Vote again' }))]),
      );
      gone.focus({ preventScroll: true });
    }
    rest();
    return box;
  }

  function ballot() {
    const old = me?.ballot,
      name = h('input', { id: 'plain-name', autocomplete: 'given-name', maxlength: LIMITS.units, required: true }),
      idea = h('input', { id: 'plain-idea', maxlength: LIMITS.units, value: old?.idea || '' }),
      why = h('textarea', { id: 'plain-why', rows: 2, maxlength: LIMITS.units, value: old?.why || '' }),
      said = h('p', { class: 'plain-said', role: 'alert' }),
      send = h('button', { class: 'btn red', type: 'submit', text: old ? 'Drop in the new one' : 'Drop it in the hat' });
    const own = h(
      'div',
      { class: 'field', hidden: old?.use !== 'own' },
      h('label', { for: 'plain-idea', text: 'What would you do with it?' }),
      idea,
    );
    const chosen = () => form.elements.use.value;
    const form = h(
      'form',
      {
        novalidate: true,
        onchange: () => {
          own.hidden = chosen() !== 'own';
        },
        onsubmit: async (e) => {
          e.preventDefault();
          said.textContent = '';
          const who = store.session ? null : checkFirstName(name.value);
          if (who && !who.ok) return refuse(who.reason, name);
          if (!chosen()) return refuse('Mark one of the circles first.', form.querySelector('input[name=use]'));
          send.disabled = true;
          try {
            if (who) {
              store = ctx.store = (await store.meanwhile) ?? store; // on a slow line the server may have answered after all, and there the ballot counts
              await store.register({ firstName: who.value });
            }
            const { ballot: b } = await store.vote({ use: chosen(), idea: chosen() === 'own' ? idea.value : '', why: why.value });
            me = { ...(await store.me().catch(() => me)), ballot: b };
            await stats();
            thanks(b.flag);
          } catch (err) {
            send.disabled = false;
            refuse(err.message, /idea/.test(err.code) ? idea : /why/.test(err.code) ? why : null);
          }
        },
      },
      ...(store.session ? [] : [h('div', { class: 'field' }, h('label', { for: 'plain-name', text: 'Your first name' }), name)]),
      h(
        'fieldset',
        { class: 'plain-uses' },
        h('legend', { class: 'title', text: 'What should the Saddledome be next?' }),
        USES.map((u) =>
          h(
            'label',
            {},
            h('input', { type: 'radio', class: 'vh', name: 'use', value: u.id, checked: old?.use === u.id }),
            h('span', { class: 'mark' }),
            h('span', {}, h('b', { text: u.title }), h('small', { text: u.line })),
          ),
        ),
      ),
      own,
      h('div', { class: 'field' }, h('label', { for: 'plain-why', text: 'Why this one? If you like' }), why),
      h('p', {
        class: 'small faint',
        text: 'One person, one ballot. It stays in the hat until New Year, and you can change it until then.',
      }),
      said,
      send,
    );
    /** The reason stands at the field it is about: on a phone the form is three screens long, and the button is at its end. */
    const refuse = (text, field) => {
      if (!field) send.before(said);
      else if (field.type === 'radio') form.querySelector('legend').after(said);
      else field.after(said);
      said.textContent = text;
      field?.focus({ preventScroll: true });
      said.scrollIntoView({ block: 'center' });
    };
    below.replaceChildren(form);
    if (old) form.querySelector('input:checked')?.focus();
  }
}

/** Whoever was drawn hears it here as well. What the letter asks of them needs the whole globe, and their three words open it elsewhere. */
function drawn(ctx, me) {
  if (me?.outcome?.you !== 'won' || me.outcome.claim.sentAt || !ctx.store.counted) return [];
  return [
    h('h2', { class: 'title', text: 'It is yours.' }),
    h('p', {
      text: `${me.visitor.firstName}, your ballot is the one that came out of the hat. There will be one more snow globe in the world, made only for you. Please open your globe on a phone or in another browser. The letter there asks what belongs in it.`,
    }),
    checkBlock(ctx, ctx.store.session?.hatCheck),
  ];
}

/** The count, as a plain list. */
function results(s, me) {
  const rows = (s?.results || []).toSorted((a, b) => b.votes - a.votes),
    most = Math.max(1, ...rows.map((r) => r.votes)),
    mine = me?.ballot?.use;
  if (!rows.length) return h('p', { text: 'The ballots are being counted. Please look again in a moment.' });
  return h(
    'section',
    { class: 'plain-count' },
    h('h2', { class: 'title', text: 'The count' }),
    h(
      'ol',
      {},
      rows.map((r) => {
        const bar = h('span', { class: 'bar', 'aria-hidden': 'true' });
        bar.style.setProperty('--share', r.votes / most);
        return h(
          'li',
          {},
          h('b', { text: useById[r.use]?.title ?? r.use }),
          ` ${many(r.votes)} ${r.votes === 1 ? 'ballot' : 'ballots'}${r.use === mine ? ', yours too' : ''}`,
          bar,
        );
      }),
    ),
    s.winner ? h('p', { text: `The name that came out of the hat is ${s.winner.firstName}.` }) : null,
  );
}
