import { h, ja, ended, voices } from './dom.js';
import { skyState, moonPhaseName } from '../core/astro.js';
import { ANCHORS } from '../core/layout.js';
import { Vector3 } from 'three';
import { spokenCountdown } from './when.js';
import './a11y.css';

// The globe for people who do not see it, or do not use a pointer.

/** Polite announcements. A text that repeats is spoken again. `topic`: only the newest of its kind is worth saying, the page a book is open at, for one; drop(topic) when it is not even that. */
export function createLive(root) {
  const el = h('div', { class: 'vh', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
  root.append(el);
  let timer = 0;
  const queue = [];
  const next = () => {
    const q = queue.shift();
    if (!q) {
      timer = 0;
      return;
    }
    el.textContent = '';
    setTimeout(() => {
      el.replaceChildren(...voices(q.text));
    }, 60);
    timer = setTimeout(next, Math.min(7000, 900 + q.text.length * 45));
  };
  const drop = (topic) => {
    for (let i = queue.length; i--;) if (queue[i].topic === topic) queue.splice(i, 1);
  };
  return {
    drop,
    polite(text, topic) {
      text = String(text || '').trim();
      if (topic) drop(topic);
      if (!text || queue.some((q) => q.text === text)) return;
      if (queue.length > 5) queue.shift();
      queue.push({ text, topic });
      if (!timer) next();
    },
  };
}

const HALF = { name: 'Something half hidden', meaning: 'It is on no list. Touch it, and see.' }; // a secret in plain sight, for whoever goes from thing to thing without a pointer
const label = (t) => [
  h('span', { class: 'nm', text: t.name || t.id }),
  t.jp ? [' ', ja(t.jp, t.reading)] : null,
  t.meaning ? h('span', { class: 'mean', text: ended(t.meaning) }) : null,
];

/** Real buttons for the touchables, in the order of Tab. The camera watches for focus on [data-touch]; so do we. */
export function createReach(ctx, shell, slips) {
  const list = h('ul'),
    nav = h('nav', { class: 'reach', 'aria-label': 'Things to touch in the globe', id: 'reach' }, list),
    have = new Map();
  shell.prepend(nav);
  let timer = 0,
    beside = null,
    watch = 0;
  function sync() {
    timer = 0;
    const now = ctx.touch.visible(),
      i = now.findIndex((t) => t.id === beside),
      half = new Set();
    // straight after it, so the next Tab leads there
    if (i >= 0)
      for (const t of ctx.rig.near().slice(0, 3).reverse()) {
        half.add(t.id);
        now.splice(i + 1, 0, t);
      }
    const keep = new Set(now.map((t) => t.id));
    for (const [id, li] of have)
      if (!keep.has(id)) {
        if (li.contains(document.activeElement)) continue;
        li.remove();
        have.delete(id);
      }
    now.forEach((t, i) => {
      let li = have.get(t.id);
      if (!li) {
        li = h(
          'li',
          {},
          h('button', {
            type: 'button',
            class: 'paper',
            'data-edge': 't r b l',
            'data-touch': t.id,
            onclick: () => use(t.id),
            onfocus: () => {
              if (!t.hidden) beside = t.id;
              light(t.id);
            },
            onblur: () => light(null),
          }),
        );
        have.set(t.id, li);
      }
      const as = half.has(t.id) ? HALF : t,
        key = `${as.name}|${as.jp}|${as.meaning}`;
      if (li.dataset.key !== key) {
        li.dataset.key = key;
        li.firstChild.replaceChildren(...label(as).flat(2).filter(Boolean));
      }
      if (list.children[i] !== li) list.insertBefore(li, list.children[i] || null);
    });
  }
  const soon = () => {
      if (!timer) timer = setTimeout(sync, 250);
    },
    light = (id) => ctx.rig.highlight?.(id);
  const use = (id) => {
    const t = ctx.touch.get(id);
    if (t) ctx.touch.activate(t, 'list');
  };
  ctx.bus.on('touchables', soon);
  soon();
  // while somebody goes through it: the camera moves, and what is near changes
  nav.addEventListener('focusin', () => {
    soon();
    watch ||= setInterval(sync, 900);
  });
  nav.addEventListener('focusout', (e) => {
    if (!nav.contains(e.relatedTarget)) {
      clearInterval(watch);
      watch = 0;
    }
  });

  // The same list in plain sight, under More.
  slips.define('touch', {
    title: 'Things to touch',
    tall: true,
    build(el) {
      const items = ctx.touch.visible();
      el.append(
        h('p', {
          class: 'small faint',
          text: items.length
            ? 'Choose one and the globe turns to it. Secrets are not on this list.'
            : 'The world is still being built. Look again in a moment.',
        }),
        h(
          'ul',
          { class: 'rows' },
          items.map((t) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  class: 'touch-item',
                  type: 'button',
                  'data-touch': t.id,
                  onfocus: () => light(t.id),
                  onclick: () => {
                    light(t.id);
                    use(t.id);
                  },
                },
                label(t),
              ),
            ),
          ),
        ),
      );
    },
    onClose() {
      light(null);
    },
  });
  return { sync };
}

