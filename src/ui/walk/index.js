import { extend } from '../../core/services.js';
import { wallHours } from '../../core/clock.js';
import { clamp, lerp } from '../../core/random.js';
import { LENGTHS, NEW_YEAR, VOTE, brandOf, lasts, laterOf, leftOf, levelOf, longerOf, nearest, stopsOf } from './stops.js';
import { KEY, comeBack } from './homeward.js';
import { createStrip } from './strip.js';
import { defineChoice } from './choice.js';
import './walk.css';

// The guided walk. It goes from secret to secret by itself. Early on it stops for the ballot, and in the end the music box plays. A hand on the globe
// stops it, and it can be taken up again at the same place, also after the page has been closed. Which stops there are: stops.js. What it looks like:
// strip.js. How long it may be: choice.js. What it says in the end: homeward.js.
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
  let mode = '', // 'play' and 'hold': the strip is there. 'roam': the small sheet that leads back
    level = 0,
    trail = [],
    at = 0,
    t = 0,
    words = 0,
    pressed = null, // seconds into this stop at which its brand was pressed
    known = false,
    ending = false, // all of it has been seen: it stands at the music box, or waits to go there
    stay = null, //    who had the camera there, see rig.taken
    idle = 0,
    due = null, // what waits for a quiet moment after the first words
    paper = false; // it waits because somebody reads a slip
  const up = () => mode === 'play' || mode === 'hold',
    shows = (id) => ctx.ceremony.busy && ctx.ceremony.id === id,
    stage = () => shows('vote') || shows('changeover'), // the ballot on its way, and midnight: both take as long as they take
    here = () => (ending ? KEY : trail[at]);
  /** Whether a stop can be shown: a secret somebody has built, and the ballot as long as there is one to fill in. */
  const can = (id) =>
    id === VOTE.id ? own && !!ctx.store?.session && ui.has('vote') && !ctx.me?.ballot && !clock.turned : eggs.force.has(id);
  const built = (id) => id === VOTE.id || eggs.force.has(id); // what is counted, whether it can be shown again or not

  const strip = createStrip(ctx, { back, hold, next, roam: () => roam(), resume, away }),
    choice = defineChoice(ctx, { can, built, start: (l) => start(l), music, over, alone, closed });

  function set(to, label = 'Back to the walk') {
    mode = to;
    paper = false;
    strip.waits(to === 'hold');
    if (!up()) strip.offer(to === 'roam' ? label : '');
    ui.instead(up() ? strip.el : null);
    awake(to === 'play');
    memory.set('walk', {
      length: level === 4 ? NEW_YEAR.id : (LENGTHS[level - 1]?.id ?? ''),
      at: to && level < 4 ? (ending ? 'key' : here() === VOTE ? 'vote' : 'way') : '',
    });
  }

  // ---- the hour: the sky runs on (or back) to that of the next stop, and home again in the end
  let hour = null;
  const real = () => wallHours(clock.now());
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
  /** What the last one has left behind. Midnight is never cut short. */
  function tidy() {
    const { ceremony, sky } = ctx;
    if (ui.panel) ui.close();
    ui.quiet();
    if (ceremony.busy && !shows('changeover')) ceremony.end(ceremony.id);
    if (sky.shifted) sky.shift(null, 2.5);
  }
  /** What the strip says, and the clock of the stop begins. */
  function tell(stop, more) {
    const all = stopsOf(level, clock.turned, built);
    words = strip.show(stop, { nr: all.indexOf(trail[at]) + 1, of: all.length, ...more });
    t = 0;
    pressed = null;
  }
  async function go(i) {
    const stop = trail[(at = i)],
      mine = ++walk.leg;
    ending = false;
    known = eggs.has(brandOf(stop));
    tidy();
    tell(stop, { known });
    set(mode === 'hold' ? 'hold' : 'play');
    if (stop === VOTE) {
      setTimeout(() => mine === walk.leg && up() && ui.open('vote'), 1200); // long enough to see where one is
      return;
    }
    await Promise.all([stop.hour == null ? null : toHour(stop.hour), stop.home ? rig.home() : null]);
    if (mine === walk.leg) eggs.trigger(stop.id).catch((e) => console.error(`[walk] ${stop.id}`, e));
  }
  function advance() {
    let i = at + 1;
    while (i < trail.length && (roamed.has(trail[i].id) || !can(trail[i].id))) i++;
    if (i < trail.length) go(i);
    else finish();
  }
  /** Whoever hurries on has the brand all the same, but nobody has voted by walking past. */
  function next() {
    if (!up() || stage()) return;
    if (ending) return done();
    if (pressed == null && !known && here() !== VOTE) ctx.discover(here().id);
    advance();
  }
  function back() {
    if (!up() || stage()) return;
    if (ending && !trail.length) return void music(); // taken up again at the music box: nothing lies before it
    let i = ending ? at : at - 1;
    while (i > 0 && !can(trail[i].id)) i--;
    go(Math.max(0, i));
  }
  function hold() {
    if (up() && !stage()) set(mode === 'play' ? 'hold' : 'play');
  }
  /** For as long as a slip lies open. */
  function wait() {
    set('hold');
    paper = true;
  }
  function start(l, id) {
    const left = leftOf(l, eggs.found, clock.turned, can);
    level = l;
    trail = left.length ? left : stopsOf(l, clock.turned, can);
    if (!trail.length) return;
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
    if (mode !== 'roam') return;
    if (ending) return music();
    if (!trail.length) {
      if (leftOf(level, eggs.found, clock.turned, can).length) start(level);
      else finish(); // all of it was found without the walk
      return;
    }
    mode = 'play';
    if (pressed != null || eggs.has(brandOf(here())) || !can(here().id)) advance();
    else go(at);
    if (up()) strip.focus();
  }
  function away() {
    set('');
    toHour(null);
    ctx.say(PUT_AWAY, { kind: 'note' });
  }

  // ---- the end: a longer one, the music box, and what is still to come
  const ask = (view, data) => ui.open('walk', { view, level, ...data });
  function finish() {
    walk.leg++;
    tidy();
    if (level === 4) return done();
    const more = longerOf(level, eggs.found, clock.turned, can);
    ending = true;
    if (!more) return music();
    set('roam', 'To the music box');
    ask('longer', { more });
  }
  /** Round to the key in the back of the base, which winds itself. In calm mode the picture only changes, and nothing turns. */
  async function music() {
    const mine = ++walk.leg;
    ending = true;
    tidy();
    known = false;
    tell({ ...KEY, say: comeBack({ turned: clock.turned, later: laterOf(eggs.found) }) });
    set(mode === 'hold' ? 'hold' : 'play');
    strip.focus();
    const there = rig.focusOn('key', { cut: ctx.calm });
    stay = rig.taken;
    await there;
    if (mine === walk.leg && !ctx.calm) ctx.base.wind();
  }
  function done() {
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
    if (up() && here() !== VOTE && here().id === id) {
      pressed ??= t;
      strip.press();
    } else if (!up()) roamed.add(id);
  });
  // A ballot that carries something heavy: nothing more is asked, and nothing celebrated. The walk steps back for good.
  bus.on('vote:saved', ({ ballot }) => {
    if (!ballot?.flag || !mode) return;
    walk.leg++;
    set('');
    toHour(null);
  });
  bus.on('ceremony', ({ id, on }) => {
    if (id !== 'vote' && id !== 'changeover') return;
    if (on && up() && here().id !== (id === 'vote' ? VOTE.id : 'names-in-the-hat')) roam(true); // somebody else's moment
    strip.rest(on);
    if (on || id !== 'vote' || !up() || here() !== VOTE) return;
    // it is in the hat, and the Dome has become it. A word about that, and on
    known = true;
    tell({ ...VOTE, id: VOTE.brand, title: undefined, say: undefined }, { known });
    pressed = 0;
    set('play');
    strip.focus();
  });
  bus.on('panel', ({ id, open }) => {
    if (open) {
      if (mode === 'play') wait(); // whoever opens a slip wants to read it
      return;
    }
    if (!paper || mode !== 'hold') return;
    set('play');
    if (id !== VOTE.id || here() !== VOTE || ctx.me?.ballot) return;
    // put down again: nobody is asked twice. The roof frosts over, so the camera goes back to where there is something to see
    tell({ ...VOTE, say: VOTE.waits });
    pressed = 0;
    rig.home();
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
      if (!up() || stage() || ui.panel || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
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
      if (due && (due.wait -= dt) < 0 && !ctx.ceremony.busy && !ui.panel && !ctx.systems.changeover?.due) {
        const { act } = due;
        due = null;
        act();
      }
      if (mode === 'roam' && clock.scrubHours != null && !hour && !photo && (idle += dt) > NAP) toHour(null);
      if (mode !== 'play' || stage()) return;
      t += dt;
      if (ending) {
        if (t > lasts(KEY, words, 0)) done();
        return;
      }
      if (pressed == null && here() !== VOTE && t > (known ? AGAIN : PATIENCE)) {
        ctx.discover(here().id);
        pressed ??= t;
      }
      if (t > lasts(here(), words, pressed)) advance();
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
    shows: (id) => up() && (here().id === id || here().brand === id),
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
        set('roam', ending ? 'To the music box' : undefined);
      } else if (clock.turned && leftOf(4, eggs.found, true, can).length)
        soon(() => {
          if (!leftOf(4, eggs.found, true, can).length) return;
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
    hint: 'Short, medium or full. The globe shows you its secrets by itself.',
    act: () => ask('choose'),
    when: () => own,
  });
}
