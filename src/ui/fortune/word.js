import { h, uid } from '../dom.js';
import { bar, block, disc } from '../icons.js';
import './fortune.css';

// "Say a word", for whoever has no keyboard at hand: one line to write on. What is answered, and how, is in src/rites/words.system.js.
const bubble = (size = 26) =>
  block(
    'M4 5.2Q3 5.2 3 6.8L3.4 20.6Q3.5 22 5 22L8.6 21.9L7.4 28.8L15.4 21.8L27.4 21.4Q28.8 21.3 28.8 19.8L29 6.4Q29 4.7 27.4 4.8ZM5.6 7.6L26.6 7.2L26.4 19L14.4 19.4L10.6 22.8L11.2 19.5L5.9 19.6Z',
    [bar(16, 8.6, 15.8, 14.6, 3.4, 2.2), disc(15.8, 17, 1.5)].join(''),
    { size },
  );
const QUIET = [
  'Nothing stirred. Try a greeting, or what people here shout when things go well.',
  'It was heard, but nobody knew what to do about it. Try the name of the team, or of a river.',
  'Not a hat moved. It does know who you are, though.',
];

export function installWord(ctx, rite) {
  ctx.ui.define('word', {
    title: 'Say a word',
    kicker: 'Out loud, if you like',
    focus: 'input',
    className: 'word-slip',
    build(el, data, api) {
      const id = uid('word'),
        field = h('input', {
          id,
          type: 'text',
          maxlength: 40,
          autocomplete: 'off',
          autocapitalize: 'off',
          spellcheck: 'false',
          enterkeyhint: 'send',
          'aria-describedby': `${id}-hint`,
        }),
        told = h('p', { class: 'small', role: 'status' });
      let misses = 0;
      const send = (e) => {
        e.preventDefault();
        if (!field.value.trim()) return field.focus();
        const { value } = field;
        field.blur(); // the keyboard of a phone goes away first: what comes next wants the whole glass
        if (rite.say(value)) {
          if (ctx.ui.panel === 'word') api.close();
          return;
        }
        told.textContent = QUIET[misses++ % QUIET.length];
        field.select();
        api.fit?.();
      };
      el.append(
        h(
          'form',
          { onsubmit: send },
          h(
            'div',
            { class: 'field' },
            h('label', { for: id, text: 'Some words are answered here. Which ones is for you to find out.' }),
            field,
          ),
          h('p', { class: 'small faint', id: `${id}-hint`, text: 'What one shouts in a white hat. A greeting. Your own name.' }),
          h('p', { class: 'word-act' }, h('button', { class: 'btn red', type: 'submit', text: 'Say it' })),
        ),
        told,
      );
    },
  });
  ctx.ui.tool({
    id: 'word',
    label: 'Say a word',
    icon: bubble,
    order: 95,
    panel: 'word',
    hint: 'Some of them are answered. On a keyboard, simply type.',
  });
}
