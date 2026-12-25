import { h } from '../ui/dom.js';
import { Studio } from './studio.js';
import { FORMATS, composeCard, inked } from './card.js';
import { canPass, fileOf, passFile, save } from './send.js';

// The slip that prints New Year cards: the camera clicks once, two cards come out of the press, one for a post and one for a story.
const LIMIT = 3e6,
  breathe = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** One still of the globe, for both cards. */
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

export function cardView(ctx, el, api) {
  const { clock, owner, eggs } = ctx,
    state = { format: '4:5', cards: {}, dead: false, busy: false, anew: false },
    urls = new Set();
  const alt = (f) =>
    `New Year card, ${f}: ${ctx.view.inside ? 'a view from inside the globe' : 'the globe before a red sun'}, 謹賀新年, ${owner.firstName} with a red seal, ${eggs.count} of ${eggs.total} stamps.`;
  const cards = Object.entries(FORMATS).map(([f, { w, h: hh, label }]) => {
    const sheet = h('span', { class: 'card-sheet', 'data-f': f }),
      b = h(
        'button',
        { type: 'button', class: 'card-pick', 'aria-pressed': String(f === state.format), onclick: () => choose(f) },
        sheet,
        h('span', { class: 'card-name' }, h('b', { text: label }), ` ${f}`),
      );
    sheet.style.setProperty('aspect-ratio', `${w} / ${hh}`);
    return { f, b, sheet };
  });
  const note = h('p', { class: 'small card-note', role: 'status', text: 'The ink is drying.' }),
    send = h('button', { type: 'button', class: 'btn red', disabled: true, onclick: give }, 'Send'),
    keep = h('button', { type: 'button', class: 'btn', disabled: true, onclick: store }, 'Save'),
    again = h('button', { type: 'button', class: 'btn', disabled: true, onclick: () => make() }, 'Another');
  const whole = ctx.view.inside
    ? h(
        'button',
        {
          type: 'button',
          class: 'link',
          onclick: async () => {
            tell('Stepping back to the desk.');
            state.whole = true;
            await ctx.rig.home();
            if (!state.dead) {
              await breathe(300);
              make();
            }
          },
        },
        'Rather the whole globe?',
      )
    : null;
  el.append(
    h(
      'div',
      { class: 'cards', role: 'group', 'aria-label': 'Format' },
      cards.map((c) => c.b),
    ),
    h('div', { class: 'card-side' }, h('div', { class: 'acts' }, send, keep, again), note),
  );
  const tell = (...t) => note.replaceChildren(...t.flat()),
    current = () => state.cards[state.format];

  function choose(f) {
    state.format = f;
    for (const c of cards) c.b.setAttribute('aria-pressed', String(c.f === f));
    ready();
  }
  function ready() {
    const c = current(),
      can = !!c && canPass(c.file);
    for (const b of [send, keep]) b.disabled = !c;
    again.disabled = state.busy;
    send.hidden = !!c && !can;
    keep.classList.toggle('seal', !!c && !can);
    if (c && !state.busy)
      tell(
        ...(whole && !state.whole
          ? ['The view from where you stand. ', whole]
          : [
              clock.turned ? 'With the year, your name, your seal and your stamps. ' : 'It asks them to come back when the year turns. ',
              h('span', { class: 'faint', text: 'No word about a wish.' }),
            ]),
      );
  }
  async function make() {
    if (state.busy) {
      state.anew = true;
      return;
    }
    let lost = false;
    state.busy = true;
    state.anew = false;
    again.disabled = true;
    tell('The ink is drying.');
    for (const c of cards) c.sheet.classList.add('drying');
    try {
      await breathe(ctx.calm ? 60 : 420);
      if (state.dead) return;
      ctx.audio.play('wood.knock', { gain: 0.35, rate: 1.7, caption: 'a shutter clicks' });
      const shot = takeShot(ctx);
      await breathe();
      for (const c of cards) {
        if (state.dead) return;
        if (state.anew) break;
        const card = await composeCard(ctx, c.f, shot),
          blob = await pressed(card);
        card.width = 0;
        if (state.dead) return;
        const file = fileOf(blob, `nengajo-2027-${c.f.replace(':', 'x')}.jpg`),
          url = URL.createObjectURL(blob),
          old = c.sheet.firstChild;
        urls.add(url);
        state.cards[c.f] = { file, url };
        const img = h('img', { src: url, alt: alt(c.f), draggable: 'false' });
        await img.decode().catch(() => {});
        c.sheet.replaceChildren(img);
        c.sheet.classList.remove('drying');
        if (old?.src) {
          URL.revokeObjectURL(old.src);
          urls.delete(old.src);
        }
        ctx.audio.play('stamp', { gain: 0.3, caption: ' ' });
        ready();
        api.fit();
        await breathe(30);
      }
      shot.picture.width = 0;
      if (shot.outline) shot.outline.width = 0;
      if (!state.anew) ctx.ui.announce('Two New Year cards are ready.');
    } catch (e) {
      console.error('[share]', e);
      for (const c of cards) c.sheet.classList.remove('drying');
      lost = true;
    } finally {
      state.busy = false;
      if (!state.dead) {
        if (current()) ready();
        again.disabled = false;
        if (lost) tell('The card did not come out. Try once more.');
        if (state.anew) make();
      }
    }
  }
  async function give() {
    const c = current();
    if (!c) return;
    const r = await passFile(c.file, `A New Year card from ${owner.firstName}`);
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
  make();
  return () => {
    state.dead = true;
    for (const u of urls) URL.revokeObjectURL(u);
    urls.clear();
    state.cards = {};
  };
}
