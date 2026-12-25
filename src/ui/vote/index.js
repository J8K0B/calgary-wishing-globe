import { h, bdi, slot, uid } from '../dom.js';
import { icon } from '../icons.js';
import { helpline } from '../kept.js';
import { whenText } from '../when.js';
import { USES } from '../../../shared/uses.js';
import { LIMITS } from '../../../shared/config.js';
import { careReply } from '../../../shared/care.js';
import { characters, possessive } from '../../../shared/names.js';
import { checkIdea, checkWhy } from '../../../shared/text.js';
import { cut } from './cuts.js';
import { createSeat } from './seat.js';
import { loosen } from './stub.js';
import { kept, ticket } from './ticket.js';

// The ballot. Twelve doors, as on an advent calendar: whoever opens one sees the Dome become what stands behind it, down in the globe, at once. The slip
// lies beside the picture or under it and only holds the words. What is chosen and written lives in ctx.systems.vote.draft from the first letter, so
// closing the slip, turning the phone or losing the network costs nothing.
//
//   ctx.ui.open('vote')                     whatever fits: the ballot, the half of it one keeps, the way home from a friend's globe, or that it is over
//   ctx.ui.open('vote', { view: 'change' })
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const button = (text, act, cls = '', more = {}) => h('button', { class: `btn ${cls}`, type: 'button', onclick: act, ...more }, text);
const coarse = () => matchMedia('(pointer: coarse)').matches;
/** A sentence as nodes, with every 9-8-8 in it kept on one line. */
const inOnePiece = (text) => text.split(/(\d-\d-\d)/).map((t, i) => (i & 1 ? h('span', { class: 'whole', text: t }) : t));

