import { due } from './calendar.js';

// The globe dresses for the time of year: lights in the poplars round New Year, flags in February, crocuses in April, one long table in June, white hats in July,
// gold larches in September. On every other day this file looks at the calendar, and that is all. What there is, and when: calendar.js.
//
// ctx.season = { id, name, meaning, seen }, with an empty id between the seasons. The bus says 'season' when it changes.
const NONE = { id: '', name: '', meaning: '', seen: '' };

export default {
  id: 'seasons',
  order: 58,
  async init(ctx) {
    const { bus, clock, stage, engine } = ctx;
    let kept = '',
      mod = null,
      h = null,
      stands = false,
      soon = 0;
    const tell = (words) => {
      if (words.name === ctx.season.name && words.id === ctx.season.id) return;
      Object.assign(ctx.season, words);
      bus.emit('season', ctx.season);
    };
    /** Everything into its box again. */
    function bare() {
      clearTimeout(soon);
      if (!h) return;
      const { live } = h;
      stage.pieces.delete(h.id);
      if (stage.updaters.includes(live)) stage.updaters.splice(stage.updaters.indexOf(live), 1);
      live?.dispose?.();
      h.group.removeFromParent();
      for (const d in h.meshes) h.meshes[d].removeFromParent();
      for (const d in h.geos) h.geos[d].dispose();
      h = null;
    }
    /** A season that comes while somebody is here gets its finest detail in the next moment in which nobody turns the globe. The rest of the world has long had it. */
    function finest() {
      soon = setTimeout(() => {
        if (!h || h.geos[2]) return;
        if (engine.hold || ctx.ceremony?.busy || ctx.rig?.busy || ctx.rig?.idle < 1) return finest();
        stage.detail(h, 2);
        h.shown = null;
      }, 1500);
    }
    /** One season goes, the next comes. */
    async function look() {
      const day = clock.monthDay(),
        s = due(day),
        id = s?.id ?? '';
      if (id === kept) {
        if (mod) tell({ ...mod.words(day), id }); // the same season may have another word for this day
        return;
      }
      kept = id;
      const next = s
        ? await s.load().catch((e) => {
            console.error(`[seasons] "${id}"`, e);
            return null;
          })
        : null;
      if (kept !== id) return; // the day has changed while it was on its way
      const had = !!h;
      bare();
      mod = next;
      if (mod) {
        const given = mod.given?.(ctx);
        try {
          h = stage.build({ id: 'season', recipe: ['season', [id, given]], ...mod.piece(given) });
        } catch (e) {
          console.error(`[seasons] "${id}" stays in its box`, e);
        }
      }
      if (stands && (h || had)) {
        // the shadow of all that stands still is one shape, made when the world was. Now it needs another one
        if (engine.casters) engine.casters.build();
        else {
          stage.bakeProxy();
          engine.shadowDirty = true;
        }
        if (h) finest();
      }
      tell(mod ? { ...mod.words(day), id } : NONE);
    }
    const off = [
      bus.on('day', look),
      bus.on('world:built', () => {
        stands = true;
      }),
    ];
    await look(); // whoever comes on such a day finds the globe dressed before the frost melts
    return {
      get piece() {
        return h;
      },
      dispose() {
        for (const f of off) f?.();
        bare();
        tell(NONE);
      },
    };
  },
};
