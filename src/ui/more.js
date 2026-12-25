import { REVISION } from 'three';
import { h } from './dom.js';
import { icon } from './icons.js';
import { describeScene } from './a11y.js';
import { privacy } from './kept.js';

// What does not need a place on the strip: More, the scene in words, and a page about the globe.
export function defineMore(ctx, slips, bar, say) {
  const { bus } = ctx;
  slips.define('more', {
    title: 'More',
    build(el) {
      el.append(
        h(
          'ul',
          { class: 'rows' },
          bar.rest().map((t) => {
            const on = t.state?.(),
              name = typeof t.icon === 'function' ? t.icon() : t.icon;
            return h(
              'li',
              {},
              h(
                'button',
                {
                  class: 'row',
                  type: 'button',
                  'data-tool': t.id,
                  'aria-pressed': t.state ? String(!!on) : null,
                  onclick: (e) => bar.use(t, e),
                },
                typeof name === 'string' ? icon(name, 28) : name,
                h(
                  'span',
                  { class: 'row-text' },
                  h('span', { class: 'row-name' }, typeof t.label === 'function' ? t.label() : t.label, on ? ' (on)' : ''),
                  t.hint ? h('small', { text: t.hint }) : null,
                ),
              ),
            );
          }),
        ),
      );
    },
  });
  bus.on('tools', () => {
    if (slips.panel === 'more') slips.rebuild('more');
  });

  slips.define('scene', {
    title: 'The scene in words',
    build(el, data, api) {
      const words = h('div', { class: 'scene-words', role: 'status', 'aria-live': 'polite' });
      const tell = () => {
        words.replaceChildren(...describeScene(ctx).map((t) => h('p', { text: t })));
        api.fit();
      };
      const said = say.log.slice(-6);
      el.append(
        words,
        h('p', {}, h('button', { class: 'btn', type: 'button', onclick: tell, text: 'Look again' })),
        ...(said.length
          ? [
              h(
                'section',
                { class: 'sect small' },
                h('h3', { text: 'Said a moment ago' }),
                h(
                  'ul',
                  {},
                  said.map((t) => h('li', { text: t })),
                ),
              ),
            ]
          : []),
      );
      tell();
    },
  });

  slips.define('about', {
    title: 'About this globe',
    build(el) {
      const touch = matchMedia('(pointer: coarse)').matches,
        keys = touch
          ? [
              ['Drag', 'turn the globe'],
              ['Pinch', 'go in, and out again'],
              ['Double-tap', 'fly to a thing'],
              ['Hold', 'breathe on the glass'],
              ['Flick', 'shake'],
            ]
          : [
              ['Drag, arrow keys', 'turn the globe'],
              ['Wheel, + and −', 'go in, and out again'],
              ['Double-click', 'fly to a thing'],
              ['Hold', 'breathe on the glass'],
              ['Space', 'shake'],
              ['Tab, Enter', 'choose a thing, touch it'],
              ['G', 'name what is near'],
              ['P', 'photo mode'],
              ['Home, Escape', 'step back out'],
            ];
      const sect = (title, ...kids) => h('section', { class: 'sect small' }, h('h3', { text: title }), kids);
      // the server has a page about the draw. Without one, the slip of the ballot tells the same (src/ui/vote)
      const draw =
        ctx.store?.kind === 'api'
          ? h(
              'a',
              { class: 'btn', href: new URL('draw', document.baseURI).href, target: '_blank', rel: 'noopener' },
              'How the draw works',
              h('span', { class: 'vh', text: ' (opens a new page)' }),
            )
          : slips.has('draw')
            ? h('button', { class: 'btn', type: 'button', onclick: () => slips.open('draw'), text: 'How the draw works' })
            : null;
      el.append(
        h('p', {
          text: 'Calgary under glass, with the Saddledome in the middle and the Rockies behind it. Everything here is worked out in code and drawn live. No photographs, no film, no recordings. Inside it is always Calgary time, under tonight’s moon.',
        }),
        sect(
          'The vote',
          h('p', {
            text: ctx.clock.turned
              ? 'What should the Saddledome be next? Until New Year everybody could take a ballot from the great white hat, look at each idea on the floor of the Dome, and mark one. One person, one ballot.'
              : 'What should the Saddledome be next? Take a ballot from the great white hat, look at each idea on the floor of the Dome, and mark one. One person, one ballot, and you can change it until New Year.',
          }),
          h('p', {
            text: ctx.clock.turned
              ? 'Every ballot lit a lamp on the rim, and the lamps stay on. How the vote stood was a secret until midnight in Calgary. Then the count was opened and one name came out of the hat. That person gets a snow globe made only for them.'
              : 'Every ballot lights a lamp on the rim. How the vote stands stays a secret until midnight in Calgary. Then the count is opened and one name comes out of the hat. That person gets a snow globe made only for them.',
          }),
          draw ? h('p', {}, draw) : null,
        ),
        sect(
          'The Brand Book',
          h('p', {
            text: `${ctx.eggs.catalog.length} things are hidden in here. Each one you find leaves its brand in your book. Turn the globe, get close, touch what looks back at you, and come by at another hour.`,
          }),
        ),
        sect(
          'Finding your way',
          h(
            'dl',
            { class: 'keys' },
            keys.map(([k, t]) => [h('dt', { text: k }), h('dd', { text: t })]),
          ),
        ),
        sect(
          'Where we are',
          h('p', {
            text: 'The place where the Elbow meets the Bow is called Mohkinstsis, which means elbow. This is Treaty 7 land, home of the Siksika, Kainai, Piikani, Tsuut’ina and Îyârhe Nakoda. Their camp at the Stampede has been there since 1912.',
          }),
        ),
        sect(
          'What is kept',
          privacy(ctx).map((t) => h('p', { text: t })),
        ),
        h('p', { class: 'small faint' }, `three.js r${REVISION}. Type: Sancreek, Zilla Slab and Caveat, SIL Open Font License.`),
      );
    },
  });
}
