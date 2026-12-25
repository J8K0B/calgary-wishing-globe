import { h, ended } from './dom.js';
import { skyState, moonPhaseName } from '../core/astro.js';
import { ANCHORS, CONFLUENCE } from '../core/layout.js';
import { wall } from '../core/clock.js';
import { useById, AT_REST } from '../../shared/uses.js';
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
      el.textContent = q.text;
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
            'data-edge': 'l r',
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
        key = `${as.name}|${as.meaning}`;
      if (li.dataset.key !== key) {
        li.dataset.key = key;
        li.firstChild.replaceChildren(...label(as).filter(Boolean));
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
// What stands where: a part of a sentence, without a comma, so that several of them make a list. Its place, and how far it reaches.
const LANDMARKS = [
  ['the Saddledome with its roof hung like a saddle between two high ends', ANCHORS.dome, 3],
  ['the Rockies with snow on every peak', { x: 0, z: -8.6 }, 4],
  ['the Calgary Tower rising from the dip of the roof', ANCHORS.tower, 0.6],
  ['the towers of downtown with their windows', ANCHORS.downtown, 1],
  ['the CTrain on its way round the back', ANCHORS.station, 0.5],
  ['a white cowboy hat big enough to sleep in', ANCHORS.hat, 0.5],
  ['a marquee that counts the days', ANCHORS.marquee, 0.6],
  ['a chuckwagon with a hot griddle', ANCHORS.breakfast, 0.4],
  ['a Ferris wheel', ANCHORS.wheel, 1],
  ['the booths of the midway', ANCHORS.midway, 0.8],
  ['a rodeo ring with its chutes', ANCHORS.rodeo, 0.9],
  ['a plaza with a skating rink and rows of named bricks', ANCHORS.plaza88, 1],
  ['two white bears in cowboy hats', ANCHORS.bears, 0.4],
  ['a ski jump', ANCHORS.jump, 0.8],
  ['the last bend of a bobsled track', ANCHORS.sled, 0.5],
  ['the ice where the Elbow meets the Bow', CONFLUENCE, 1],
  ['the red Peace Bridge', ANCHORS.peaceBridge, 1.2],
  ['a camp of white tipis', ANCHORS.camp, 0.8],
  ['a mailbox on the near bank', ANCHORS.mailbox, 0.3],
];
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const v = new Vector3(),
  right = new Vector3(),
  ahead = new Vector3();
const list = (a) => (a.length < 3 ? a.join(' and ') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const cap = (t) => t[0].toUpperCase() + t.slice(1);

/** What a sighted friend would say, for this hour, this weather and this point of view. An array of paragraphs. */
export function describeScene(ctx) {
  const { clock, camera } = ctx,
    date = clock.sceneDate(),
    here = wall(date),
    sky = skyState(date),
    out = [],
    deg = (r) => (r * 180) / Math.PI;
  const tier = ctx.view?.tier || ctx.rig.state?.tier || 'desk',
    name = ctx.owner?.firstName,
    hour = here.getUTCHours();
  const at = `${hour % 12 || 12}:${String(here.getUTCMinutes()).padStart(2, '0')} ${hour < 5 || hour > 21 ? 'at night' : hour < 12 ? 'in the morning' : hour < 17 ? 'in the afternoon' : 'in the evening'} on ${MONTHS[here.getUTCMonth()]} ${here.getUTCDate()}`;
  const s = deg(sky.sun.alt),
    morning = hour < 13;
  const light =
    s > 25
      ? 'The sun is high and the snow is bright, with blue shadows'
      : s > 6
        ? `The ${morning ? 'morning' : 'afternoon'} sun is low and the shadows are long`
        : s > -1
          ? `The sun is ${morning ? 'just up and the Rockies are pink' : 'going down behind the Rockies and everything is gold'}`
          : s > -7
            ? `It is ${morning ? 'first light' : 'dusk'}. The sky is deep blue with a warm line along the mountains`
            : s > -14
              ? 'It is nearly dark, and the lamps have the scene to themselves'
              : 'It is night, dark blue and still';
  out.push(`It is ${at} in Calgary. ${light}.${(ctx.u?.uLamp?.value ?? 0) > 0.4 ? ' The street lamps and the windows are lit.' : ''}`);

  const lamps = ctx.dome?.lamps ?? 0,
    use = ctx.dome?.use;
  out.push(
    `${
      lamps
        ? `Along the red rim of the Dome ${lamps === 1 ? 'one lamp burns' : `${lamps.toLocaleString('en-CA')} lamps burn`}, one for every vote.`
        : 'A red band runs round the rim of the Dome, with a row of lamps that wait for the votes.'
    }${
      (ctx.dome?.clearness ?? 0) > 0.5
        ? ` Its roof is clear as a window now. On the floor below stands ${use && use !== AT_REST ? useById[use]?.short || 'something new' : 'a sheet of ice with a hockey game on it'}.`
        : ''
    }`,
  );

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
      ? 'The globe has just been shaken. Snow whirls round the Dome and settles again.'
      : (ctx.weather?.warm ?? 0) > 0.35
        ? 'A chinook is blowing. The wind is warm, the snow is going, and an arch of clear sky stands over the mountains.'
        : (ctx.weather?.mix?.mist ?? 0) > 0.1
          ? 'Mist lies on the river, and a few flakes drift through it.'
          : kind === 'clear'
            ? 'The air is clear. Hardly a flake is falling.'
            : `Snow ${falling > 0.65 ? 'is falling thickly, slowly' : 'falls slowly'}, as if through water.`,
  );

  if (ctx.season?.id && ctx.season.seen) out.push(ctx.season.seen);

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
  const marks = ctx.horse?.present ? [...LANDMARKS, ['a horse at a hitching rail', ANCHORS.horse, 0.4]] : LANDMARKS;
  for (const [text, at, r] of marks) {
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
      : inside
        ? 'You are inside the glass, just above the snow.'
        : `You are at the desk. The whole globe stands before you on its walnut foot${name ? `, with ${name}’s name on the buckle` : ''}.`,
  );
  for (const [k, t] of [
    ['middle', 'In front of you: '],
    ['left', 'To the left: '],
    ['right', 'To the right: '],
    ['behind', 'Behind you: '],
  ])
    if (side[k].length) out.push(`${t}${near(side[k])}.`);

  out.push(clock.turned ? 'It is 2027 in Calgary, and the count is open.' : `New Year in Calgary is ${spokenCountdown(clock)} away.`);
  return out.map(cap);
}

/** Names, roles and keys for the canvas itself, and the way past it. */
export function describeCanvas(ctx, root) {
  const canvas = ctx.engine.canvas,
    help = h('p', {
      hidden: true,
      id: 'globe-keys',
      text: 'Arrow keys turn the globe, plus and minus go in and out, Space shakes it. Enter touches what stands in the middle, Escape steps back, Home shows the whole globe. Tab leads to the tools, and then through the things you can touch.',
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
  canvas.after(skip); // the next stop after the globe: there are forty things to touch behind it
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
