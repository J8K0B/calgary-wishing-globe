import { extend } from '../../core/services.js';
import { clamp, lerp } from '../../core/random.js';
import { LENGTHS, NEW_YEAR, lasts, laterOf, leftOf, levelOf, longerOf, nearest, stampsOf, stopsOf } from './stops.js';
import { KEY, comeBack } from './farewell.js';
import { createStrip } from './strip.js';
import { defineChoice } from './choice.js';
import './walk.css';

// The guided walk. It goes from secret to secret by itself, then comes the wish, and in the end the music box plays. A hand on the globe stops it,
// and it can be taken up again at the same place, also after the page has been closed. Which stops there are: stops.js. What it looks like: strip.js.
// How long it may be: choice.js. What it says in the end: farewell.js.
//
//   ctx.walk.playing    it has the camera, and its strip stands in the place of the toolbar
//   ctx.walk.busy       that, or it is about to ask how long it may be: whoever has something general to say waits
//   ctx.walk.leg        another number at every stop, and when a hand takes the globe. A secret whose show flies a second time compares it before it does
//   ctx.walk.shows(id)  this is where it is now
//   ctx.walk.start(level, id?) .hold() .next() .back() .roam() .resume()        ?walk=short, medium, full: at once   ?walk=off: it is not offered
const PATIENCE = 40, // seconds after which a stop goes on without its show
  AGAIN = 18, //        the same for a stop that has been seen before
  NAP = 180; //         as long as this the sky keeps the hour of the walk for somebody who looks around
const PUT_AWAY = 'The walk is under More, whenever you want it.';

