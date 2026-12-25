import { extend } from '../core/services.js';
import { CATALOG, TOTAL, byId } from './catalog.js';

// The record of secrets. Whoever owns a secret calls ctx.discover(id); this file remembers it, once.
//
//   event  egg:new { id, title, count, total }      only the first time
//   ctx.eggs.found   Set of ids      ctx.eggs.when   Map id -> ms      ctx.eggs.total   42
//   ctx.eggs.fresh   Set of ids whose page in the Brand Book the iron has not been to yet; ctx.eggs.branded(id) when that is done
//   await ctx.eggs.brand(id, canvasContext, size)   its brand, burnt in and cold, filling the square from 0, 0 to size, size on whatever lies there
//   ctx.eggs.own     the visitor's own brand, { style, letter, reads }, or null: somebody who has found all forty-two may choose one on the last page of
//                    the book. brand('own', ...) draws it   ctx.eggs.keepOwn(style, letter, reads)   event  brand:own { reads }
//   ?egg=<id>        plays that secret once the visitor has entered
//
// Finds are kept in the visitor's own globe through ctx.store.discover. When that fails they wait in this browser and are
// sent again; in a friend's globe, and for guests, they last as long as the visit.
const WAITING = 'eggs:waiting',
  FRESH = 'eggs:fresh',
  OWN = 'brand:own',
  LATER = [20, 60, 180, 600]; // seconds

export async function installEggs(ctx) {
  const { bus, eggs, memory, flags } = ctx,
    own = ctx.owner?.mine !== false;
  // what draws brands is fetched when the first one is wanted
  let smith = null;
  const iron = () => (smith ??= import('../ui/book/burn.js').catch(() => (smith = null)));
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
    branded(id) {
      if (fresh.delete(id)) save(FRESH, fresh);
    },
    get count() {
      return this.found.size;
    },
    get own() {
      const q = own && memory.get(OWN);
      if (!q?.style) return null;
      const letter = q.letter || '';
      return { style: q.style, letter, reads: q.reads || letter };
    },
    keepOwn(style, letter, reads) {
      memory.set(OWN, { style, letter, reads });
      bus.emit('brand:own', { reads });
    },
    async brand(id, c, size) {
      const m = await iron(),
        mark = m?.markOf(ctx, id);
      if (!mark || !c) return false;
      const k = Math.max(1, Math.abs(c.getTransform?.().a || 1)), // as fine as the canvas is
        px = await m.coldBrand(mark, Math.round(size * k), { seed: m.seedOf(ctx, id) });
      c.drawImage(px, 0, 0, size, size);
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

  let photo = false,
    poster = false;
  const held = [], // nothing is written on a picture, neither in photo mode nor on the show poster: the line waits until it is over
    free = () => {
      if (!photo && !poster) for (const f of held.splice(0)) f();
    };
  bus.on('photo', ({ on }) => {
    photo = !!on;
    free();
  });
  bus.on('poster', ({ on }) => {
    poster = !!on;
    free();
  });

  bus.on('egg:found', ({ id, ...called }) => {
    // called: what this one goes by today, if not by the name in the catalogue
    const e = byId[id];
    if (!e) {
      console.warn(`[eggs] nobody has heard of "${id}"`);
      return;
    }
    if (eggs.found.has(id) || ctx.ceremony.id === 'film') return; // what the film shows has not been found by anybody
    eggs.found.add(id);
    when.set(id, ctx.clock.now());
    fresh.add(id);
    save(FRESH, fresh);
    if (own) {
      waiting.add(id);
      keep();
      send();
    }
    const walked = ctx.walk.shows(id), // a guided walk has the brand, the name and the story on its own strip
      sizzle = () => ctx.audio.play('brand', { gain: 0.45, caption: 'a hot iron on leather' });
    const burn = () => {
      if (photo || walked || flags.still) sizzle();
      else if (ctx.ui.panel !== 'book')
        // the open book turns to the page and does it there
        import('../ui/book/tag.js').then((m) => m.tag(ctx, id, sizzle)).catch(sizzle);
    };
    if (poster && !walked) held.push(burn);
    else burn();
    const tell = () =>
      ctx.say(
        `${called.title ?? e.title}. The brand reads ${called.reads ?? e.reads}.${memory.once('eggs:first') ? ' It has a page in your Brand Book now.' : ''}`,
        { kind: 'note' },
      );
    if (photo || poster) held.push(tell);
    else if (!walked) tell();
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