export function installVote(ctx) {
  const { bus } = ctx,
    vote = ctx.systems?.vote;
  if (!vote) return;
  let now = null, //   the open slip's api
    view = '', //      and what it shows
    casting = false; // it closes because the ballot is on its way, and the camera with it
  const show = (v, more = {}) => now?.rebuild({ view: v, ...more });
  /** After a change of page: the field with a mouse or a keyboard. On a phone the heading, so that the letters do not pop up unasked. */
  const land = (sel) => {
    const e = (sel && !coarse() && now?.el.querySelector(sel)) || now?.el.querySelector('h2');
    e?.focus({ preventScroll: true });
  };

  const seat = createSeat(ctx),
    look = (id, o) => seat.look(id, o).then((stands) => stands && !!now);

  // ---- the ballot -----------------------------------------------------------------------------------------------------------------
  function write(el, api, { trouble = '', change = false } = {}) {
    const old = vote.ballot,
      draft = vote.draft,
      d = draft.use || !old ? draft : { use: old.use, idea: old.idea, why: old.why };
    api.title('What should the Saddledome be next?');
    let at = USES.findIndex((u) => u.id === d.use);
    const keep = () => {
      vote.draft = { use: USES[at]?.id ?? '', idea: idea.input.value, why: why.input.value };
    };

    // two lines somebody may write
    const idea = field({
      label: 'Your idea for the Dome',
      cls: 'idea',
      most: LIMITS.idea,
      value: d.idea,
      next: true,
      enter: () => why.input.focus(),
      on: () => {
        keep();
        clearTimeout(idea.later);
        idea.later = setTimeout(() => {
          if (now === api && USES[at]?.id === 'own') seat.write(idea.input.value.trim());
        }, 700);
      },
    });
    const why = field({
      label: ['Why this one? ', h('span', { class: 'faint', text: 'If you like.' })],
      cls: 'why',
      most: LIMITS.why,
      value: d.why,
      enter: () => drop.focus(),
      on: keep,
    });

    const step = (by) => choose(at < 0 ? (by > 0 ? 0 : USES.length - 1) : (at + by + USES.length) % USES.length, by);
    const paper = ticket({ slot: idea.el, onNext: () => step(1), onPrev: () => step(-1) });

    // the doors
    const group = uid('use'),
      doors = USES.map((u, i) => {
        const input = h('input', {
          type: 'radio',
          class: 'vh',
          name: group,
          value: u.id,
          checked: i === at,
          'data-now': i === Math.max(0, at),
          'aria-label': u.title,
          onchange: () => choose(i, Math.sign(i - at) || 1),
        });
        return {
          input,
          el: h(
            'label',
            { class: 'door', title: u.title },
            input,
            h('span', { class: 'door-in' }, cut(u.id, 28)),
            h('span', { class: 'door-flap', 'aria-hidden': 'true', text: i + 1 }),
          ),
        };
      });
    const row = h(
      'div',
      { class: 'doors', role: 'radiogroup', 'aria-labelledby': api.el.getAttribute('aria-labelledby') },
      doors.map((x) => x.el),
    );
    const paint = () => {
      const seen = vote.opened;
      doors.forEach((x, i) => {
        x.el.classList.toggle('open', i === at || seen.has(USES[i].id));
        x.input.checked = i === at;
      });
    };

    /** Another door. dir: where the ticket comes from */
    async function choose(i, dir = 0, { quietly = false } = {}) {
      at = i;
      const u = USES[at];
      vote.open(u.id);
      paint();
      paper.show(u.id, { dir });
      dress();
      if (!quietly) {
        keep();
        said.textContent = '';
        ctx.audio.play('page', { gain: 0.4, rate: 0.96 + (i % 4) * 0.03, caption: ' ' });
        ctx.ui.announce(document.activeElement === doors[i].input ? u.line : `${u.title}. ${u.line}`, 'page');
      }
      if (await look(u.id, { idea: u.id === 'own' ? idea.input.value.trim() : '' })) {
        paper.stands();
        ctx.ui.announce(u.becomes, 'page');
      }
    }

    // what to do next: one red ticket, and an arrow on each side of it
    const said = h('p', { class: 'small vote-said', role: 'status', text: trouble });
    const formId = uid('ballot'),
      drop = h('button', { class: 'btn red', type: 'submit', form: formId });
    const prev = button(icon('next', 24), () => step(-1), 'door-step before', { 'aria-label': 'The one before' }),
      next = button(icon('next', 24), () => step(1), 'door-step', { 'aria-label': 'The next one' });
    const dress = () => {
      drop.textContent =
        at < 0 ? 'Open the first door' : trouble ? 'Try again' : change ? 'Drop this one in instead' : 'Drop it in the hat';
      why.el.hidden = at < 0;
      for (const f of [idea, why]) f.grow();
      api.fit();
    };
    const same = () =>
      old && old.use === USES[at].id && (old.use !== 'own' || old.idea === idea.input.value.trim()) && old.why === why.input.value.trim();

    async function send() {
      if (vote.saving) return;
      if (at < 0) return choose(0, 1);
      const use = USES[at].id,
        i = use === 'own' ? checkIdea(idea.input.value) : { ok: true, value: '' },
        w = checkWhy(why.input.value);
      if (!i.ok) return idea.refuse(i.reason, api);
      if (!w.ok) return why.refuse(w.reason, api);
      if (same()) {
        vote.draft = null;
        show('done', { note: 'Nothing has changed. Your ballot stays in the hat.' });
        return land();
      }
      trouble = '';
      said.textContent = '';
      const held = [drop, prev, next, idea.input, why.input, ...doors.map((x) => x.input)];
      for (const b of held) b.disabled = true;
      drop.textContent = 'One moment';
      const open = () => now === api && api.el.isConnected && (view === 'write' || view === 'change');
      try {
        const out = await vote.cast({ use, idea: i.value, why: w.value });
        if (out.ballot.flag) {
          vote.quietly();
          if (now === api) {
            show('care', { flag: out.ballot.flag });
            land();
          } else ctx.ui.open('vote', { view: 'care', flag: out.ballot.flag });
          return;
        }
        await tearOff(out, open() ? paper : null);
      } catch (e) {
        if (e.code === 'closed') {
          await ctx.ui.refresh();
          if (open()) {
            show('over');
            land();
          } else ctx.say(e.message, { kind: 'note' });
          return;
        }
        const text =
          e.code === 'offline'
            ? 'The hat does not answer just now. Your ballot is safe on this slip.'
            : e.message || 'That did not work. Your ballot is safe on this slip.';
        if (!open())
          return ctx.say('Your ballot is not in the hat yet. It is safe on its slip: open Vote and try again.', { kind: 'note' });
        show(change ? 'change' : 'write', { trouble: text });
        land('.btn.red');
        ctx.ui.announce(text);
      }
    }

    // the arrows leaf wherever the focus is, but not in what somebody is writing
    api.keys = (e) => {
      const t = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || drop.disabled || t.matches('textarea,input:not([type=radio])')) return;
      const by = { ArrowRight: 1, ArrowLeft: -1, ...(t.matches('[type=radio]') ? { ArrowDown: 1, ArrowUp: -1 } : {}) }[e.key];
      if (!by) return;
      e.preventDefault();
      step(by);
      if (t.matches('[type=radio]')) doors[at].input.focus({ preventScroll: true });
    };
    const form = h(
      'form',
      {
        id: formId,
        class: 'vote-form',
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          send();
        },
      },
      row,
      paper.el,
      why.el,
      change
        ? h(
            'p',
            {},
            button('Keep the one that is in the hat', () => {
              vote.draft = null;
              show('done');
              land();
            }),
          )
        : null,
      smallPrint(),
    );
    api.el.append(h('div', { class: 'vote-foot' }, said, h('div', { class: 'vote-act' }, prev, drop, next)));
    el.append(form);
    if (at < 0) {
      paper.show('', {
        text: {
          title: 'Twelve doors',
          line: 'Right now the Flames are on the ice. Behind every door is something else the Dome could be. Open one, and look what happens in the globe.',
        },
      });
      paint();
      dress();
      look('hockey', { seconds: 2.4 });
    } else choose(at, 0, { quietly: true });
  }

  /** The number is printed, the stub comes off, the slip goes, and what follows happens in the globe. */
  async function tearOff({ ballot, first }, paper) {
    let stub = null;
    if (paper) {
      const n = ballot.number;
      ctx.audio.play('pop', { gain: 0.4, rate: 0.7, caption: ' ' });
      await Promise.race([paper.print(n), wait(500)]);
      await wait(ctx.calm ? 60 : 260);
      stub = loosen(ctx, paper.stub);
      paper.el.classList.add('torn');
      await Promise.race([stub.tear(), wait(900)]);
      await wait(ctx.calm ? 60 : 180);
    }
    casting = true;
    ctx.ui.close('vote');
    casting = false;
    ctx.ui.announce(first ? `Your ballot is number ${ballot.number}.` : `Your ballot is changed. It is still number ${ballot.number}.`);
    vote.perform({ ballot, first, stub });
  }

  /** A line to write on, with a count of what still fits. */
  function field({ label, cls, most, value, next = false, enter, on }) {
    const id = uid(cls),
      count = h('span', { class: 'small faint field-count', id: `${id}-count` }),
      note = h('p', { class: 'small vote-said', role: 'status' }),
      input = h('textarea', {
        id,
        rows: 1,
        dir: 'auto',
        autocomplete: 'off',
        enterkeyhint: next ? 'next' : 'done',
        'aria-describedby': `${id}-count`,
        value: value ?? '',
      }),
      left = h('span', { class: 'vh', 'aria-live': 'polite' });
    let told = 0;
    const measure = () => {
      const n = characters(input.value.trim()),
        rest = most - n;
      count.textContent = n ? `${n} of ${most}` : '';
      count.classList.toggle('over', rest < 0);
      const step = rest < 0 ? -1 : rest <= 5 ? 5 : rest <= 20 ? 20 : 0;
      if (step !== told)
        left.textContent = !step ? '' : rest < 0 ? `${-rest} too many` : `${rest} ${rest === 1 ? 'character' : 'characters'} left`;
      told = step;
    };
    const grow = () => {
      input.style.setProperty('height', 'auto');
      input.style.setProperty('height', `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`); // with its border, which would lie on the line to write on
    };
    input.addEventListener('input', () => {
      note.textContent = '';
      input.removeAttribute('aria-invalid');
      measure();
      grow();
      on();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      enter();
    });
    measure();
    requestAnimationFrame(grow);
    return {
      input,
      grow,
      later: 0,
      el: h('div', { class: `field ${cls}` }, h('label', { for: id }, label), count, input, left, note),
      refuse(reason, api) {
        note.textContent = reason;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        api.fit();
        // the reason stands under the line, which on a phone can be below the edge (scrollIntoView would move the page as well)
        const under = note.getBoundingClientRect().bottom + 28 - api.body.getBoundingClientRect().bottom;
        if (under > 0) api.body.scrollTop += under;
      },
    };
  }

  /** What happens with a ballot, in plain words. All of it is on a page of the server, or on a slip where there is none. */
  function smallPrint() {
    const counted = ctx.store.counted !== false,
      text = 'How the draw works';
    return h(
      'div',
      { class: 'small vote-print' },
      h('hr', { class: 'rule' }),
      h('p', {
        text: counted
          ? `One person, one ballot. You can change it until New Year, and until then the globe tells nobody how the vote stands. ${whenText(ctx.clock)} one name is drawn from all the ballots, each with the same chance. That person gets a snow globe made only for them.`
          : 'You are trying the globe out, so this ballot stays in your browser. It is not counted, and it does not take part in the draw. The twelve doors are open to you all the same.',
      }),
      h(
        'p',
        {},
        counted
          ? h(
              'a',
              { class: 'link', href: new URL('draw', document.baseURI).href, target: '_blank', rel: 'noopener' },
              text,
              h('span', { class: 'vh', text: ' (opens a new page)' }),
            )
          : h('button', { class: 'link', type: 'button', onclick: () => ctx.ui.open('draw') }, text),
      ),
    );
  }
  /** The same words as on /draw. */
  ctx.ui.define('draw', {
    title: 'How the draw works',
    className: 'draw-slip',
    tall: true,
    async build(el) {
      const { howTheDrawWorks } = await import('../../../shared/draw.js'),
        { lead, parts } = howTheDrawWorks({ closesAt: ctx.clock.changeover, closed: vote.over, counted: ctx.store.counted !== false });
      el.append(
        h('p', { text: lead }),
        ...parts.map((p) =>
          h(
            'section',
            {},
            h('h3', { class: 'kicker', text: p.title }),
            p.text.map((t) => h('p', { class: 'small' }, t.href ? h('a', { class: 'link', href: t.href, text: t.text }) : t)),
          ),
        ),
        h(
          'p',
          {},
          button('Back to the ballot', () => ctx.ui.open('vote')),
        ),
      );
    },
  });

  // ---- afterwards -----------------------------------------------------------------------------------------------------------------
  function done(el, api, { note = '' } = {}) {
    const b = vote.ballot;
    if (!b) return write(el, api);
    api.title('Your ballot is in the hat');
    el.append(
      note ? h('p', { role: 'status', text: note }) : '',
      kept(b),
      h('p', { text: `The other half is in the hat. Lamp ${b.number} on the rim is yours, and it stays on.` }),
      h(
        'p',
        { class: 'vote-acts' },
        button('Change my vote', () => {
          show('change');
          land('[data-now]');
        }),
        button('Show me my lamp', () => {
          casting = true; // the camera is needed elsewhere
          ctx.ui.close('vote');
          casting = false;
          ctx.dome.rest();
          vote.look();
        }),
      ),
      smallPrint(),
    );
    look(b.use, { idea: b.flag ? '' : b.idea, seconds: 2.2 });
  }
  function care(el, api, { flag = 'care' } = {}) {
    const r = careReply(flag, { firstName: vote.name, helplineUrl: helpline() });
    api.title('Your ballot is in the hat');
    el.append(
      h('p', {}, inOnePiece(r.text)),
      h(
        'p',
        {},
        h(
          'a',
          { class: 'btn', href: r.link.href, target: '_blank', rel: 'noopener noreferrer' },
          h('span', { class: 'whole', text: r.link.text }),
          h('span', { class: 'vh', text: ' (opens a new page)' }),
        ),
      ),
      h(
        'p',
        {},
        button('Change my vote', () => {
          show('change');
          land('[data-now]');
        }),
      ),
    );
  }
  function over(el, api) {
    const b = vote.ballot;
    api.title('The hat has gone round');
    el.append(
      h('p', { text: 'Voting ended at midnight on New Year’s Eve. Every ballot has been counted.' }),
      b ? kept(b) : '',
      h(
        'p',
        { class: 'vote-acts' },
        button('See the results', () => ctx.ui.open('results'), 'red'),
        ctx.me?.outcome?.drawn && ctx.ui.has('letter') ? button('Read my letter', () => ctx.ui.open('letter')) : null,
      ),
    );
  }
  function friend(el, api) {
    const name = ctx.owner?.firstName || 'your friend';
    api.title(`${possessive(name)} globe`);
    el.append(
      h(
        'p',
        {},
        slot(
          'You are looking into the globe of {0}. In a globe of your own you get a ballot too. All it takes is a first name.',
          bdi(name),
        ),
      ),
      h(
        'p',
        {},
        button(
          ctx.store?.session ? 'Back to my own globe' : 'Start my own globe',
          (e) => {
            e.currentTarget.disabled = true;
            ctx.ui.startOwn();
          },
          'red',
        ),
      ),
    );
  }

  const views = { write, change: (el, api, o) => write(el, api, { ...o, change: true }), done, care, over, friend };
  function choice(asked) {
    if (!vote.mine) return 'friend';
    if (asked === 'care') return 'care';
    if (vote.over || asked === 'over') return 'over'; // the server says so, whatever the clock of this device shows
    if (asked === 'change' && vote.ballot) return 'change';
    return vote.ballot ? (views[asked] && asked !== 'write' ? asked : 'done') : 'write';
  }
  ctx.ui.define('vote', {
    title: 'Your ballot',
    className: 'vote-slip',
    focus: '[data-now]',
    build(el, data, api) {
      if (now !== api) api.el.addEventListener('keydown', (e) => api.keys?.(e));
      now = api;
      view = choice(data?.view);
      api.keys = null;
      api.el.dataset.view = view;
      api.el.querySelector('.vote-foot')?.remove();
      views[view](el, api, data || {});
      api.sync = () => {
        if (view === 'done' || (vote.over && view !== 'over' && view !== 'friend')) show(choice());
      };
    },
    onClose() {
      now = null;
      view = '';
      seat.leave({ stay: casting });
    },
  });

  // After New Year the same place on the strip leads to the results. Whoever was drawn and has read so finds the letter there, in red, until it is answered.
  const waits = () => {
    const o = vote.mine ? ctx.me?.outcome : null;
    return o?.you === 'won' && !!o.readAt && !o.claim?.sentAt && ctx.ui.has('letter');
  };
  const offer = () => {
    const prize = waits();
    ctx.ui.tool({
      id: 'vote',
      label: prize ? 'Claim your globe' : vote.over ? 'Results' : 'Vote',
      short: prize ? 'Claim' : '',
      icon: 'vote',
      order: 10,
      panel: prize ? 'letter' : vote.over && ctx.ui.has('results') ? 'results' : 'vote',
      hint: 'What should the Saddledome be next?',
      red: () => waits() || (vote.mine && !!ctx.me && !vote.ballot && !vote.over),
    });
  };
  offer();
  for (const e of ['changeover', 'changeover:done', 'outcome']) bus.on(e, offer);
  bus.on('panel', ({ id }) => id === 'letter' && offer());
  bus.on('panel:defined', ({ id }) => {
    if (id === 'results' || id === 'letter') offer();
  });
  bus.on('hat', () => {
    if (!vote.phase && !ctx.ceremony.busy && ctx.ui.panel !== 'vote') ctx.ui.open('vote');
  });
  addEventListener('online', () => {
    if (now && (view === 'write' || view === 'change') && now.el.querySelector('.vote-said:not(:empty)'))
      show(view, { trouble: 'The line is back. Your ballot is still here.' });
  });
  // In the last minute of the year the globe is needed for something else. Only a ballot that is not in the hat yet may stay until the stroke.
  bus.on('changeover', ({ rehearsal } = {}) => {
    if (!now || rehearsal) return;
    const said = now.el.querySelector('.vote-foot .vote-said');
    if (!vote.over && said && (view === 'write' || view === 'change')) said.textContent = 'Under a minute left. Drop it in now.';
    else ctx.ui.close('vote');
  });
  bus.on('changeover:stroke', ({ rehearsal }) => {
    if (now && !rehearsal) ctx.ui.close('vote');
  });

  // ---- enough? A small tag that lets everything happen at once
  let tag = null,
    timer = 0;
  function enough(act, after = 900) {
    clearTimeout(timer);
    if (!act) {
      if (tag && tag === document.activeElement) ctx.engine.canvas.focus({ preventScroll: true });
      tag?.remove();
      tag = null;
    } else if (!tag)
      timer = setTimeout(() => {
        tag = h('button', { class: 'btn vote-skip paper', 'data-edge': 't b r', type: 'button', text: 'Skip' });
        // under the sign in the corner, whatever stands on that
        const sign = ctx.ui.root.querySelector('.corner')?.getBoundingClientRect();
        tag.style.setProperty('--under', `${Math.max(0, sign?.bottom ?? 0)}px`);
        tag.addEventListener('click', () => {
          enough(null);
          act();
        });
        ctx.ui.root.append(tag);
      }, after);
  }
  bus.on('vote:phase', ({ phase }) => enough(phase && phase !== 'burns' ? () => vote.skip() : null));
  // midnight itself is not to be skipped, only when it is told again
  bus.on('changeover', ({ live }) => enough(live ? null : ctx.systems.changeover.skip, 2500));
  bus.on('changeover:done', () => enough(null));
}
