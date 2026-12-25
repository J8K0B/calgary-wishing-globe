import { h } from './dom.js';
import { icon } from './icons.js';
import './toolbar.css';

// The edge toolbar: a strip of tickets off the roll. Six places are kept for the things a visitor needs most; everything else is found under More.
//
//   ctx.ui.tool({ id, label, icon, order, act })          icon: a name from icons.js, or an SVG element, or a function that returns one
//     short    one word that fits under the icon          panel   id of a slip this tool opens and closes; without `act` it stays hidden
//     hint     one short line shown under More                    until that slip has been defined
//     state()  true while switched on (a toggle)          red()   true prints it as a red ticket: the vote, until it has been cast
//     when()   false hides it                             Calling tool() again with the same id changes what is given.
const PLACES = ['vote', 'shake', 'book', 'fortune', 'share', 'sound'];

export function createToolbar(ctx, shell, slips) {
  const tools = new Map(),
    nav = h('nav', { class: 'tools paper', 'aria-label': 'Tools', id: 'tools', tabindex: '-1' });
  shell.append(nav);
  const shown = (t) => (!t.panel || t.act || slips.has(t.panel)) && t.when?.() !== false;
  const use = (t, e) => {
    if (t.act) t.act(ctx, e);
    else slips.toggle(t.panel);
    refresh();
  };

  const button = (t) => h('button', { class: 'tool', type: 'button', 'data-tool': t.id, onclick: (e) => use(t, e) });
  function paint(b, t) {
    const name = typeof t.icon === 'function' ? t.icon() : t.icon,
      label = typeof t.label === 'function' ? t.label() : t.label,
      key = `${typeof name === 'string' ? name : 'own'}|${label}`;
    if (b.dataset.key !== key) {
      b.dataset.key = key;
      b.setAttribute('aria-label', label);
      b.replaceChildren(
        typeof name === 'string' ? icon(name) : name,
        h('span', { class: 'tool-name', 'aria-hidden': 'true', text: t.short || label }),
      );
    }
    b.toggleAttribute('data-red', !!t.red?.());
    if (t.panel) b.setAttribute('aria-expanded', String(slips.panel === t.panel));
    if (t.state) b.setAttribute('aria-pressed', String(!!t.state()));
  }
  function refresh() {
    const strip = [...PLACES, 'more'].map((id) => tools.get(id)).filter((t) => t && shown(t));
    strip.forEach((t, i) => {
      t.button ??= button(t);
      paint(t.button, t);
      if (nav.children[i] !== t.button) nav.insertBefore(t.button, nav.children[i] || null);
    });
    for (const b of [...nav.children]) if (!strip.some((t) => t.button === b)) b.remove();
    nav.style.setProperty('--tools', strip.length);
    // `more` lists the rest; its slip repaints itself on this event
    ctx.bus.emit('tools');
  }
  function tool(t) {
    const old = tools.get(t.id);
    tools.set(t.id, Object.assign(old || { order: 100 }, t));
    refresh();
  }
  for (const e of ['panel', 'panel:defined', 'sound', 'calm']) ctx.bus.on(e, refresh);

  return {
    el: nav,
    tool,
    refresh,
    use,
    /** Tools that live under More, in order. */
    rest: () => [...tools.values()].filter((t) => !PLACES.includes(t.id) && t.id !== 'more' && shown(t)).sort((a, b) => a.order - b.order),
  };
}
