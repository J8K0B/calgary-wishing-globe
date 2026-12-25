// What stands on the floor of the Saddledome: the ice at rest, and a small world of its own for every choice on the ballot (shared/uses.js).
//
// A set is a file in uses/, named after its use, and is built when it is first asked for:
//
//   export default {
//     id: 'music',
//     house: .15,                        // the light over the seats while it stands: ctx.dome.house()      crowd: .9  how full the seats are
//     board: ['SOLD OUT', 'TONIGHT'],    // what the board over the middle says, or a function of what setup() has returned       rise: true  the board goes up, out of the way
//     shine: ['snow', .5],               // what the floor throws back of the light over it: ice does, dark boards do not
//     sound: [['crowd.murmur', .4]],     // loops that are heard while it stands, and how loud
//     lod: [2.4, 9],                     // as for any piece
//     write(ctx, h) {},                  // reserve what is written on it: ctx.ink is an atlas of this set alone, 1024 x 1024 (ink: 512 for another size). All of it
//                                        // is painted, and every shader ready, before anybody sees the set
//     static(k, ctx, h) {},              // everything that keeps still, in the frame of the building (shape.js): the floor lies at FLOOR.y, free are FLOOR.r and FLOOR.height.
//                                        // Made in a worker if it can be: it may use ctx.ink.region('id') of what write() has reserved, and no other service
//     setup(ctx, h) {                    // what moves. h is the handle of a piece (core/stage.js), with more: see below
//       const band = h.folk([{ seed: 1, as: 'band' }]);       // people who move, already in the scale of the bowl; band.put(i, { x, y, z, h, move, t }) takes points of the building
//       return { update(dt, t, on) {}, enter() {}, leave() {}, tap(p) {}, dispose() {} };      // on: 0..1, how far it has come up. update runs only while it can be seen
//     },                                 // tap: somebody has touched the floor there; return true if that was meant for you
//   };
//
//   h.idea()        what the visitor has written on the ballot for 'own'
//   h.folk(people, { near, nose, faces })            uses/lib/cast.js
//   h.spot({ at, to, color, power, angle, soft, reach }) -> { set, off }      one of six real lamps of this set (uses/lib/house.js): it lights floor, things and people
//   h.play('drums', { at: [x, y, z], gain })         a sound from a point of the building
//   h.dim(level, seconds)                            the light over the seats for a moment, 0..1; null: as it was
//   h.look([x, y, z], { dist, az, el, seconds })     takes the visitor there. This and `focus` of a touchable know that the floor lies lower than the land
//   h.follow(touchable, x, y, z)                     what walks about is touched where it is: once a frame, with what h.touch gave back
//   h.mesh, h.touch, h.lamp, h.solid, h.world, h.dir, h.group       as for any piece
//
// `ctx` is not quite the one everybody else has. What a set makes with it (materials, touchables, lamps, loops, steam, listeners) comes and goes with the set and is
// thrown away with it, and works only while it stands and somebody can look in. Neon, windows and bulbs burn in here at noon as well. Everything built with h.mesh, h.folk and ctx.mat folds
// and unfolds in the ripple that changes one set for another; a shader of your own can do that too (RIPPLE in house.js), or it waits until the ripple has passed.
//
//   node tools/shot.mjs --systems sky,ground,uses --query "use=music" --views "t=0/-3.2/-.6 el=34 d=5 fov=36"       looks at one without the building around it
//   node --test src/world/dome/uses/lib/*.test.js                                                                  sends hundreds of random wishes through the frame
import { AT_REST, USES, useById } from '../../../shared/uses.js';
import { DOME, GROUND } from '../../core/layout.js';
import { extend } from '../../core/services.js';
import { flags } from '../../core/flags.js';
import { BOARD, FLOOR, toDome, toWorld } from './shape.js';
import { Forge } from './uses/lib/forge.js';
import { Room } from './uses/lib/room.js';
import { SLOPE, WIDE } from './uses/lib/house.js';

const SETS = import.meta.glob('./uses/*.js'),
  WAY = WIDE + SLOPE, // how far the ring runs until everything stands
  ROW = [AT_REST, ...USES.map((u) => u.id)];
/** Seconds for the whole ripple. */
const LONG = 1.55,
  QUICK = 0.72,
  CALM = 2.4;

