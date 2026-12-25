import { h, s, bdi, slot, uid } from '../ui/dom.js';
import { checkFirstName } from '../../shared/names.js';
import { copy, globeUrl, pass, plain, tally } from './send.js';

// Shake one for a friend. The shake is the wrapping: write a name, shake the globe by whatever means, and a parcel in brown paper is tied up, with their name on
// the tag. The link greets them: "Riley shook this globe for you, Sam."
export function giftView(ctx, el, api) {
  const { owner, bus } = ctx,
    id = uid('gift'),
    nid = uid('gift'),
    why = h('p', { class: 'small', id: nid }),
    off = [];
  let friend = '',
    wrapped = false;
  const input = h('input', {
      id,
      type: 'text',
      maxlength: 60,
      autocomplete: 'off',
      autocapitalize: 'words',
      autocorrect: 'off',
      spellcheck: 'false',
      enterkeyhint: 'done',
      dir: 'auto',
      'aria-describedby': nid,
    }),
    name = h('bdi', { text: 'a friend' });
  const shake = h('button', { type: 'submit', class: 'btn red' }, ctx.ui.icon('shake', 22), h('span', {}, 'Shake it for ', name)),
    form = h(
      'form',
      { class: 'gift-ask', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: id, text: 'Your friend’s first name' }), input),
      why,
      shake,
    );
  const tell = (t, no) => {
      why.classList.toggle('no', !!no);
      why.textContent = t;
    },
    hint = 'The shake is the wrapping. Shaking the globe yourself counts too.';
  tell(hint);
  el.append(form);
  if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true }); // a phone's keyboard waits for a tap
  input.addEventListener('input', () => {
    const r = checkFirstName(input.value);
    name.textContent = r.ok ? r.value : 'a friend';
    if (r.ok || r.code === 'empty') tell(hint);
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = checkFirstName(input.value);
    if (!r.ok) {
      tell(r.reason, true);
      input.setAttribute('aria-invalid', 'true');
      ctx.ui.announce(r.reason);
      input.focus();
      return;
    }
    input.blur();
    ctx.shake(0.95, { how: 'button' });
  });
  off.push(
    bus.on('shake', () => {
      const r = checkFirstName(input.value);
      if (wrapped || !r.ok) return;
      wrapped = true;
      friend = r.value;
      setTimeout(wrap, ctx.calm ? 60 : 900);
    }),
  );

  function wrap() {
    if (!el.isConnected) return;
    const url = globeUrl(owner.shareId, friend),
      told = h('p', { class: 'small', role: 'status' }),
      field = h('p', { class: 'share-url small', translate: 'no', text: plain(url) });
    const sent = (how) => {
      if (how === 'cancelled') return;
      told.replaceChildren(
        ...(how === 'shared'
          ? slot('On its way to {0}.', bdi(friend))
          : how === 'copied'
            ? slot('Copied. Paste it to {0}.', bdi(friend))
            : ['Select the address and copy it.']),
      );
      field.hidden = how === 'shared';
      remember(ctx, friend);
      ctx.ui.announce(told.textContent);
      api.fit();
    };
    const give = h(
      'button',
      {
        type: 'button',
        class: 'btn red',
        onclick: async () =>
          sent(
            await pass({
              title: `A globe for ${friend}`,
              text: `${owner.firstName} shook this globe for you, ${friend}. ${tally(ctx.eggs)}`,
              url,
            }),
          ),
      },
      'Send it',
    );
    const again = h('button', { type: 'button', class: 'btn', onclick: () => api.rebuild({ view: 'gift' }) }, 'Another friend'),
      by = navigator.share
        ? h('button', { type: 'button', class: 'btn', onclick: async () => sent((await copy(url)) ? 'copied' : 'shown') }, 'Copy')
        : null;
    told.append(...slot('When {0} opens it the snow is falling hard, and the globe says who shook it.', bdi(friend)));
    field.hidden = true;
    const done = h('p', { class: 'gift-for', tabindex: '-1' }, slot('Wrapped for {0}.', bdi(friend)));
    el.replaceChildren(
      h(
        'div',
        { class: 'gift-done' },
        parcel(friend, ctx.calm),
        h('div', {}, done, told, field, h('div', { class: 'acts' }, give, by, again)),
      ),
    );
    ctx.audio.play('paper.fold', { gain: 0.6, caption: 'paper is folded, a cord is tied' });
    api.fit();
    done.focus({ preventScroll: true }); // the next Tab is Send it
  }
  return () => {
    for (const f of off) f?.();
  };
}
/** Whom the visitor shook a globe for. Only here, on this device. */
function remember(ctx, name) {
  const old = ctx.memory.get('gifts', []) || [],
    key = name.toLocaleLowerCase();
  ctx.memory.set('gifts', [...old.filter((g) => g.name.toLocaleLowerCase() !== key), { name, at: ctx.clock.now() }].slice(-24));
  ctx.bus.emit('gift', { name });
}

/** The parcel: brown paper, a red and white cord that ties itself with a bow as wide as a lasso, and a luggage tag with the name. */
function parcel(name, calm) {
  const n = [...name].length,
    cord = 'M66 26 C67 60 65 104 66 134 M8 78 C44 81 92 75 126 79',
    bow =
      'M66 78 C50 52 20 52 26 68 C31 80 52 80 66 78 C80 80 101 80 106 68 C112 52 82 52 66 78 M66 78 C58 90 50 97 38 103 M66 78 C73 92 82 98 95 101',
    size = Math.min(25, 132 / Math.max(4, n));
  return s(
    'svg',
    { class: calm ? 'parcel' : 'parcel tying', viewBox: '0 0 134 150', width: 124, height: 139, 'aria-hidden': 'true', focusable: 'false' },
    s('path', { class: 'parcel-side', d: 'M8 30 L20 14 L119 13 L126 28 Z' }),
    s('path', { class: 'parcel-front', d: 'M8 30 L126 28 L126 132 Q67 137 9 133 Z' }),
    s('path', { class: 'parcel-fold', d: 'M20 14 L66 27 L119 13 M8 30 L66 27 L126 28 M66 14 L66 27' }),
    s('path', { class: 'parcel-cord white', d: cord, pathLength: 100 }),
    s('path', { class: 'parcel-cord red', d: cord, pathLength: 100 }),
    s('path', { class: 'parcel-cord white bow', d: bow, pathLength: 100 }),
    s('path', { class: 'parcel-cord red bow', d: bow, pathLength: 100 }),
    s('circle', { class: 'parcel-knot', cx: 66, cy: 78, r: 4.4 }),
    s(
      'g',
      { class: 'parcel-tag' },
      s('path', { class: 'parcel-string', d: 'M66 80 C56 88 44 92 30 104' }),
      s('path', {
        class: 'parcel-paper',
        'fill-rule': 'evenodd',
        d: 'M16 104 L30 94 L118 94 L118 130 L30 130 L16 120 Z M30.500 112 a3.200 3.200 0 1 0 -6.400 0 a3.200 3.200 0 1 0 6.400 0 Z',
      }),
      s(
        'text',
        {
          x: 74,
          y: 112 + size * 0.3,
          'text-anchor': 'middle',
          'font-size': size,
          textLength: n > 14 ? 80 : null,
          direction: /[\u0590-\u08ff]/.test(name) ? 'rtl' : 'ltr',
        },
        name,
      ),
    ),
  );
}
