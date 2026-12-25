import { extend } from '../core/services.js';
import { makePaper } from './paper.js';
import { icon } from './icons.js';
import { h } from './dom.js';
import { createSlips } from './slips.js';
import { createToolbar } from './toolbar.js';
import { createSay } from './say.js';
import { createCorner } from './corner.js';
import { createGate } from './gate.js';
import { createLive, createReach, describeCanvas } from './a11y.js';
import { defineSettings } from './settings.js';
import { defineMore } from './more.js';
import { hangCheck } from './check.js';
import { keepOffline } from '../offline/index.js';
import { onBack } from './back.js';

// The interface: ctx.ui. Everything on paper, everything at the edges.
//
//   await ctx.ui.enter()                         { visitor, owner, how: 'new' | 'back' | 'restored' | 'guest' | 'friend' }   see gate.js
//   ctx.ui.define(id, { title, kicker, build(el, data, api), onClose, tall })          see slips.js
//   ctx.ui.open(id, data) .toggle(id, data) .rebuild(id, data) .close(id?) .panel .has(id)
//   ctx.ui.tool({ id, label, short, icon, order, act | panel, hint, state, when })     see toolbar.js; icons in icons.js
//   ctx.ui.hide(true)                            photo mode, tour, postcard: only #ui's own children by others stay visible
//   ctx.ui.announce(text)                        for screen readers only          ctx.ui.root    the #ui element
//   ctx.ui.instead(el | null)                    another strip stands in the place of the toolbar: the guided walk
//   await ctx.ui.refresh()                       asks the store again: updates ctx.me and emits 'outcome'
//   ctx.ui.inset                                 { top, right, bottom, left } CSS pixels covered by paper now, for whoever frames the globe
//
// What a visitor opens later lives in folders of its own: src/ui/<part>/index.js, src/eggs/index.js and src/share/index.js.
// Each exports install<Something>(ctx), called here, once, when the visitor has entered.
const parts = import.meta.glob(['./*/index.js', '../eggs/index.js', '../share/index.js']);

