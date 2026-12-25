import { h, uid } from '../ui/dom.js';
import { choiceRow } from '../ui/settings.js';
import { useById } from '../../shared/uses.js';
import { Studio } from './studio.js';
import { FORMATS, HAILS, LINE, composeCard, inked } from './card.js';
import { canPass, fileOf, passFile, save } from './send.js';

// The slip that prints greeting cards. The camera clicks once, and the card comes out of the press in whichever of the three formats one looks at. How it begins,
// the line under it and whether it tells what one voted for are up to the visitor. What they write stays in this browser until they send the card themselves.
const LIMIT = 3e6,
  MOST = 60, //    characters in the line
  KEY = 'card', // what was written last: { hail, line, tell }
  breathe = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** One still of the globe, for all cards. */
export function takeShot(ctx) {
  const inside = ctx.view.inside,
    phone = matchMedia('(pointer: coarse)').matches,
    n = phone ? 1000 : 1120,
    at = inside ? { view: 'here' } : { view: 'globe', wide: 0.822, drop: -0.58 },
    s = new Studio(ctx, n, n, { aperture: inside ? 0.6 : 1 });
  try {
    s.stand(at);
    for (let i = 0; i < 6; i++) s.pass(1 / 30);
    s.stand(at);
    const picture = s.still(phone ? 1.1 : 1.4),
      outline = inside ? null : s.outline();
    return { picture, outline, whole: !inside, box: outline && inked(outline) };
  } finally {
    s.close();
  }
}
/** As a JPEG that any messenger takes. */
async function pressed(card) {
  for (let q = 0.93; ; q -= 0.07) {
    const b = await new Promise((ok) => card.toBlob(ok, 'image/jpeg', q));
    if (!b) throw new Error('no picture');
    if (b.size < LIMIT || q < 0.5) return b;
  }
}
/** What a card wishes by itself: Christmas until Boxing Day, then the New Year, and after the middle of January just greetings. */
export function hailFor(now) {
  const d = new Date(now - 6 * 36e5), // Calgary's calendar
    m = d.getUTCMonth(),
    day = d.getUTCDate();
  return m === 11 && day <= 26 ? 'christmas' : m === 11 || (m === 0 && day <= 14) ? 'year' : 'greetings';
}

