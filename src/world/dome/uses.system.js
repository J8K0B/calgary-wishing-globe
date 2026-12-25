// What stands on the floor of the Saddledome: the ice at rest, and a small world of its own for every choice on the ballot (shared/uses.js).
//
// A set is a file in uses/, named after its use, and is built when it is first asked for:
//
//   export default {
//     id: 'music',
//     house: .15,                        // the light over the seats while it stands: ctx.dome.house()      crowd: .9  how full the seats are
//     board: ['SOLD OUT', 'TONIGHT'],    // what the board over the middle says       rise: true  the board goes up, out of the way
//     lod: [2.4, 9],                     // as for any piece
//     static(k, ctx, h) {},              // everything that keeps still, in the frame of the building (shape.js): the floor lies at FLOOR.y, free are FLOOR.r and FLOOR.height
//     setup(ctx, h) {                    // what moves. h is the handle of a piece (core/stage.js), with two more: h.folk(people, opts) and h.idea()
//       const band = h.folk([{ seed: 1, as: 'band' }]);       // people who move, already in the scale of the bowl; band.put(i, { x, y, z, h, move, t }) takes points of the building
//       return { update(dt, t, on) {}, enter() {}, leave() {} };      // on: 0..1, how far it has come up. update runs only while it can be seen
//     },
//   };
//
//   node tools/shot.mjs --systems sky,ground,uses --query "use=music" --views "t=0/-3.2/-.6 el=34 d=5 fov=36"       looks at one without the building around it
import { AT_REST, useById } from '../../../shared/uses.js';
import { DOME, GROUND } from '../../core/layout.js';
import { extend } from '../../core/services.js';
import { flags } from '../../core/flags.js';
import { smoothstep } from '../../core/random.js';
import { Folk } from '../people/folk.js';
import { FLOOR, INSIDE, toWorld } from './shape.js';

const SETS = import.meta.glob('./uses/*.js');
const DEEP = 1.7; // how far below the floor a set waits

export default {
  id: 'uses',
  order: 46,
  async init(ctx) {
    const built = new Map(); // id -> { def, h, live, folks, on }
    let idea = '',
      now = null, //  the set that stands or is on its way up
      last = null, // the one that goes down
      until = Infinity,
      time = 0,
      turn = 0; //    a newer wish of the visitor makes older ones forget theirs

    async function build(id) {
      if (built.has(id)) return built.get(id);
      const load = SETS[`./uses/${id}.js`];
      if (!load) return null;
      const def = (await load()).default;
      if (built.has(id)) return built.get(id);
      const folks = [];
      const h = ctx.stage.build({
        ...def,
        id: `use:${id}`,
        anchor: { x: DOME.x, z: DOME.z, h: DOME.h },
        y: GROUND,
        lod: def.lod ?? [2.4, 9],
        shadow: false,
        setup: null,
      });
      h.hidden = true;
      h.idea = () => idea;
      h.folk = (people, o = {}) => {
        const f = new Folk(ctx, {
          name: `${id}-${folks.length}`,
          centre: toWorld([0, FLOOR.y + 0.3, 0]),
          radius: 1.7,
          near: 3.2,
          shadow: false,
          people,
          ...o,
        });
        const put = f.put.bind(f);
        f.put = (i, p) => {
          const [x, y, z] = toWorld([p.x ?? 0, (p.y ?? FLOOR.y) + set.sink, p.z ?? 0]);
          put(i, { ...p, x, y, z, h: (p.h ?? 0) + DOME.h, scale: (p.scale ?? 1) * INSIDE });
        };
        folks.push(f);
        return f;
      };
      const set = { id, def, h, folks, on: 0, sink: -DEEP, live: null };
      set.live = def.setup?.(ctx, h) ?? null;
      built.set(id, set);
      place(set);
      return set;
    }
    function place(set) {
      const { h, on } = set;
      set.sink = -DEEP * (1 - smoothstep(0, 1, on));
      h.hidden = on <= 0;
      h.group.visible = on > 0;
      h.group.position.y = h.at.y + set.sink;
      for (const m of Object.values(h.meshes))
        if (m.position.y !== set.sink) {
          m.position.y = set.sink;
          m.updateMatrix();
          m.updateMatrixWorld(true);
        }
      if (on <= 0) for (const f of set.folks) f.show(false);
    }
    const settle = () =>
      new Promise((r) => {
        const look = () => (!now || now.on >= 1 ? r() : setTimeout(look, 60));
        look();
      });

    async function put(id, by) {
      const mine = ++turn,
        set = (await build(id)) ?? (await build(AT_REST));
      if (mine !== turn || !set) return false;
      if (set !== now) {
        last = now;
        last?.live?.leave?.();
        now = set;
        ctx.dome.use = set.id;
        set.live?.enter?.();
        ctx.dome.crowd.fill(set.def.crowd ?? 0.6, 2.5);
        ctx.dome.board(set.def.board ?? null, Infinity);
        ctx.bus.emit('dome:use', { use: set.id, by });
      }
      return true;
    }

    extend(ctx.dome, {
      async show(id, { seconds = 60, idea: words = '', by = 'choice' } = {}) {
        if (id !== AT_REST && !useById[id]) return;
        if (words) idea = words;
        until = time + seconds;
        const set = put(id, by);
        ctx.dome.house(built.get(id)?.def.house ?? 0.6, 1.5);
        await ctx.dome.clear(1);
        if (await set) await settle();
      },
      async rest({ close = true } = {}) {
        until = Infinity;
        ctx.dome.house(null, 2);
        if (close) await ctx.dome.clear(0);
        await put(ctx.dome.home, 'rest');
      },
      setHome(id, { idea: words = '' } = {}) {
        ctx.dome.home = useById[id] ? id : AT_REST;
        if (words) idea = words;
        if (until === Infinity) put(ctx.dome.home, 'rest');
      },
    });

    await put(flags.params.get('use') || ctx.dome.home, 'rest');
    if (now) {
      now.on = 1;
      place(now);
    }

    return {
      update(dt, t) {
        time = t;
        if (t > until) ctx.dome.rest();
        for (const set of [last, now]) {
          if (!set) continue;
          const to = set === now ? 1 : 0;
          if (set.on !== to) {
            set.on = Math.max(0, Math.min(1, set.on + (to ? dt : -dt) / 1.4));
            place(set);
          }
          if (set.on <= 0) {
            if (set === last) last = null;
            continue;
          }
          set.live?.update?.(dt, t, set.on);
          for (const f of set.folks) f.update();
        }
      },
      get sets() {
        return built;
      },
    };
  },
};