export default {
  id: 'uses',
  order: 46,
  async init(ctx) {
    const forge = new Forge(ctx),
      rooms = new Map(), // id -> Room, those that are built or on their way
      rings = [], //        what is on the floor, from the middle outward: rings[0] is the newest
      small = (navigator.deviceMemory ?? 8) <= 4 || matchMedia('(pointer: coarse)').matches;
    let words = '', //  the visitor's own idea
      wish = null, //   what shall stand next, if the floor is still busy
      until = Infinity,
      time = 0,
      turn = 0, //      a newer wish makes older ones forget theirs
      resting = true,
      seen = true; //   can anybody look in?

    // ---- building ------------------------------------------------------------------------------------
    /** The room of this use, once it can be shown. null: there is none. */
    async function room(id) {
      if (!SETS[`./uses/${id}.js`]) return null;
      let r = rooms.get(id);
      if (!r) {
        r = new Room(ctx, id, forge, {
          idea: () => words,
          stands: (q) => rings[0] === q && q.on > 0.9 && seen,
          dim: (q, level, seconds = 0.5) => rings[0] === q && ctx.dome.house(level ?? (resting ? null : (q.def.house ?? 0.6)), seconds),
        });
        rooms.set(id, r);
        r.ready = r.build(SETS[`./uses/${id}.js`]).catch((e) => {
          console.error(`[uses] "${id}" could not be built`, e);
          rooms.delete(id);
          r.dispose();
          return null;
        });
      }
      r.asked = time;
      const there = await r.ready;
      await there?.rehearse(); // whatever has got lost or been written anew since it was last seen
      return there;
    }
    /** Thrown away, longest unseen first, when memory is short. The ice and what the visitor has chosen stay. */
    function tidy() {
      const most = small ? 5 : 9;
      const old = [...rooms.values()]
        // somebody may be waiting for what has just been asked for, until the roof is clear
        .filter(
          (r) => r.stood && time - r.asked > 10 && !rings.includes(r) && r !== wish?.room && r.id !== AT_REST && r.id !== ctx.dome.home,
        )
        .sort((a, b) => a.asked - b.asked);
      for (let n = rooms.size; n > most && old.length; n--) {
        const r = old.shift();
        rooms.delete(r.id);
        r.dispose();
      }
      for (const r of rooms.values()) if (!rings.includes(r) && time - r.asked > 150) r.coarsen();
    }
    /** What may be asked for next, in idle time. */
    let ahead = Promise.resolve();
    const prepare = (...ids) => {
      if (forge.alone) return ahead;
      return (ahead = ahead.then(async () => {
        for (const id of ids) if (id && !rooms.has(id) && (!small || rooms.size < 5)) await room(id);
      }));
    };
    const around = (id) => {
      const i = ROW.indexOf(id);
      prepare(ROW[1 + (Math.max(0, i) % USES.length)], i > 1 ? ROW[i - 1] : null, ROW[1 + ((Math.max(0, i) + 1) % USES.length)]);
    };

    // ---- the floor -----------------------------------------------------------------------------------
    /** How many come, and what the board says. While the year turns both belong to midnight, and are put right afterwards. */
    const host = (r, seconds) => {
      if (ctx.ceremony?.busy && ctx.ceremony.id === 'changeover') return;
      ctx.dome.crowd.fill(r.def.crowd ?? 0.6, seconds);
      ctx.dome.board((typeof r.def.board === 'function' ? r.def.board(r.live) : r.def.board) ?? null, Infinity);
    };
    ctx.bus.on('changeover:done', () => {
      const r = rings.find((q) => q.heard);
      if (r) host(r, 6);
    });
    const announce = (r, by) => {
      ctx.dome.use = r.id;
      host(r, r.long === QUICK ? 1.2 : 2.5);
      ctx.dome.lift?.(!!r.def.rise, by === 'rest' && !seen ? 0.01 : 2.2);
      if (!resting) ctx.dome.house(r.def.house ?? 0.6, 1.2);
      ctx.bus.emit('dome:use', { use: r.id, by });
    };
    /** Nobody can look in: then it simply stands there. */
    function jump(w) {
      for (const r of rings.splice(0)) if (r !== w.room) r.vanish();
      rings.push(w.room);
      w.room.way = WAY;
      w.room.dir = 1;
      if (!w.room.heard) w.room.enter();
      w.room.show(seen);
      place();
      announce(w.room, w.by);
    }
    /** The ring sets off from the middle. */
    function begin(w) {
      const r = w.room;
      rings[0]?.leave();
      rings.unshift(r);
      r.way = 0;
      r.dir = 1;
      r.long = ctx.calm ? CALM : w.quick ? QUICK : LONG;
      r.enter();
      announce(r, w.by);
      if (seen && !ctx.calm) ctx.audio.play('whoosh', { at: ctx.dome.floor, gain: w.quick ? 0.25 : 0.4 });
    }
    /** Put the wish on the floor as soon as there is room for one more ring. */
    function grant() {
      const w = wish,
        top = rings[0];
      if (!w) return;
      if (top === w.room) {
        if (top.dir < 0) {
          // it was on its way back already
          rings[1]?.leave();
          top.dir = 1;
          top.enter();
          announce(top, w.by);
        }
        if (top.way >= WAY) {
          wish = null;
          w.done(true);
        }
        return;
      }
      if (!seen || !top) {
        jump(w);
        wish = null;
        w.done(true);
        return;
      }
      if (rings[1] === w.room) {
        // that is what it has just taken the place of: the ring runs back
        if (top.dir > 0 && top.way < WAY * 0.55) {
          top.dir = -1;
          top.leave();
          w.room.enter();
          announce(w.room, w.by);
        }
        return;
      }
      if (rings.includes(w.room) || rings.length > 2 || top.dir < 0 || top.way < WAY * 0.42) return;
      begin(w);
    }
    /** Tell every set where it begins and ends. */
    function place() {
      let inner = 0;
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.place(inner, r.way, rings.length > 1 || r.way < WAY, !ctx.calm);
        inner = Math.min(WIDE, Math.max(inner, r.way));
      }
    }
    function run(dt) {
      let moves = false;
      for (const r of rings)
        if (r.dir < 0 || r.way < WAY) {
          r.way = Math.min(WAY, r.way + (r.dir * dt * WAY) / r.long);
          moves = true;
        }
      if (rings[0]?.dir < 0 && rings[0].way <= 0) {
        rings.shift().vanish();
        moves = true;
      }
      // whoever is covered altogether
      let inner = 0;
      for (let i = 0; i < rings.length; i++) {
        if (inner >= WIDE) {
          for (const r of rings.splice(i)) r.vanish();
          moves = true;
          break;
        }
        inner = Math.max(inner, rings[i].way);
      }
      if (moves) place();
    }
    /** Resolves with true when it stands, with false when somebody has wished for something else meanwhile. */
    function want(r, by, quick = false) {
      wish?.done(false);
      return new Promise((done) => {
        wish = { room: r, by, quick, done };
        grant();
      });
    }

    // ---- who can look in -----------------------------------------------------------------------------
    const alone = () => !ctx.systems?.dome; // the harness, without the building
    const look = () => {
      const c = toDome(ctx.camera.position.toArray());
      return (
        ctx.dome.clearness > 0.004 || alone() || (Math.hypot(c[0], c[2]) < DOME.foot + 0.1 && c[1] < DOME.high) || flags.params.has('use')
      );
    };
    const clearEnough = async () => {
      for (let i = 0; i < 80 && ctx.dome.clearness < 0.6 && !alone(); i++) await new Promise((r) => setTimeout(r, 50));
    };

    /** The visitor's words. Whoever asks for another use has nothing to say about them, and whoever empties the field means it. */
    const hear = (id, said) => {
      if (id === 'own' && said != null) words = String(said);
    };
    extend(ctx.dome, {
      async show(id, { seconds = 60, idea: said, by = 'choice', quick = false } = {}) {
        if (id !== AT_REST && !useById[id]) return false;
        hear(id, said);
        const mine = ++turn;
        until = Infinity;
        resting = false;
        const made = room(id),
          clear = Promise.resolve(ctx.dome.clear(1, quick ? 1.4 : 2.5));
        const r = (await made) ?? (await room(AT_REST));
        // one has to see how it happens: not before the roof is clear
        await Promise.race([clear, clearEnough()]);
        if (mine !== turn || !r) return false;
        const there = await want(r, by, quick);
        if (mine !== turn) return false;
        until = time + seconds;
        if (there && by === 'vote' && r.id === id) ctx.discover('second-life');
        around(id);
        return there;
      },
      async rest({ close = true } = {}) {
        const mine = ++turn;
        until = Infinity;
        resting = true;
        ctx.dome.house(null, 2);
        const made = room(ctx.dome.home);
        if (close) await ctx.dome.clear(0);
        const r = (await made) ?? (await room(AT_REST));
        if (mine !== turn || !r) return;
        await want(r, 'rest');
      },
      /** The play from June 5, 2004, if the ice is down. True if they go for it. */
      tell: () => rings[0]?.id === AT_REST && !!rings[0].live?.tell?.(),
      /** Builds these in idle time, so that they stand at once when they are asked for. */
      prepare,
      setHome(id, { idea: said } = {}) {
        ctx.dome.home = useById[id] ? id : AT_REST;
        hear(id, said);
        if (resting) ctx.dome.rest({ close: false });
      },
    });

    // ---- touching ------------------------------------------------------------------------------------
    /** Nobody loses the ice by voting for something else: the board goes back and forth between the two. */
    const change = () => {
      const { home, use } = ctx.dome,
        next = use === AT_REST ? home : AT_REST;
      if (next === use) {
        ctx.dome.board(['WHAT NEXT?', 'THE HAT', 'KNOWS'], 6);
        return;
      }
      ctx.dome.show(next, { seconds: 90, by: 'touch' });
    };
    const board = ctx.touch.add({
      id: 'dome-board',
      name: 'The board over the middle',
      meaning: 'Four sides, so that every seat has a good one. Tap it to go from the ice to your own idea and back.',
      at: toWorld([0, (BOARD.low + BOARD.high) / 2, 0]),
      r: 0.36,
      order: 42,
      enabled: () => !alone() && ctx.dome.clearness > 0.6,
      focus: { dist: 4.6, el: 0.62 },
      act: change,
    });
    ctx.bus.on('tap', ({ hit, touch }) => {
      if (!hit || (touch && touch !== board) || !seen || !rings.length || ctx.ui.panel) return;
      const p = toDome([hit.x, hit.y, hit.z]);
      if (Math.hypot(p[0], p[2]) > FLOOR.r + 0.1 || p[1] < FLOOR.y - 0.1 || p[1] > FLOOR.y + FLOOR.height) return;
      if (touch === board) return;
      if (Math.max(Math.abs(p[0]), Math.abs(p[2])) < BOARD.half + 0.05 && p[1] > BOARD.low - 0.1) change();
      else if (!rings[0].tap(p) && ctx.dome.home !== AT_REST && ctx.dome.clearness > 0.6) change();
    });

    // ---- secrets, and what is made ahead of time -----------------------------------------------------
    ctx.eggs.define('second-life', async () => {
      const id = useById[ctx.dome.home] ? ctx.dome.home : 'music';
      await ctx.dome.show(id, { seconds: 40, by: 'vote' });
      ctx.discover('second-life');
    });
    ctx.eggs.define('red-light', async () => {
      await ctx.dome.show(AT_REST, { seconds: 45, by: 'egg' });
      rooms.get(AT_REST)?.live?.tell(); // hockey.js records it when the lamp goes on
    });
    ctx.bus.on('panel', ({ id, open }) => {
      if (open && id === 'vote') prepare(USES[0].id, USES[1].id, ctx.dome.home);
    });
    ctx.bus.on('hat', () => prepare(USES[0].id));

    const first = (await room(flags.params.get('use') || ctx.dome.home)) ?? (await room(AT_REST));
    if (first) await want(first, 'rest');
    if (flags.params.has('use')) ctx.dome.house(first?.def.house ?? 0.6, 0.01);

    let tidied = 0;
    return {
      update(dt, t) {
        time = t;
        const was = seen;
        seen = look();
        if (seen !== was) for (const r of rings) r.show(seen);
        if (t > until) ctx.dome.rest();
        run(dt);
        grant();
        if (seen) for (let i = 0; i < rings.length; i++) rings[i].update(dt, t);
        if (t - tidied > 5) {
          tidied = t;
          tidy();
        }
      },
      prepass() {
        for (let i = 0; i < rings.length; i++) rings[i].write();
      },
      /** When the page has nothing else to do (main.js). */
      async ahead() {
        await rooms.get(AT_REST)?.refine();
        await prepare(ctx.dome.home, small ? null : USES[0].id);
      },
      /** For whoever wants to know: tools, tests. */
      rooms,
      rings,
      forge,
      get seen() {
        return seen;
      },
    };
  },
};
