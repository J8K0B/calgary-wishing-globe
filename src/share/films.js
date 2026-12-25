import { h } from '../ui/dom.js';
import { SHOW, READ, fitText } from '../core/ink.js';
import { possessive } from '../../shared/names.js';
import { FILMS, left, shoot, turning } from './film.js';
import { scrap, sheet, brandsOf } from './print.js';
import { canPass, fileOf, passFile, plain, save } from './send.js';

// The slip that shoots the film. While it runs the globe itself is the viewfinder; Stop gives it back at once.
export function filmView(ctx, el, api, { tune = {} } = {}) {
  const { owner } = ctx;
  let format = '4:5',
    stop = null,
    made = null,
    dead = false;
  const picks = Object.keys(FILMS).map((f) =>
    h(
      'button',
      {
        type: 'button',
        class: 'film-pick',
        'aria-pressed': String(f === format),
        onclick: (e) => {
          format = f;
          for (const b of picks) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        },
      },
      h('i', { class: 'film-shape', 'data-f': f }),
      f === '4:5' ? 'Post 4:5' : 'Story 9:16',
    ),
  );
  const note = h('p', { class: 'small' }),
    go = h('button', { type: 'button', class: 'btn red', onclick: run }, 'Roll'),
    bar = h('i'),
    line = h(
      'div',
      { class: 'film-bar', role: 'progressbar', 'aria-label': 'Film', 'aria-valuemin': 0, 'aria-valuemax': 100, hidden: true },
      bar,
    ),
    acts = h('div', { class: 'acts' }, go),
    frame = h('div', { class: 'film-frame', hidden: true });
  const choose = h('div', { class: 'film-picks', role: 'group', 'aria-label': 'Format' }, picks);
  el.append(frame, h('div', { class: 'film-side' }, note, choose, line, acts));
  const begin = () => {
    note.textContent = ctx.view.inside
      ? 'Seven seconds of what you see now, with snow. The end runs into the beginning.'
      : ctx.calm
        ? 'Seven seconds of the globe, swaying in the snow. The end runs into the beginning.'
        : 'Once round the globe in eight seconds, with snow. The end runs into the beginning.';
  };
  begin();
  let told = 0;
  /** On a tall screen the picture stands in the middle of what the paper leaves free. */
  function finder() {
    const { canvas } = ctx.engine,
      { w, h: high } = FILMS[format],
      { bottom } = ctx.ui.inset || {},
      free = innerHeight - (bottom || 0),
      y = Math.max(0, (free - (innerWidth * high) / w) / 2);
    canvas.style.setProperty('--film-y', `${Math.round(y)}px`);
  }
  async function run() {
    if (stop) return;
    if (turning(ctx)) {
      note.textContent = 'The year turns in a moment. That is better seen than filmed.';
      return;
    }
    stop = new AbortController();
    choose.hidden = true;
    line.hidden = false;
    frame.hidden = true;
    bar.style.setProperty('--p', '0');
    note.textContent = 'Letting it snow first.';
    const halt = h('button', { type: 'button', class: 'btn', onclick: () => stop?.abort() }, 'Stop');
    acts.replaceChildren(halt);
    halt.focus({ preventScroll: true });
    told = 0;
    ctx.ui.announce('Filming. Stop gives the globe back.');
    api.fit();
    setTimeout(finder, 60);
    try {
      const strip = await signature(ctx, format);
      if (dead) return;
      const film = await shoot(ctx, {
        format,
        signal: stop.signal,
        sign: (c, w, hh) => c.drawImage(strip, 0, 0, w, hh),
        ...tune,
        progress(p, rest) {
          bar.style.setProperty('--p', p.toFixed(3));
          const pc = Math.round(p * 100);
          if (pc !== told) {
            told = pc;
            line.setAttribute('aria-valuenow', pc);
            note.textContent = `Filming, ${left(rest)}.`;
          }
        },
      });
      strip.width = 0;
      if (dead) return;
      show(film);
    } catch (e) {
      if (dead) return;
      if (e.name !== 'AbortError' && !e.code) console.error('[share]', e);
      reset();
      note.textContent = e.name === 'AbortError' ? 'Stopped. Nothing was kept.' : e.code ? e.message : 'The film tore. Try once more.';
    } finally {
      stop = null;
      line.hidden = true;
      ctx.engine.canvas.style.removeProperty('--film-y');
    }
  }
  function reset() {
    choose.hidden = false;
    acts.replaceChildren(go);
    frame.hidden = true;
    if (made) {
      URL.revokeObjectURL(made);
      made = null;
    }
    api.fit();
    if (!dead) go.focus({ preventScroll: true });
  }
  function show(film) {
    const file = fileOf(film.blob, `fuji-2027-${film.w}x${film.h}.${film.ext}`),
      can = canPass(file);
    if (made) URL.revokeObjectURL(made);
    made = URL.createObjectURL(film.blob);
    const video = h('video', {
      src: made,
      loop: true,
      muted: true,
      autoplay: true,
      playsinline: true,
      'aria-label': 'The film: the globe in the snow, a few seconds, no sound',
    });
    video.muted = true;
    video.play?.().catch(() => {
      video.controls = true;
    });
    frame.replaceChildren(video);
    frame.style.setProperty('aspect-ratio', `${film.w} / ${film.h}`);
    frame.hidden = false;
    note.textContent = `Ready: ${(film.blob.size / 1e6).toFixed(1)} MB, ${film.ext.toUpperCase()}.`;
    const keep = h(
        'button',
        {
          type: 'button',
          class: `btn${can ? '' : ' seal'}`,
          onclick: () => {
            save(file);
            note.textContent = `Saved as ${file.name}.`;
            ctx.ui.announce('Film saved.');
          },
        },
        'Save',
      ),
      send = can
        ? h(
            'button',
            {
              type: 'button',
              class: 'btn red',
              onclick: async () => {
                if ((await passFile(file, `${possessive(owner.firstName)} Fuji`)) === 'shared') note.textContent = 'On its way.';
              },
            },
            'Send',
          )
        : null;
    acts.replaceChildren(
      ...[
        send,
        keep,
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            onclick: () => {
              reset();
              begin();
            },
          },
          'Another',
        ),
      ].filter(Boolean),
    );
    api.fit();
    ctx.ui.announce('The film is ready.');
    (send || keep).focus({ preventScroll: true });
  }
  const off = ctx.bus.on('changeover', () => stop?.abort());
  return () => {
    off?.();
    dead = true;
    stop?.abort();
    if (made) URL.revokeObjectURL(made);
    made = null;
  };
}

