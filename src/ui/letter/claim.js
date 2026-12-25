import { h, uid } from '../dom.js';
import { LIMITS } from '../../../shared/config.js';
import { characters } from '../../../shared/names.js';
import { checkText, oneLine } from '../../../shared/text.js';

// What the winner writes to us: what belongs into the globe, what its plaque says, where it goes, and the short sum that a prize draw in Canada asks for.
// The words for the globe wait in this browser if the slip is closed too early. A full name and an address stay in this page and nowhere else.
//
//   claimForm(ctx, { claim, name, plaque(text), sent(outcome) })  -> element
const ERRORS = {
  'invalid-full-name': 'fullName',
  'invalid-contact': 'contact',
  'invalid-inside': 'inside',
  'invalid-plaque': 'plaque',
  'wrong-answer': 'answer',
};
const DRAFT = 'letter:draft';
let person = { fullName: '', contact: '' };

export function claimForm(ctx, { claim, name, plaque, sent }) {
  const { memory } = ctx,
    old = { inside: claim.inside, plaque: claim.plaque, shown: claim.shown, ...memory.get(DRAFT) };

  /** One question: a printed label, a line to write on, and what is wrong with it if something is. */
  function ask({ id, label, hint, most, value = '', exact = false, many = false, ...more }) {
    const key = uid(id),
      note = h('p', { class: 'small claim-said', id: `${key}-said`, role: 'status' }),
      left = h('span', { class: 'small faint claim-count' }),
      input = h(many ? 'textarea' : 'input', {
        id: key,
        name: id,
        rows: many ? 2 : null,
        dir: 'auto',
        value: value ?? '',
        autocomplete: 'off',
        'aria-describedby': `${hint ? `${key}-hint ` : ''}${key}-said`,
        ...more,
      });
    const grow = () => {
      if (!many || !input.isConnected) return;
      input.style.setProperty('height', 'auto');
      input.style.setProperty('height', `${input.scrollHeight + input.offsetHeight - input.clientHeight}px`); // with its border, which would lie on the line to write on
    };
    const count = () => {
      const n = characters(input.value.trim());
      left.textContent = !exact && n > most * 0.6 ? `${n} of ${most}` : '';
      left.classList.toggle('over', n > most);
    };
    input.addEventListener('input', () => {
      note.textContent = '';
      input.removeAttribute('aria-invalid');
      count();
      grow();
      keep();
    });
    count();
    requestAnimationFrame(grow);
    return {
      input,
      el: h(
        'div',
        { class: `field${exact ? ' exact' : ''} claim-${id}` },
        h('label', { for: key, text: label }),
        hint ? h('p', { class: 'small faint', id: `${key}-hint`, text: hint }) : null,
        input,
        left,
        note,
      ),
      refuse(why) {
        note.textContent = why;
        input.setAttribute('aria-invalid', 'true');
      },
    };
  }

  const inside = ask({
      id: 'inside',
      label: 'What else belongs in there?',
      hint: 'Your dog, your street, a canoe. The Dome is in it already.',
      most: LIMITS.inside,
      value: old.inside,
      many: true,
    }),
    words = ask({ id: 'plaque', label: 'What should the plaque say?', most: LIMITS.plaque, value: old.plaque || name }),
    fullName = ask({
      id: 'fullName',
      label: 'Your full name',
      most: LIMITS.fullName,
      value: person.fullName,
      exact: true,
      autocomplete: 'name',
    }),
    contact = ask({
      id: 'contact',
      label: 'An email address or a phone number',
      most: LIMITS.contact,
      value: person.contact,
      exact: true,
      autocomplete: 'email',
      autocapitalize: 'none',
      spellcheck: 'false',
    }),
    answer = ask({
      id: 'answer',
      label: `And a short sum: what is ${claim.question}?`,
      hint: 'Prize draws in Canada ask for one. A pencil is allowed.',
      most: 6,
      exact: true,
      inputmode: 'numeric',
    }),
    all = { inside, plaque: words, fullName, contact, answer };
  const shown = h('input', { type: 'checkbox', class: 'vh', checked: !!old.shown, onchange: () => keep() });
  const keep = () => {
    memory.set(DRAFT, { inside: inside.input.value, plaque: words.input.value, shown: shown.checked });
    person = { fullName: fullName.input.value, contact: contact.input.value };
    plaque(oneLine(words.input.value).trim() || name);
  };

  const said = h('p', { class: 'small claim-said', role: 'status' }),
    send = h('button', { class: 'btn red', type: 'submit', text: claim.sentAt ? 'Send it again' : 'Send it' });
  /** To the first thing that is not right yet. (scrollIntoView would move whatever lies round the sheet as well.) */
  function back(where) {
    const f = all[where],
      sheet = form.closest('.slip-body');
    f.input.focus({ preventScroll: true });
    if (!sheet) return;
    const a = f.el.getBoundingClientRect(),
      b = sheet.getBoundingClientRect();
    sheet.scrollTo({ top: sheet.scrollTop + a.top - b.top - (b.height - a.height) / 2, behavior: ctx.calm ? 'auto' : 'smooth' });
  }
  /** What can be seen from here is said at once, and all of it at once. The rest is up to whoever keeps the draw. */
  function look() {
    const wrong = [];
    const say = (k, why) => {
      all[k].refuse(why);
      wrong.push(k);
    };
    for (const [k, most] of [
      ['inside', LIMITS.inside],
      ['plaque', LIMITS.plaque],
      ['fullName', LIMITS.fullName],
      ['contact', LIMITS.contact],
    ]) {
      const t = checkText(all[k].input.value, most, 'There is room for');
      if (!t.ok) say(k, t.reason);
    }
    const c = contact.input.value.trim();
    if (!fullName.input.value.trim()) say('fullName', 'Please tell us your full name.');
    if (!/^\S+@\S+\.\S+$/.test(c) && (c.match(/\d/g) ?? []).length < 7)
      say('contact', 'Please leave an email address or a phone number, so we can reach you.');
    if (!answer.input.value.trim()) say('answer', 'This one is still open.');
    return wrong;
  }
  const form = h(
    'form',
    {
      class: 'claim',
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        if (send.disabled) return;
        said.textContent = '';
        const wrong = look();
        if (wrong.length) return back(wrong[0]);
        send.disabled = true;
        send.textContent = 'One moment';
        try {
          const { outcome } = await ctx.store.claim({
            fullName: fullName.input.value,
            contact: contact.input.value,
            inside: inside.input.value,
            plaque: words.input.value,
            answer: answer.input.value,
            shown: shown.checked,
          });
          memory.remove(DRAFT);
          sent(outcome);
        } catch (err) {
          const k = ERRORS[err.code];
          if (k) {
            all[k].refuse(err.message);
            back(k);
          } else
            said.textContent =
              err.code === 'offline'
                ? 'The line is down just now. Everything you wrote is still here.'
                : err.message || 'That did not work. Everything you wrote is still here.';
        } finally {
          send.disabled = false;
          send.textContent = claim.sentAt ? 'Send it again' : 'Send it';
        }
      },
    },
    inside.el,
    words.el,
    h('hr', { class: 'rule' }),
    claim.sentAt ? h('p', { class: 'small', text: 'How to reach you is not shown here again, so please write it once more.' }) : null,
    fullName.el,
    contact.el,
    answer.el,
    h(
      'label',
      { class: 'claim-shown' },
      shown,
      h('span', { class: 'mark' }),
      h('span', { text: 'The others may know my first name. They see nothing else of this.' }),
    ),
    said,
    h('p', {}, send),
    h('p', {
      class: 'small faint',
      text: 'Your name and how to reach you are for making and sending the globe. This page shows them to nobody.',
    }),
  );
  return form;
}
