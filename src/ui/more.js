import { REVISION } from 'three';
import { h, ja } from './dom.js';
import { icon } from './icons.js';
import { describeScene } from './a11y.js';
import { privacy } from './settings.js';

// What does not need a place on the strip: More, the scene in words, and a page about the piece.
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
                typeof name === 'string' ? icon(name, 26) : name,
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
      el.append(
        h(
          'p',
          {},
          'A snow globe holding Mount Fuji at New Year. Everything in it is worked out in code and drawn live: no photographs, no film, no recordings. Its sky keeps your hour and tonight’s moon.',
        ),
        h(
          'p',
          {},
          'On the rack at the shrine hang ',
          ...ja('絵馬', 'ema').filter(Boolean),
          ', wooden plaques with wishes for 2027, the Year of the Sheep. And there are secrets. The stamp book keeps count.',
        ),
        h(
          'section',
          { class: 'sect small' },
          h('h3', { text: 'Finding your way' }),
          h(
            'dl',
            { class: 'keys' },
            keys.map(([k, t]) => [h('dt', { text: k }), h('dd', { text: t })]),
          ),
        ),
        h(
          'section',
          { class: 'sect small' },
          h('h3', { text: 'What is kept' }),
          privacy(ctx).map((t) => h('p', { text: t })),
        ),
        h('p', { class: 'small faint' }, `three.js r${REVISION}. Lettering: Sancreek, Zilla Slab and Caveat, SIL Open Font License.`),
      );
    },
  });
}