export function createUI(ctx) {
  const { bus, memory, flags } = ctx,
    root = document.getElementById('ui'),
    html = document.documentElement;
  const shell = h('div', { class: 'shell', 'data-off': true, inert: true });
  root.append(shell);
  makePaper();

  const live = createLive(root),
    slips = createSlips(ctx, shell),
    corner = createCorner(ctx, shell, slips),
    bar = createToolbar(ctx, shell, slips);
  const reach = createReach(ctx, shell, slips),
    say = createSay(ctx, shell, live),
    gate = createGate(ctx, root, live);
  describeCanvas(ctx, root);
  bus.on('announce', ({ text, topic }) => live.polite(text, topic));
  // everyone's way to speak to screen readers, before and after this file
  bus.on('panel', ({ open }) => {
    if (!open) live.drop('page');
  });

  // ---- what a visitor has chosen, kept in this browser
  const prefs = {
    get captions() {
      return !!memory.get('captions', false);
    },
    set captions(v) {
      memory.set('captions', v);
    },
    get quality() {
      return ctx.quality.pinned ? ctx.quality.tier : 'auto';
    },
    set quality(v) {
      memory.set('quality', v);
      ctx.quality.pinned = v !== 'auto';
      if (v === 'auto') ctx.quality.auto();
      else ctx.quality.set(v);
    },
    calm(on) {
      memory.set('calm', on);
      bus.emit('calm', { on });
    },
    sound(on) {
      if (on) ctx.audio.unlock();
      ctx.audio.setMuted(!on);
      bar.refresh();
    },
  };
  bus.on('calm', ({ on }) => html.classList.toggle('calm', on));
  const chosen = memory.get('calm'),
    wants = matchMedia('(prefers-reduced-motion: reduce)');
  if (!flags.calm && typeof chosen === 'boolean' && chosen !== ctx.calm) bus.emit('calm', { on: chosen });
  html.classList.toggle('calm', ctx.calm);
  wants.addEventListener('change', () => {
    if (typeof memory.get('calm') !== 'boolean') bus.emit('calm', { on: wants.matches });
  });
  const tier = memory.get('quality');
  if (!flags.quality && ['high', 'medium', 'low'].includes(tier)) {
    ctx.quality.pinned = true;
    if (tier !== ctx.quality.tier) ctx.quality.set(tier);
  }

  defineSettings(ctx, slips, prefs);
  defineMore(ctx, slips, bar, say);

  // ---- tools. Those with a panel appear as soon as somebody has defined that slip.
  const touch = matchMedia('(pointer: coarse)').matches,
    unvoted = () => !!ctx.me && ctx.owner?.mine !== false && !ctx.me.ballot && !ctx.clock.turned;
  let tilting = false,
    tierNow = 'desk';
  for (const t of [
    { id: 'vote', label: 'Vote', icon: 'vote', panel: 'vote', red: () => unvoted() },
    { id: 'shake', label: 'Shake', icon: 'shake', act: () => ctx.shake(1, { how: 'button' }) },
    { id: 'book', label: 'Brand Book', short: 'Book', icon: 'book', panel: 'book' },
    { id: 'fortune', label: 'Your fortune', short: 'Fortune', icon: 'fortune', panel: 'fortune' },
    { id: 'share', label: 'Share', icon: 'share', panel: 'share' },
    {
      id: 'sound',
      label: 'Sound',
      state: () => !ctx.audio.muted,
      icon: () => (ctx.audio.muted ? 'muted' : 'sound'),
      act: () => prefs.sound(ctx.audio.muted),
    },
    { id: 'more', label: 'More', icon: 'more', panel: 'more' },
    {
      id: 'home',
      label: 'See the whole globe',
      icon: 'home',
      order: 60,
      hint: 'Step back to the desk.',
      act: () => {
        slips.close();
        ctx.rig.home();
      },
      when: () => tierNow !== 'desk',
    },
    {
      id: 'tilt',
      label: 'Tilt',
      icon: 'tilt',
      order: 90,
      hint: 'The snow follows your phone, and a real shake stirs it up.',
      when: () => touch && 'DeviceOrientationEvent' in window,
      state: () => tilting,
      act: async () => {
        const want = !tilting;
        tilting = !!(await ctx.rig.tilt(want));
        bar.refresh();
        if (want && !tilting)
          ctx.say('Your phone keeps its movements to itself, so the snow cannot follow them.', { kind: 'note', fresh: 5 }); // it said no, or has no sense of balance
      },
    },
    {
      id: 'calm',
      label: 'Calm mode',
      icon: 'calm',
      order: 100,
      hint: 'Slower, without shaking or sudden movement.',
      state: () => ctx.calm,
      act: () => prefs.calm(!ctx.calm),
    },
    { id: 'touch', label: 'Things to touch', icon: 'touch', order: 110, hint: 'Everything that answers, as a list.', panel: 'touch' },
    {
      id: 'scene',
      label: 'The scene in words',
      icon: 'describe',
      order: 120,
      hint: 'The hour, the moon, the weather, and what stands where.',
      panel: 'scene',
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: 'settings',
      order: 130,
      hint: 'Sound, picture, your hat check, your ballot.',
      panel: 'settings',
    },
    { id: 'about', label: 'About', icon: 'about', order: 140, hint: 'How the vote works, what is hidden, what is kept.', panel: 'about' },
  ])
    bar.tool(t);
  bus.on('tier', ({ tier: t }) => {
    const was = tierNow;
    tierNow = t;
    if ((was === 'desk') !== (t === 'desk')) {
      bar.refresh();
      back.classList.toggle('there', t !== 'desk');
      back.inert = t === 'desk';
      out.listen(t !== 'desk');
    }
  });
  for (const e of ['vote:saved', 'outcome', 'changeover']) bus.on(e, () => bar.refresh());

  // The way back out, in the corner, only while the camera is under the glass. A phone's back gesture leads there too.
  const out = onBack(() => ctx.rig.home());
  const back = h(
    'button',
    {
      class: 'back paper',
      'data-edge': 'l',
      type: 'button',
      inert: true,
      'aria-label': 'See the whole globe',
      onclick: () => ctx.rig.home(),
    },
    icon('home', 26),
    h('span', { 'aria-hidden': 'true', text: 'Whole globe' }),
  );
  shell.append(back);

  // ---- room taken by paper, and a phone's keyboard. The camera reads `inset` every frame and moves the globe into what is left.
  // On tall screens the line at the top and the strip at the bottom cancel out; on wide ones only an open slip counts.
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  function measure() {
    const vv = window.visualViewport,
      kb = vv ? Math.max(0, innerHeight - vv.height - vv.offsetTop) : 0,
      up = kb > 120,
      tall = innerHeight > innerWidth;
    root.toggleAttribute('data-large', parseFloat(getComputedStyle(html).fontSize) > 21); // it folds the strip, so it comes before the measuring
    const strip = (instead ?? bar.el).offsetHeight,
      slip = slips.el?.isConnected ? slips.el : null,
      off = shell.hasAttribute('data-off');
    inset.top = off || !tall ? 0 : corner.el.offsetTop + corner.line.offsetHeight + (slip ? 18 : 0);
    inset.bottom =
      up && (off || tall)
        ? kb + (slip?.offsetHeight || 0)
        : off
          ? 0
          : !tall
            ? instead
              ? strip + 14
              : 0
            : strip + (slip ? slip.offsetHeight - 9 : 0); // at the gate the whole globe rises above the keyboard, question and all
    inset.right = off || tall || !slip ? 0 : slip.offsetWidth;
    const safe = parseFloat(getComputedStyle(root).getPropertyValue(tall ? '--sb' : '--sr')) || 0,
      thick = (tall ? strip : instead ? 0 : bar.el.offsetWidth) - safe; // grows with the visitor's text size
    root.toggleAttribute('data-keys', up);
    for (const [k, v] of [
      ['--kb', up ? kb : 0],
      ['--floor', inset.bottom],
      ['--wall', inset.right],
      ['--bar', thick],
    ])
      root.style.setProperty(k, `${Math.round(v)}px`);
    say.fit(); // the line now on screen may have more room, or less
  }
  for (const e of ['panel', 'panel:size', 'resize', 'entered', 'tools']) bus.on(e, () => requestAnimationFrame(measure));
  for (const e of ['resize', 'scroll']) window.visualViewport?.addEventListener(e, measure);

  let instead = null;
  const place = (el) => {
    instead = el;
    shell.toggleAttribute('data-instead', !!el);
    bar.el.inert = !!el;
    measure();
  };

  // Keys pressed on paper belong to the paper: Space on a button must not shake the globe as well.
  root.addEventListener('keydown', (e) => {
    const t = e.target,
      typing = t.matches?.('input:not([type=radio]),textarea,select'),
      inSlip = t.closest?.('.slip,.gate'),
      control = t.closest?.('button,a,summary,input');
    if (e.key !== 'Escape' && (typing || inSlip || (control && (e.key === ' ' || e.key === 'Enter')))) e.stopPropagation();
  });
  // it stands there until the globe is back
  const CLOUDED = 'The glass has clouded over. One moment.';
  for (const e of ['context:lost', 'context:restored']) bus.on(e, () => ctx.entered && ctx.say(CLOUDED, { kind: 'note', seconds: 240 }));
  bus.on('context:shown', () => {
    say.end(CLOUDED);
    live.polite('The glass is clear again.');
  });
  /** The picture has not come back by itself: a line that stays, with the one thing that helps. */
  let slab = null;
  function stuck(on = true) {
    slab?.remove();
    slab = null;
    if (!on) return;
    say.end(CLOUDED);
    slab = h(
      'div',
      { class: 'stuck paper', 'data-edge': 'l r', role: 'alert' },
      h('p', { text: 'The glass stays clouded. Your globe itself is safe.' }),
      h('button', { class: 'btn red', type: 'button', onclick: () => location.reload() }, 'Open it again'),
    );
    root.append(slab);
  }

  let frosted = true,
    aside = false; // until the frost has melted; while a film runs or a photograph is taken, whoever of the two comes first
  const off = () => {
    const hidden = frosted || aside;
    shell.toggleAttribute('data-off', hidden);
    shell.inert = hidden;
    measure();
  };

  async function refresh() {
    try {
      const me = await ctx.store.me();
      ctx.me = me;
      if (me.outcome) bus.emit('outcome', { outcome: me.outcome });
      slips.current?.api.sync?.();
      bar.refresh();
      return me;
    } catch (e) {
      console.warn('[ui] refresh', e.message);
      return ctx.me;
    }
  }

  let came = null;
  bus.once('ready', () => {
    if (came) {
      frosted = false;
      setTimeout(off, ctx.calm ? 200 : 1500);
    }
  });
  bus.once('entered', async () => {
    frosted = false;
    off();
    reach.sync();
    corner.visiting(ctx.owner, () => gate.startOwn());
    for (const [path, load] of Object.entries(parts).sort(([a], [b]) => (a < b ? -1 : 1))) {
      // the secrets first: the Brand Book counts them
      try {
        const m = await load(),
          install = Object.entries(m).find(([k, f]) => /^install[A-Z]/.test(k) && typeof f === 'function');
        await install?.[1](ctx);
      } catch (e) {
        console.error(`[ui] ${path}`, e);
      }
    }
    bar.refresh();
    welcome(came);
    keepOffline(ctx);
  });

  /** The first words after the frost: how to move, once; the hat check for a new visitor. */
  function welcome({ how, hatCheck, gift } = {}) {
    const late = gate.late;
    if (late) ctx.say(late, { kind: 'note' });
    ctx.walk.offer({ gift });
    const quietly = (f, ms) => setTimeout(() => (ctx.ceremony.busy || ctx.walk.busy || slips.panel ? quietly(f, 4000) : f()), ms); // whoever comes just before midnight is not told how to turn the globe during the fireworks, nor during a guided walk, nor over a slip
    if (!flags.tour && memory.once('hint-move'))
      quietly(
        () =>
          ctx.say(
            touch
              ? 'Drag to turn the globe. Pinch to step inside. Tap a thing twice to fly to it.'
              : 'Drag to turn the globe. Scroll to step inside. Double-click a thing to fly to it.',
            { kind: 'note', seconds: 9, alone: true },
          ),
        gift ? 4000 : 1200,
      );
    if (hatCheck) quietly(() => hangCheck(ctx, shell, slips, hatCheck), 9000);
  }

  extend(ctx.ui, {
    root,
    inset,
    refresh,
    icon,
    async enter() {
      came = await gate.enter();
      return came;
    },
    startOwn: () => gate.startOwn(),
    define: slips.define,
    open: slips.open,
    rebuild: slips.rebuild,
    close: slips.close,
    toggle: slips.toggle,
    has: slips.has,
    get panel() {
      return slips.panel;
    },
    tool: bar.tool,
    hide(on = true) {
      aside = !!on;
      if (aside) slips.close();
      off();
    },
    quiet: () => say.clear(), // the line on the screen and those that wait are put away
    instead: place,
    stuck,
    announce(text, topic) {
      bus.emit('announce', { text, topic });
    },
  });
  return ctx.ui;
}