// ---- the scene in words -----------------------------------------------------------------------------------------------
const LANDMARKS = [
  // sentence part, where it stands, how far it reaches
  ['Mount Fuji, white to the shoulders, with dark rock, gullies and forest below', { x: 0, z: -3.4 }, 3],
  ['the lake, half frozen, with the mountain upside down in it', { x: -2.35, z: 3.4 }, 2],
  ['the great vermilion torii with its straw rope', ANCHORS.gate, 0.8],
  ['the worship hall under a deep snowy roof', ANCHORS.hall, 0.8],
  ['the rack where wishes hang', ANCHORS.rack, 0.5],
  ['the souvenir stall', ANCHORS.stall, 0.5],
  ['a five-story pagoda on a hill', ANCHORS.pagoda, 0.6],
  ['a belfry with a great bronze bell', ANCHORS.belfry, 0.4],
  ['three thatched farmhouses with smoke over their roofs', { x: -6.4, z: 2.7 }, 1],
  ['a steaming hot spring', ANCHORS.onsen, 0.5],
  ['a meadow of soft white drifts by the water', ANCHORS.meadow, 1],
  ['a bamboo grove', ANCHORS.bamboo, 0.9],
  ['a climb of small red gates to the fox shrine', { x: 7, z: 0 }, 0.8],
];
const v = new Vector3(),
  right = new Vector3(),
  ahead = new Vector3();