/** What stands in the corners of every picture: whose globe it is, their seal, the stamps, and where it lives. */
async function signature(ctx, format) {
  const { w, h: H } = FILMS[format],
    { owner } = ctx,
    cv = sheet(w, H),
    c = cv.getContext('2d'),
    m = 34,
    { initial } = await import('../ui/book/seal.js'),
    whose = `${possessive(owner.firstName)} Fuji`;
  await ctx.ink.loadGlyphs(`謹賀新年${whose}${initial(owner.firstName)}`);
  for (const [y, h2, a, b] of [[H - 170, 170, 0, 0.5]]) {
    const g = c.createLinearGradient(0, y, 0, y + h2);
    g.addColorStop(0, `rgba(8,8,14,${a})`);
    g.addColorStop(1, `rgba(8,8,14,${b})`);
    c.fillStyle = g;
    c.fillRect(0, y, w, h2);
  }
  c.shadowColor = 'rgba(0,0,0,.55)';
  c.shadowBlur = 7;
  await scrap(c, owner.firstName, m + 36, H - m - 36, 72);
  c.fillStyle = '#f8f0de';
  c.textBaseline = 'alphabetic';
  fitText(c, whose, w * 0.52, 34, SHOW);
  c.fillText(whose, m + 90, H - m - 35);
  c.font = `400 21px ${READ}`;
  c.fillText(brandsOf(ctx), m + 90, H - m - 6);
  c.textAlign = 'right';
  c.fillText(plain(location.origin), w - m, H - m - 6);
  c.font = `400 34px ${SHOW}`;
  c.textAlign = 'center';
  [...'謹賀新年'].forEach((ch, i) => c.fillText(ch, w - m - 17, m + 32 + i * 38));
  return cv;
}