export function installWalk(ctx) {
  const { bus, eggs, clock, memory, rig, ui, flags, walk } = ctx,
    own = ctx.owner?.mine !== false,
    roamed = new Set(); // found without the walk while it waited: not shown again
  let mode = '', // 'play' and 'hold': the strip is there. 'roam' and 'wish': the small sheet that leads back
    level = 0,
    trail = [],
    at = 0,
    t = 0,
    words = 0,
    stamp = null, // seconds into this stop at which it was pressed
    known = false,
    ending = false, // the wish has been made: it stands at the music box, or waits to go there
    stay = null, //    who had the camera there, see rig.taken
    idle = 0,
    due = null, // what waits for a quiet moment after the first words
    paper = false, // it waits because somebody reads a slip
    wishes = 0;
  const up = () => mode === 'play' || mode === 'hold',
    handover = () => ctx.ceremony.busy && ctx.ceremony.id === 'handover',
    here = () => (ending ? KEY : trail[at]);

  const strip = createStrip(ctx, { back, hold, next, roam: () => roam(), resume, away }),
    choice = defineChoice(ctx, {
      start: (l) => start(l),
      wish,
      over,
      alone,
      closed,
      get wished() {
        return !!ctx.systems.wish?.spent;
      },
    });

  function set(to, label = 'Back to the walk') {
    mode = to;
    paper = false;
    strip.waits(to === 'hold');
    if (!up()) strip.offer(to === 'roam' ? label : to === 'wish' ? 'Make my wish' : '');
    ui.instead(up() ? strip.el : null);
    awake(to === 'play');
    memory.set('walk', {
      length: level === 4 ? NEW_YEAR.id : (LENGTHS[level - 1]?.id ?? ''),
      at: to === 'wish' ? to : to && level < 4 ? (ending ? 'key' : 'way') : '',
    });
  }

  // ---- the hour: the sky runs on (or back) to that of the next stop, and home again in the end
  let hour = null;
  const real = () => {
    const d = clock.date();
    return d.getHours() + d.getMinutes() / 60;
  };
  /** Resolves when the light is there; at once if it hardly changes. */
  function toHour(h) {
    hour?.done?.();
    hour = null;
    if (h == null && clock.scrubHours == null) return null;
    const now = clock.scrubHours ?? real(),
      to = h ?? nearest(real(), now),
      from = nearest(now, to),
      far = Math.abs(to - from);
    hour = { from, to, t: 0, span: clamp(far * 0.4, 0.8, h == null ? 9 : 4), home: h == null };
    return far > 1.2 ? new Promise((done) => (hour.done = done)) : null;
  }
  function pass(dt) {
    const { from, to, span, home, done } = hour;
    hour.t = Math.min(1, hour.t + dt / span);
    const e = hour.t * hour.t * (3 - 2 * hour.t);
    clock.scrubHours = hour.t < 1 ? lerp(from, to, e) : home ? null : to;
    if (hour.t < 1) return;
    hour = null;
    ctx.sky.refresh?.();
    done?.();
  }

  // ---- from stop to stop
  /** What the last one has left behind. */
  function tidy() {
    const { ceremony, sky, systems } = ctx;
    systems.woodblock?.off?.();
    if (ui.panel) ui.close();
    ui.quiet();
    if (ceremony.busy && !handover()) ceremony.end(ceremony.id);
    if (sky.shifted) sky.shift(null, 2.5);
    ctx.voices?.hush?.(60);
  }
  async function go(i) {
    const stop = trail[(at = i)],
      mine = ++walk.leg,
      { turned } = clock;
    ending = false;
    known = eggs.has(stop.id);
    stamp = null;
    t = 0;
    tidy();
    words = strip.show(stop, { nr: stopsOf(level, turned).indexOf(stop) + 1, of: stampsOf(level, turned), known });
    set(mode === 'hold' ? 'hold' : 'play');
    await Promise.all([stop.hour == null ? null : toHour(stop.hour), stop.home ? rig.home() : null]);
    if (mine === walk.leg) eggs.trigger(stop.id).catch((e) => console.error(`[walk] ${stop.id}`, e));
  }
  function advance() {
    let i = at + 1;
    while (i < trail.length && roamed.has(trail[i].id)) i++;
    if (i < trail.length) go(i);
    else finish();
  }
  /** Whoever hurries on has the stamp all the same. */
  function next() {
    if (!up() || handover()) return;
    if (ending) return goodbye();
    if (stamp == null && !known) ctx.discover(here().id);
    advance();
  }
  function back() {
    if (!up() || handover()) return;
    if (!ending) go(Math.max(0, at - 1));
    else if (trail.length) go(at);
    else music(); // taken up again at the music box: nothing lies before it
  }
  function hold() {
    if (up()) set(mode === 'play' ? 'hold' : 'play');
  }
  /** For as long as a slip lies open. */
  function wait() {
    set('hold');
    paper = true;
  }
  function start(l, id) {
    const left = leftOf(l, eggs.found, clock.turned);
    level = l;
    trail = left.length ? left : stopsOf(l, clock.turned);
    roamed.clear();
    mode = 'play';
    due = null;
    ui.close('walk');
    go(Math.max(0, id ? trail.findIndex((s) => s.id === id) : 0));
    strip.focus();
  }

  // ---- a hand on the globe, and back
  function roam(hand = false) {
    if (!up()) return;
    walk.leg++;
    if (!hand) rig.stop();
    idle = 0;
    set('roam');
    if (!hand) strip.focus();
  }
  function resume() {
    if (mode === 'wish') return wish();
    if (mode !== 'roam') return;
    if (ending) return music();
    if (!trail.length) {
      if (leftOf(level, eggs.found, clock.turned).length) start(level);
      else finish(); // all of it was found without the walk
      return;
    }
    mode = 'play';
    if (stamp != null || eggs.has(here().id)) advance();
    else go(at);
    if (up()) strip.focus();
  }
  function away() {
    set('');
    toHour(null);
    ctx.say(PUT_AWAY, { kind: 'note' });
  }

  // ---- the end: a longer one, the wish, the music box, and what is still to come
  const ask = (view, data) => ui.open('walk', { view, level, ...data });
  function finish() {
    walk.leg++;
    tidy();
    if (level === 4) return end();
    const more = longerOf(level, eggs.found, clock.turned);
    set('wish');
    if (more) ask('longer', { more });
    else wish();
  }
  function wish() {
    ui.close('walk');
    if (!ctx.systems.wish || ctx.systems.wish.spent) return end();
    wishes = ctx.me?.wishes?.length ?? 0;
    ui.open('wish');
  }
  const end = () => (level === 4 ? goodbye() : music());
  /** Round to the key in the back of the base, which winds itself. In calm mode the picture only changes, and nothing turns. */
  async function music() {
    const mine = ++walk.leg,
      { turned } = clock;
    ending = true;
    stamp = null;
    t = 0;
    tidy();
    words = strip.show({ ...KEY, say: comeBack({ turned, january: !clock.date().getMonth(), later: laterOf(eggs.found) }) });
    set(mode === 'hold' ? 'hold' : 'play');
    strip.focus();
    const there = rig.focusOn('key', { cut: ctx.calm });
    stay = rig.taken;
    await there;
    if (mine === walk.leg && !ctx.calm) ctx.base.wind();
  }
  function goodbye() {
    walk.leg++;
    ending = false;
    set('');
    ask('end');
  }
  function over() {
    ui.close('walk');
    toHour(null);
    if (stay != null) rig.homeIf(stay);
    stay = null;
  }
  function alone() {
    ui.close('walk');
    if (mode) return; // one that has been begun stays where it is
    level = 0;
    set('');
    ctx.say(PUT_AWAY, { kind: 'note' });
  }
  function closed(view) {
    if (view === 'choose') alone();
    else if (view === 'end') over();
  }

  // ---- what happens meanwhile
  bus.on('egg:found', ({ id }) => {
    if (up() && here().id === id) {
      stamp ??= t;
      strip.stamp();
    } else if (!up()) roamed.add(id);
  });
  let hung = false;
  bus.on('wish:hung', () => (hung = true));
  bus.on('ceremony', ({ id, on }) => {
    strip.rest(on && (id === 'wish' || id === 'handover'));
    if (id === 'handover' && on && up() && here().id !== 'passing-reins') roam(true);
    if (id === 'wish' && !on && hung) {
      hung = false;
      if (mode === 'wish') due = { wait: 9, idle: 3, act: end }; // the cherry tree is in blossom for a minute, and the camera is not taken out of a hand
    }
  });
  bus.on('panel', ({ id, open }) => {
    if (open) {
      // whoever opens a slip wants to read it. The fortune is a part of its own stop, and goes on by itself until it is touched
      if (mode === 'play' && !(id === 'fortune' && here().id === 'omikuji')) wait();
      return;
    }
    if (paper && mode === 'hold') set('play');
    // a wish that was put down for a heavy heart: nothing more is asked, and nothing celebrated
    if (id === 'wish' && mode === 'wish' && !ctx.systems.wish?.spent && (ctx.me?.wishes?.length ?? 0) > wishes) {
      set('');
      toHour(null);
    }
  });
  let photo = false; // there the visitor sets the hour
  bus.on('photo', ({ on }) => {
    photo = on;
    idle = 0;
    if (on) roam();
  });
  for (const e of ['pointerdown', 'wheel']) ctx.engine.canvas.addEventListener(e, () => roam(true), { capture: true, passive: true });
  ui.root.addEventListener('focusin', (e) => e.target.closest?.('[data-touch]') && roam(true)); // Tab leads from thing to thing, and the camera follows
  ui.root.addEventListener(
    'pointerdown',
    (e) => {
      if (mode === 'play' && e.target.closest?.('.slip')) wait();
    },
    true,
  );
  const KEYS = { ArrowRight: next, ArrowLeft: back, Escape: () => roam(), ' ': hold };
  addEventListener(
    'keydown',
    (e) => {
      if (!up() || ui.panel || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === ' ' && document.activeElement?.closest?.('button,a')) return; // the browser presses it
      if (KEYS[e.key]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!e.repeat) KEYS[e.key]();
      } else if (['ArrowUp', 'ArrowDown', '+', '=', '-', 'Home'].includes(e.key)) roam(true);
    },
    true,
  );

  // A phone that nobody touches goes dark after half a minute.
  let lock = null;
  async function awake(on) {
    try {
      if (!on) await lock?.release();
      else if (!lock && !document.hidden && (lock = (await navigator.wakeLock?.request('screen')) ?? null)) {
        lock.addEventListener('release', () => (lock = null));
        if (mode !== 'play') lock?.release();
      }
    } catch {
      /* the battery is low, or the browser does not know how */
    }
  }
  document.addEventListener('visibilitychange', () => mode === 'play' && awake(true));

  ctx.engine.updaters.push({
    update(dt) {
      if (hour) pass(dt);
      if (due && (due.wait -= dt) < 0 && rig.idle >= (due.idle ?? 0) && !ctx.ceremony.busy && !ui.panel && !ctx.systems.changeover?.due) {
        const { act } = due;
        due = null;
        act();
      }
      if (mode === 'roam' && clock.scrubHours != null && !hour && !photo && (idle += dt) > NAP) toHour(null);
      if (mode !== 'play') return;
      t += dt;
      if (ending) {
        if (t > lasts(KEY, words, 0) && !handover()) goodbye();
        return;
      }
      if (stamp == null && t > (known ? AGAIN : PATIENCE)) {
        ctx.discover(here().id);
        stamp ??= t;
      }
      if (t > lasts(here(), words, stamp) && !handover()) advance();
    },
  });

  extend(walk, {
    get playing() {
      return up();
    },
    get busy() {
      return up() || !!due || ui.panel === 'walk';
    },
    get stop() {
      return up() ? here().id : null;
    },
    shows: (id) => up() && here().id === id,
    /** After the first words. `gift`: somebody has just been greeted in a friend's name, and reads that first. */
    offer({ gift } = {}) {
      if (!own || flags.walk === 'off' || flags.egg || flags.tour || flags.still) return;
      const kept = memory.get('walk'),
        length = levelOf(flags.walk),
        soon = (act) => (due = { wait: gift ? 4.5 : 1.2, act });
      if (length) soon(() => start(length));
      else if (!kept) soon(() => ask('choose'));
      else if (kept.at) {
        level = levelOf(kept.length) || 1;
        ending = kept.at === 'key';
        set(kept.at === 'wish' ? 'wish' : 'roam');
      } else if (clock.turned && leftOf(4, eggs.found).length)
        soon(() => {
          if (!leftOf(4, eggs.found).length) return;
          level = 4;
          set('roam', choice.newYear());
        });
    },
    start,
    hold,
    next,
    back,
    roam,
    resume,
  });
  ui.tool({
    id: 'walk',
    label: 'Guided walk',
    icon: 'play',
    order: 10,
    hint: 'Short, medium or full: the globe shows you its secrets by itself.',
    act: () => ask('choose'),
    when: () => own,
  });
}