export function cardView(ctx, el, api) {
  const { clock, owner, memory } = ctx,
    old = memory.get(KEY, null) || {},
    ballot = ctx.systems.vote?.ballot ?? null,
    state = {
      format: '4:5',
      hail: HAILS[old.hail] ? old.hail : hailFor(clock.now()),
      line: typeof old.line === 'string' ? old.line : LINE,
      tell: !!(old.tell && ballot),
      made: {}, //  format → { file, url, of }
      shot: null,
    },
    urls = new Set();
  let dead = false,
    busy = false,
    due = 0;
  /** What is on a card with these words: a card that says something else has to be printed again. */
  const saying = () => JSON.stringify([state.hail, state.line.trim(), state.tell, state.shot?.at]),
    current = () => {
      const c = state.made[state.format];
      return c?.of === saying() ? c : null;
    };
  const alt = () =>
    `${HAILS[state.hail]} Calgary. A postcard in big letters with a picture in each of them${ctx.view.inside && !state.whole ? ', and a round view from inside the globe' : ', and the snow globe before the Rockies'}. ` +
    `${state.line.trim()} ${owner.firstName}.${state.tell ? ` The ticket on it says: ${choice()}.` : ''}`;
  const choice = () => (ballot.use === 'own' && ballot.idea ? ballot.idea : useById[ballot.use]?.title);

  // ---- the slip
  const sheet = h('div', { class: 'card-sheet drying', 'data-f': state.format }),
    note = h('p', { class: 'small card-note', role: 'status' }),
    send = h('button', { type: 'button', class: 'btn red', disabled: true, onclick: give }, 'Send'),
    keep = h('button', { type: 'button', class: 'btn', disabled: true, onclick: store }, 'Save'),
    again = h('button', { type: 'button', class: 'btn', disabled: true, onclick: () => click() }, 'New picture'),
    picks = Object.entries(FORMATS).map(([f, { label, note: size }]) =>
      h(
        'button',
        { type: 'button', class: 'film-pick', 'aria-pressed': String(f === state.format), 'aria-label': `${label}, ${size}`, 'data-f': f, onclick: () => choose(f) }, // prettier-ignore
        h('i', { class: 'film-shape', 'data-f': f }),
        label,
      ),
    );
  const id = uid('line'),
    input = h('input', {
      id,
      type: 'text',
      maxlength: MOST,
      autocomplete: 'off',
      enterkeyhint: 'done',
      dir: 'auto',
      value: state.line,
      placeholder: LINE,
      oninput: () => {
        state.line = input.value;
        remember();
        soon(700);
      },
      onkeydown: (e) => {
        if (e.key === 'Enter') input.blur();
      },
    });
  const form = h(
    'div',
    { class: 'card-form' },
    h('div', { class: 'field' }, h('label', { for: id, text: 'Your line on the card' }), input),
    choiceRow({
      name: 'It begins with',
      options: [
        ['greetings', 'Greetings'],
        ['christmas', 'Merry Christmas'],
        ['year', 'Happy New Year'],
      ],
      value: state.hail,
      change: (v) => {
        state.hail = v;
        remember();
        soon();
      },
    }),
    ballot &&
      h(
        'label',
        { class: 'opt card-tell' },
        h('input', {
          type: 'checkbox',
          class: 'vh',
          checked: state.tell,
          onchange: (e) => {
            state.tell = e.target.checked;
            remember();
            soon();
          },
        }),
        h('span', { class: 'mark', 'aria-hidden': 'true' }),
        'Say what I voted for',
      ),
  );
  const whole = ctx.view.inside ? h('button', { type: 'button', class: 'link', onclick: back }, 'Rather the whole globe?') : null;
  el.append(
    h('div', { class: 'card-stage' }, sheet),
    h(
      'div',
      { class: 'card-side' },
      h('div', { class: 'film-picks card-picks', role: 'group', 'aria-label': 'Format' }, picks),
      h('div', { class: 'acts' }, send, keep, again),
    ),
    note,
    form,
  );
  shape();
  const tell = (...t) => note.replaceChildren(...t.flat().filter(Boolean));

  function remember() {
    memory.set(KEY, { hail: state.hail, line: state.line, tell: state.tell });
  }
  function shape() {
    const { w, h: high } = FORMATS[state.format];
    sheet.dataset.f = state.format;
    sheet.style.setProperty('aspect-ratio', `${w} / ${high}`);
  }
  function choose(f) {
    if (f === state.format) return;
    state.format = f;
    for (const b of picks) b.setAttribute('aria-pressed', String(b.dataset.f === f));
    shape();
    const c = state.made[f];
    sheet.replaceChildren(...(c ? [c.img] : []));
    if (current()) ready();
    else soon();
    api.fit();
  }
  function ready() {
    const c = current(),
      can = !!c && canPass(c.file);
    for (const b of [send, keep]) b.disabled = !c;
    again.disabled = busy;
    send.hidden = !!c && !can;
    keep.classList.toggle('red', !!c && !can);
    sheet.classList.toggle('drying', !c);
    if (!c) tell('The ink is drying.');
    else if (whole && !state.whole) tell('The view from where you stand. ', whole);
    else
      tell(ballot && !state.tell ? 'It says nothing about your vote.' : 'Your globe as it looks right now, with your name and your brand.');
  }
  /** The words have changed: print soon, but not at every letter. */
  function soon(ms = 60) {
    ready();
    clearTimeout(due);
    due = setTimeout(print, ms);
  }
  async function back() {
    tell('Stepping back to the desk.');
    state.whole = true;
    await ctx.rig.home();
    if (dead) return;
    await breathe(300);
    if (!dead) click();
  }
  /** The camera clicks. */
  function click() {
    if (busy) return;
    clearTimeout(due);
    again.disabled = true;
    sheet.classList.add('drying');
    tell('Hold still.');
    due = setTimeout(
      () => {
        if (dead) return;
        try {
          ctx.audio.play('wood.knock', { gain: 0.35, rate: 1.7, caption: 'a shutter clicks' });
          const shot = takeShot(ctx);
          drop(state.shot);
          state.shot = { ...shot, at: clock.now() };
        } catch (e) {
          console.error('[share]', e);
        }
        if (state.shot) print();
        else lost();
      },
      ctx.calm ? 60 : 420,
    );
  }
  function drop(shot) {
    if (shot?.picture) shot.picture.width = 0;
    if (shot?.outline) shot.outline.width = 0;
  }
  function lost() {
    sheet.classList.remove('drying');
    again.disabled = false;
    tell('The card did not come out. Try a new picture.');
  }
  async function print() {
    if (busy || dead || !state.shot || current()) return; // whoever is printing looks once more when done
    busy = true;
    ready();
    const f = state.format,
      of = saying();
    let failed = false;
    try {
      const card = await composeCard(ctx, f, state.shot, {
          hail: state.hail,
          line: state.line.trim(),
          tell: state.tell ? ballot : null,
          pause: () => breathe(),
        }),
        blob = await pressed(card);
      card.width = 0;
      if (dead) return;
      const url = URL.createObjectURL(blob),
        img = h('img', { src: url, alt: alt(), draggable: 'false' });
      urls.add(url);
      await img.decode().catch(() => {});
      const before = state.made[f];
      state.made[f] = { file: fileOf(blob, `greetings-from-calgary-${f.replace(':', 'x')}.jpg`), url, img, of };
      if (f === state.format) sheet.replaceChildren(img);
      if (before) {
        URL.revokeObjectURL(before.url);
        urls.delete(before.url);
      }
      if (!before) ctx.audio.play('paper', { gain: 0.4, caption: ' ' });
      if (current()) ctx.ui.announce('The card is ready.');
      api.fit();
    } catch (e) {
      console.error('[share]', e);
      failed = true;
    } finally {
      busy = false;
      if (!dead) {
        ready();
        if (failed) lost();
        else if (!current()) soon();
      }
    }
  }
  async function give() {
    const c = current();
    if (!c) return;
    const r = await passFile(c.file, `Greetings from Calgary, from ${owner.firstName}`);
    if (r === 'shared') tell('On its way.');
    else if (r === 'failed') store();
  }
  function store() {
    const c = current();
    if (!c) return;
    save(c.file);
    tell('Saved as ', h('b', { text: c.file.name }), '.');
    ctx.ui.announce('Card saved.');
  }
  click();
  return () => {
    dead = true;
    clearTimeout(due);
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
    drop(state.shot);
    state.made = {};
  };
}
