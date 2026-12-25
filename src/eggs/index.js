import { extend } from '../core/services.js';
import { SHOW } from '../core/ink.js';
import { CATALOG, TOTAL, byId } from './catalog.js';

// The record of secrets. Whoever owns a secret calls ctx.discover(id); this file remembers it, once.
//
//   event  egg:new { id, title, count, total }      only the first time
//   ctx.eggs.found   Set of ids      ctx.eggs.when   Map id -> ms      ctx.eggs.total   42
//   ctx.eggs.fresh   Set of ids whose page in the stamp book has not been stamped yet; ctx.eggs.stamped(id) when that is done
//   await ctx.eggs.seal(id, canvasContext, size)    its red stamp, filling the square from 0, 0 to size, size (translate first)
//   ?egg=<id>        plays that secret once the visitor has entered
//
// Finds are kept in the visitor's own globe through ctx.store.discover. When that fails they wait in this browser and are
// sent again; in a friend's globe, and for guests, they last as long as the visit.
const WAITING = 'eggs:waiting',
  FRESH = 'eggs:fresh',
  LATER = [20, 60, 180, 600]; // seconds

export async function installEggs(ctx) {
  const { bus, eggs, memory, flags } = ctx,
    own = ctx.owner?.mine !== false,
    stamps = import('../ui/book/seal.js').catch(() => null);
  const listed = (key) => new Set(own ? memory.get(key, []).filter((id) => byId[id]) : []),
    save = (key, set) => {
      if (!own) return;
      if (set.size) memory.set(key, [...set]);
      else memory.remove(key);
    };
  const when = new Map(),
    fresh = listed(FRESH),
    tried = new Set();
  const waiting = listed(WAITING);
  let tries = 0,
    timer = 0,
    busy = false;

  extend(eggs, {
    when,
    fresh,
    total: TOTAL,
    stamped(id) {
      if (fresh.delete(id)) save(FRESH, fresh);
    },
    get count() {
      return this.found.size;
    },
    async seal(id, c, size) {
      const e = byId[id],
        s = await stamps;
      if (!e || !s) return false;
      try {
        if (!document.fonts.check(`20px ${SHOW}`, e.seal)) await ctx.ink.loadGlyphs(e.seal, ['Sancreek']);
      } catch {
        /* drawn with the system's face */
      }
      s.drawStamp(c, { ...s.stampOf(e), x: size / 2, y: size / 2, size: size * 0.9 });
      return true;
    },
  });

  // ---- what is known already
  const take = (me) => {
    for (const d of me?.discoveries || [])
      if (byId[d.eggId]) {
        eggs.found.add(d.eggId);
        const t = Date.parse(d.foundAt);
        if (!when.has(d.eggId)) when.set(d.eggId, Number.isFinite(t) ? t : ctx.clock.now());
        waiting.delete(d.eggId);
      }
  };
  if (own) {
    let me = ctx.me;
    if (!me?.discoveries) me = await ctx.store.me().catch(() => null);
    take(me);
    for (const id of waiting) {
      eggs.found.add(id);
      if (!when.has(id)) when.set(id, ctx.clock.now());
    }
  }

  for (const id of [...fresh]) if (!eggs.found.has(id)) fresh.delete(id); // found on this machine, but in another globe

  // ---- saving
  const keep = () => save(WAITING, waiting);
  async function send() {
    if (busy || !waiting.size) return;
    busy = true;
    clearTimeout(timer);
    for (const id of [...waiting]) {
      try {
        await ctx.store.discover(id);
        waiting.delete(id);
        tries = 0;
      } catch (e) {
        if (['invalid-egg', 'bad-request', 'not-found', 'unauthorized'].includes(e.code) && tried.has(id)) {
          waiting.delete(id);
          console.warn(`[eggs] "${id}" was not accepted: ${e.message}`);
          continue;
        }
        tried.add(id);
        timer = setTimeout(send, LATER[Math.min(tries++, LATER.length - 1)] * 1000);
        break; // offline or too fast: later, in the same order
      }
    }
    keep();
    busy = false;
  }
  addEventListener('online', send);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) send();
  });

  let photo = false;
  const held = []; // in photo mode nothing is written on the picture: the line waits until it is over
  bus.on('photo', ({ on }) => {
    photo = !!on;
    if (!on) for (const f of held.splice(0)) f();
  });

  bus.on('egg:found', ({ id, ...called }) => {
    // called: what this one goes by today, if not by the name in the catalogue
    const e = byId[id];
    if (!e) {
      console.warn(`[eggs] nobody has heard of "${id}"`);
      return;
    }
    if (eggs.found.has(id)) return;
    eggs.found.add(id);
    when.set(id, ctx.clock.now());
    fresh.add(id);
    save(FRESH, fresh);
    if (own) {
      waiting.add(id);
      keep();
      send();
    }
    ctx.audio.play('stamp', { gain: 0.45, caption: 'a stamp comes down on paper' });
    const tell = () =>
      ctx.say(
        `${called.title ?? e.title}. ${called.jp ?? e.jp}, ${called.reading ?? e.reading}.${memory.once('eggs:first') ? ' It has a page in your stamp book now.' : ''}`,
        { kind: 'note' },
      );
    if (photo) held.push(tell);
    else if (!ctx.walk.shows(id)) tell(); // a guided walk has the name and the story on its own strip
    bus.emit('egg:new', { id, title: e.title, count: eggs.found.size, total: TOTAL });
  });
  if (waiting.size) send();

  // ---- ?egg=
  const id = flags.egg;
  if (!id) return;
  const list = () => CATALOG.map((e) => e.id).join(', ');
  if (!byId[id]) {
    console.warn(`[eggs] ?egg=${id} is not a secret. These are: ${list()}`);
    return;
  }
  let left = 40;
  const go = () => {
    if (eggs.force.has(id)) {
      Promise.resolve(eggs.trigger(id)).catch((e) => console.error(`[eggs] ${id}`, e));
      return;
    }
    if (--left) setTimeout(go, 250);
    else console.warn(`[eggs] nobody has said how to play "${id}" yet`);
  };
  const start = () => {
    if (flags.tour && ctx.rig.busy) setTimeout(start, 500);
    else setTimeout(go, 600);
  };
  start(); // after the film, where both are asked for
}