const list = (a) => {
  const c = a.some((t) => t.includes(',')) ? ';' : '';
  return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(`${c || ','} `)}${c} and ${a.at(-1)}`;
};
const cap = (t) => t[0].toUpperCase() + t.slice(1);

/** What a sighted friend would say, for this hour, this weather and this point of view. An array of paragraphs. */
export function describeScene(ctx) {
  const { clock, camera } = ctx,
    date = clock.sceneDate(),
    sky = skyState(date),
    out = [],
    deg = (r) => (r * 180) / Math.PI;
  const tier = ctx.view?.tier || ctx.rig.state?.tier || 'desk',
    name = ctx.owner?.firstName;
  const at = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'long' }).format(
    date,
  );
  const s = deg(sky.sun.alt),
    morning = sky.hours < 12;
  const light =
    s > 25
      ? 'The sun is high and the snow is bright, with blue shadows'
      : s > 6
        ? `The ${morning ? 'morning' : 'afternoon'} sun is low and the shadows are long`
        : s > -1
          ? `The sun is ${morning ? 'just up' : 'going down'} and everything is amber and vermilion`
          : s > -7
            ? `It is ${morning ? 'first light' : 'dusk'}: the sky is deep blue with a warm line at the horizon`
            : s > -14
              ? 'It is nearly dark, and the lanterns carry the scene'
              : 'It is night, indigo and quiet';
  out.push(`It is ${at} in the globe. ${light}.${(ctx.u?.uLamp?.value ?? 0) > 0.4 ? ' The stone lanterns and the windows are lit.' : ''}`);

  const phase = moonPhaseName(sky.moon.phase),
    what = /quarter/.test(phase) ? `at its ${phase}` : phase === 'full moon' ? 'full' : `a ${phase}`;
  const where =
    deg(sky.moon.alt) <= 3 ? 'below the horizon at this hour' : `standing in the ${Math.sin(sky.moon.az) < 0 ? 'west' : 'east'}`;
  out.push(phase === 'new moon' ? 'There is no moon tonight.' : `The moon is ${what}, ${where}.`);

  const energy = ctx.shaker?.energy ?? 0,
    falling = ctx.snow?.falling ?? 0.5,
    kind = ctx.weather?.kind;
  out.push(
    energy > 0.25
      ? 'The globe has just been shaken: snow whirls round the mountain and settles again.'
      : (ctx.weather?.mix?.mist ?? 0) > 0.1
        ? 'Mist lies on the lake, and a few flakes drift through it.'
        : kind === 'clear'
          ? 'The air is clear. Hardly a flake is falling.'
          : `Snow ${falling > 0.65 ? 'is falling thickly, slowly' : 'falls slowly'}, as if through water.`,
  );

  if (ctx.season?.id) out.push(ctx.season.seen);

  // What stands where, seen from the camera as it is now.
  // An open slip pushes the picture aside, and the camera looks past its aim then: so the aim counts, not the lens.
  camera.updateMatrixWorld();
  right.setFromMatrixColumn(camera.matrixWorld, 0);
  camera.getWorldDirection(ahead);
  const inside = tier !== 'desk';
  v.copy(ctx.view.target).sub(camera.position);
  if (v.lengthSq() > 1e-4 && Math.hypot(v.x, v.z) > 0.01) {
    ahead.copy(v).normalize();
    right.set(-ahead.z, 0, ahead.x).normalize();
  }
  const side = { left: [], middle: [], right: [], behind: [] };
  for (const [text, at, r] of LANDMARKS) {
    v.set(at.x, -3, at.z).sub(camera.position);
    const far = v.dot(ahead),
      across = v.dot(right);
    const k = far < 0.2 ? 'behind' : Math.abs(across) < (inside ? far * 0.22 + r * 0.4 : 1.9) ? 'middle' : across < 0 ? 'left' : 'right';
    side[k].push([text, far]);
  }
  const near = (a) => list(a.sort((p, q) => p[1] - q[1]).map((p) => p[0]));
  out.push(
    tier === 'macro'
      ? 'You are very close, inches from the surface of things.'
      : tier !== 'desk'
        ? 'You are inside the glass, just above the snow.'
        : `You are at the desk. The whole globe stands before you on its ${ctx.rewards?.coat || 'black'} lacquer base${name ? `; the brass plaque reads “${name}’s Fuji, 2027”` : ''}.`,
  );
  for (const [k, t] of [
    ['middle', 'In front of you: '],
    ['left', 'To the left: '],
    ['right', 'To the right: '],
    ['behind', 'Behind you: '],
  ])
    if (side[k].length) out.push(`${t}${near(side[k])}.`);

  out.push(
    clock.turned
      ? 'The year has turned: it is the Year of the Sheep. The horse is only a painting now.'
      : `${ctx.horse?.present ? 'A horse waits beside the wish rack. ' : ''}The year turns in ${spokenCountdown(clock)}.`,
  );
  return out.map(cap);
}

/** Names, roles and keys for the canvas itself, and the way past it. */
export function describeCanvas(ctx, root) {
  const canvas = ctx.engine.canvas,
    help = h('p', {
      hidden: true,
      id: 'globe-keys',
      text: 'Arrow keys turn the globe, plus and minus zoom, Space shakes it. Enter touches what stands in the middle, Escape steps back, Home shows the whole globe. Tab goes through the things you can touch.',
    });
  root.append(help);
  canvas.setAttribute('role', 'application');
  canvas.setAttribute('aria-roledescription', 'snow globe');
  canvas.setAttribute('aria-describedby', 'globe-keys');
  const skip = h('a', {
    class: 'skip',
    href: '#tools',
    onclick: (e) => {
      e.preventDefault();
      document.querySelector('.shell[data-instead] .walk-hold, .shell:not([data-instead]) #tools button')?.focus();
    },
    text: 'Skip to the tools',
  });
  document.body.prepend(skip);
  // At the gate there is one thing to do. Afterwards whoever has just pressed Enter goes on from the globe, not from nowhere.
  canvas.tabIndex = -1;
  skip.hidden = true;
  ctx.bus.once('entered', () => {
    canvas.tabIndex = 0;
    skip.hidden = false;
    const at = document.activeElement;
    if (!at || at === document.body || at.closest('.gate')) canvas.focus({ preventScroll: true });
  });
}
