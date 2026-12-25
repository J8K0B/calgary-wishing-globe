import { h, s, bdi, slot, uid } from '../ui/dom.js';
import { checkFirstName } from '../../shared/names.js';
import { copy, globeUrl, pass, plain, tally } from './send.js';

// Shake one for a friend. The shake is the wrapping: write a name, shake the globe by whatever means, and a pochibukuro (the small
// envelope New Year gifts come in) is tied up with their name on it. The link greets them: "Aiko shook this globe for you, Ben."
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
        envelope(friend, ctx.calm),
        h('div', {}, done, told, field, h('div', { class: 'acts' }, give, by, again)),
      ),
    );
    ctx.audio.play('paper', { gain: 0.5, caption: 'paper is folded, a cord is tied' });
    api.fit();
    done.focus({ preventScroll: true }); // the next Tab is Send it
  }
  return () => {
    for (const f of off) f?.();
  };
}
/** Whom the visitor shook a globe for, so that a friend's lantern can hang beside their own. Only here, on this device. */
function remember(ctx, name) {
  const old = ctx.memory.get('gifts', []) || [],
    key = name.toLocaleLowerCase();
  ctx.memory.set('gifts', [...old.filter((g) => g.name.toLocaleLowerCase() !== key), { name, at: ctx.clock.now() }].slice(-24));
  ctx.bus.emit('gift', { name });
}

/** The envelope: washi, a red band, the name down the middle or across, and the red and white cord that ties itself. */
function envelope(name, calm) {
  const east = /^[\u3005-\u30ff\u3400-\u9fff\uac00-\ud7af\s・ー]+$/.test(name),
    n = [...name].length,
    cord = 'M4 118 C28 113 48 116 59 117 M116 118 C92 113 72 116 61 117',
    bow =
      'M60 117 C40 92 18 96 24 111 C29 121 48 119 60 117 C72 119 91 121 96 111 C102 96 80 92 60 117 M60 117 C52 128 44 137 33 146 M60 117 C68 128 76 137 87 146';
  const label = east
    ? [...name].slice(0, 6).map((ch, i, a) =>
        s(
          'text',
          {
            x: 60,
            y: 60 + (i - (a.length - 1) / 2) * Math.min(24, 66 / a.length),
            'text-anchor': 'middle',
            'dominant-baseline': 'central',
            'font-size': Math.min(24, 62 / a.length),
            lang: 'ja',
          },
          ch,
        ),
      )
    : s(
        'text',
        {
          x: 60,
          y: 66,
          'text-anchor': 'middle',
          'font-size': Math.min(27, 150 / Math.max(3, n)),
          direction: /[\u0590-\u08ff]/.test(name) ? 'rtl' : 'ltr',
        },
        name,
      );
  return s(
    'svg',
    { class: calm ? 'pochi' : 'pochi tying', viewBox: '0 0 120 168', width: 104, height: 146, 'aria-hidden': 'true', focusable: 'false' },
    s('path', { class: 'pochi-back', d: 'M11 7 Q60 4 109 7 L110 161 Q60 164 10 161 Z' }),
    s('path', { class: 'pochi-flap', d: 'M11 7 Q60 4 109 7 L108.500 24 Q60 30 11 24 Z' }),
    s('path', { class: 'pochi-sun', d: 'M10 134 Q36 104 74 128 T110 132 L110 161 Q60 164 10 161 Z' }),
    s('g', { class: 'pochi-name' }, label),
    s('path', { class: 'pochi-cord white', d: cord, pathLength: 100 }),
    s('path', { class: 'pochi-cord red', d: cord, pathLength: 100 }),
    s('path', { class: 'pochi-cord white bow', d: bow, pathLength: 100 }),
    s('path', { class: 'pochi-cord red bow', d: bow, pathLength: 100 }),
    s('circle', { class: 'pochi-knot', cx: 60, cy: 117, r: 4.2 }),
  );
}
