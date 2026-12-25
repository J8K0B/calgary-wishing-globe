// Every service that one module offers to the others, as harmless stand-ins with the agreed signatures.
// This file is the reference for cross-module calls.
//
// Owners:  extend(ctx.snow, { ...real implementation... }) inside init(). Keep the same object: never replace it.
// Callers: write ctx.snow.stamp(...) at the moment of use. Do not destructure a service at init time, it may not be real yet.
// Every method marked async resolves when the motion has finished. World positions are [x, y, z] arrays unless noted.

import { CATALOG } from '../eggs/catalog.js';

/** Copy properties, getters included, onto an existing service object. */
export const extend = (target, source) => Object.defineProperties(target, Object.getOwnPropertyDescriptors(source));

const nothing = () => {};
const soon = async () => {};
const handle = () => ({ set: nothing, stop: nothing });

export function createServices(ctx) {
  const { bus } = ctx;
  return {
    /** snow.system.js */
    snow: {
      cover: 0.75, //      settled snow on things, 0..1 (mirrors u.uSnowCover)
      falling: 0.5, //     how heavily it snows, 0..1; set by the weather
      landed: 1, //        share of flakes at rest after the last shake, 0..1
      count: 0, //         flakes in use, for the debug panel
      stamp(/* { x, z, r = .04, depth = 1, h = 0, shape = 'round' | 'hoof' | 'paw' | 'foot' | 'boot' } */) {}, // press a print
      stampCanvas(/* canvas, { x, z, w, h, heading = 0, depth = 1 } */) {}, // press a picture's alpha into the snow (names, writing); w x h in world units
      smooth(/* { x, z, r } | nothing for everywhere */) {}, // fresh snow fills the prints
      burst(/* { at, power = 1, radius = .5 } */) {}, // a local puff of flakes
      gold(/* seconds */) {}, // flakes and settled snow turn to gold, then back
      blizzard(/* seconds */) {}, // driving snow after a hard shake
      flash(/* { at, r = 1, color = 'moon', seconds = .6 } */) {}, // light up the nearest flakes
      whirl(/* { at, seconds = 9, power = 1, radius = .45, height = 3.4 } */) {}, // a whirlwind of snow; stirring the globe in circles raises one by itself
      funnel: { on: 0, at: { x: 0, y: 0, z: 0 }, radius: 0.45, height: 3.4, point: (h, turn, out) => out }, // on 0..1, and a place on its wall for whoever rides it
    },
    /** shake.system.js. ctx.shake(strength 0..1, { how }) starts one. */
    shaker: { energy: 0, count: 0, total: 0, stir: 0 }, // energy 0..1 now; count this session; total ever; stir = turns of circular stirring (written by the camera rig, fades by itself)
    /** weather.system.js */
    weather: {
      kind: 'calm',
      set(/* 'calm' | 'flurry' | 'clear' | 'mist' | 'chinook', seconds */) {},
      arch(/* 0..1 | null */) {}, //   the chinook arch over the mountains
      warm: 0, //                      how warm the wind is, 0..1: it melts snow and frost (ctx.weather.chinook)
      chinook: soon, //                chinook(seconds): the arch opens, the snow goes, and comes back
    },
    /** sky.system.js. Directions are THREE.Vector3 (toward the body); moonAt and sunAt are points on the sky dome. */
    sky: {
      state: null,
      night: 0,
      sunDir: null,
      moonDir: null,
      sunAt: [0, 5, -8],
      moonAt: [0, 5, -8],
      refresh: nothing,
      milkyWay: 1, //                 how bright it is, as a share of what the night allows
      flare(/* 0..1 */) {}, //        the jewel when the sun (or the full moon) sits in the saddle
      firstLight: soon, //            firstLight(seconds): the first sunrise performs, and the Rockies turn pink
      alpenglow(/* 0..1 | null */) {},
      aurora: { level: 0, paint(/* { u, v } | { at } */) {}, raise: soon }, // raise(seconds): curtains of light over the mountains
      // world points of a figure; trace its lines
      stars: {
        find(/* 'orion' | 'dipper' ... */) {
          return [];
        },
        light(/* name, 0..1 */) {},
      },
      shift: soon,
      shifted: false, // shift(hour | null, seconds = 6): the sky, not the clock, drifts to another hour; null brings it back
      borrow: () => ({ there: Promise.resolve(), back: nothing }), // borrow(hour, seconds): the same for a show that gives the hour back: { there, back(seconds) }
    },
    /** glass.system.js. u, v are screen coordinates 0..1, y up. */
    glass: {
      // where on the interior image the glass at screen (u, v) really looks: the JS twin of the refraction shader
      bend(u, v) {
        return [u, v];
      },
      // its inverse: where on the screen a point of the interior image is seen
      unbend(u, v) {
        return [u, v];
      },
      frost: 0,
      melt: soon, //          melt(seconds): the frost of the name gate clears
      creep(/* amount 0..1, { from: [x, y, z] } */) {}, // frost grows in from one side (a cold snap)
      breathe(/* u, v, amount, radius? */) {}, // fog the glass around a point
      wipe(/* u, v, u2, v2, width */) {}, // draw in the fog
      // how fogged the glass is there, 0..1: a drag that starts on fog draws instead of turning the globe
      fogAt(/* u, v */) {
        return 0;
      },
      knock(/* u, v */) {}, //          a tap on the glass; enough of them and it cracks like a windshield, and is mended with silver
      knocking: false, //               somebody is knocking in a row: a double tap is no request to fly
      // world point where the view ray meets the glass, or null
      point(/* u, v */) {
        return null;
      },
      bubble: [0, 9.3, 0],
    },
    /** base.system.js */
    base: {
      wake: soon, //        the brass bull on the buckle opens his eyes, snorts, sleeps again
      wind: soon, //        turn the key: the music box plays
      leather(/* 'saddle' | 'black' | 'oxblood' | 'turquoise' */) {}, // cosmetic reward
      gifts(/* { pin, buckle, ticket } */) {}, // what days in a row bring: a pin and a small buckle on the leather, a golden stub on the desk
      seal: { at: [0, -8.1, 0], normal: [0, -1, 0] }, // the maker's mark underneath
      plaque: { at: [0, -5.6, 10], normal: [0, 0, 1] },
      key: { at: [0, -5.8, -10.4], normal: [0, 0, -1] },
    },
    /** vapour.system.js: smoke and steam as soft lumps of cotton wool, one draw call for all of it. */
    vapour: {
      // area: radius of the surface it rises from
      plume(/* { at, rise = 1, size = .08, rate = 1, color = 'canvas', opacity = .5, spread = .3, area = 0 } */) {
        return handle();
      },
      puff(/* { at, count = 10, size = .1, spread = .3, color = 'canvas', seconds = 1.6, opacity = .8 } */) {},
      part(/* { at, r = .3, amount = 1, seconds = 4 } */) {}, // opens a window in the steam
    },
    /** dome/dome.system.js: the Saddledome. The roof never comes off: it clears like a frosted window, and one looks in. */
    dome: {
      at: [0, -2.4, -0.6], //        the middle of the building, for whoever looks at it
      floor: [0, -3.55, -0.6], //    the middle of the event floor
      floorR: 1.6, //                what may be built on the floor stays within this radius and under `ceiling`
      ceiling: 1.55, //              height above the floor that is free under the roof
      clearness: 0, //               how clear the roof is now, 0..1
      clear: soon, //                clear(amount 0..1, seconds = 2.5, { from: [x, y, z] }): resolves when it is. from: where on the roof it begins, else in the middle
      // uses.system.js: what stands on the floor
      use: 'hockey', //              what stands there now: 'hockey' is the ice, else an id of shared/uses.js
      home: 'hockey', //             what it goes back to by itself: the ice, or the visitor's own choice once they have voted
      show: soon, //                 show(useId, { seconds = 60, idea, quick, by }): the roof clears and the Dome becomes that; resolves when it stands. seconds: Infinity stays until rest()
      rest: soon, //                 rest({ close = true }): home again, and the roof frosts over
      setHome(/* useId, { idea } */) {}, // after a vote, and when the visitor comes back
      tell: () => false, //          the play from June 5, 2004, if the ice is down
      prepare: soon, //              prepare(...useIds): builds them in idle time, so that they stand at once when they are shown
      // dome.system.js: the building
      house(/* 0..1 | null, seconds */) {}, // the light over seats and floor; null: as the hour has it
      board(/* lines (1 to 3 short strings) | null, seconds = 6 */) {}, // the board over the middle
      lift: soon, //                 lift(up = true, seconds = 2.2): the board goes up under the roof, out of the way of a show, or comes back
      lamps: 0, //                   how many lamps burn on the ring beam: one for every vote
      setLamps(/* count, { mine = null, gold = 0 } */) {}, // mine: the number of the visitor's own lamp. gold: so many places on the ring are golden, from the back to the doors
      light: soon, //                light({ number, name }): a new lamp comes on, for good. Resolves when it burns
      lampAt(/* number, out */) {
        return [0, -1.65, 3.55]; //  where lamp `number` is, in the world
      },
      ring() {}, //                  a spark runs once round all the lamps
      friend(/* firstName | null */) {}, // a friend's lamp beside the visitor's own
      glow(/* 0..1 | null */) {}, //  how strongly the inside shines out through the glass; null: as the hour has it
      horn: soon, //                 the goal horn and the red light
      crowd: { level: 0, fill(/* 0..1, seconds */) {}, cheer(/* 0..1 */) {}, wave: soon, wear(/* 'red' | null */) {} }, // the seats: how full, how loud, the wave going round, all in one colour
    },
    /** plaza/hat.piece.js: the great white hat that takes the ballots */
    hat: {
      at: [-0.7, -2.7, 4.62],
      front: [0.06, 0, 1], //         the way it faces
      drop: soon, //                  drop({ from: [x, y, z] | null, use, name }): a ticket stub falls into it. Resolves when it has gone in
      tip: soon, //                   it lifts its brim to whoever greets it: tip({ to: [x, y, z] }), else to the camera
      stir: soon, //                  stir(seconds): the stubs go round in it, before the draw. stir(0) ends it at once, and so does toss()
      toss: soon, //                  toss({ name | null, ... }): all stubs fly up like snow, one turns to gold and climbs away over the mountains. Every time and place of it can be chosen: TOSS in hat.piece.js
      gold: { at: [0, 0, 0], visible: false }, // the golden one, for a camera that follows it
    },
    /** plaza/marquee.piece.js: the sign on the plaza. By itself it counts the days */
    marquee: { at: [-2.4, -2.5, 4.45], say(/* lines (1 to 3 strings) | null, seconds = 20 */) {} },
    /** midway/fortune.piece.js: the fortune-teller's cabinet */
    fortune: { at: [-5.85, -2.8, 0.95], draw: soon, feed: soon }, // draw({ number }): she wakes, thinks, and a card slides out; feed(): a bad one goes back into the slot
    /** stampede/*: the wheel, the wagons */
    wheel: { at: [-6.75, -1.65, -1.4], ride: soon, write(/* text | null, seconds */) {} }, // ride(): the camera goes round in a gondola; write: letters of light across the spokes
    wagons: { racing: false, race: soon, lead: null, order: [0, 1, 2] }, // lead: { x, y, z } of whoever is in front while they race
    /** games/*: the winter of 1988 */
    bears: { at: [5, -2.9, 3.38], wave: soon, dance: soon, look: nothing }, // Hidy and Howdy
    /** city/*: the Calgary Tower and the CTrain */
    tower: { at: [-0.1, 1.4, -6.2], flame(/* on, seconds */) {}, kindle: soon, burning: false }, // kindle(): somebody carries a torch up; resolves when it burns
    train: { at: null, pass: soon, holiday(/* on */) {}, ride: soon },
    /** city/fireworks.system.js: rockets over the Dome. launch({ at, color, size, delay, shape }); show(seconds) */
    fireworks: { launch: nothing, show: soon },
    /** seasons.system.js: what the calendar has dressed the globe in. id is '' on most days; 'season' on the bus when it changes. seen: a sentence for those who listen */
    season: { id: '', name: '', meaning: '', seen: '' },
    /** creatures/*.system.js */
    rabbits: {
      list: [], //                    the jackrabbits: { id, at, mood, look(point), hop() }
      wakeAll: nothing,
      find(/* id */) {
        return null;
      },
    },
    magpie: { visible: false, at: [0, 0, 0], cry: nothing },
    horse: { present: true, at: [-4.72, -3.16, 3.55], bow: soon, trot: soon, nicker: nothing, look: nothing, back: soon, perch: nothing }, // perch(out): where on the back a pancake would land
    /** creatures/coyote.system.js: brings the letters */
    coyote: {
      visible: false,
      at: [0, 0, 0],
      trot: soon,
      sit: soon,
      leave: soon,
      bow: soon,
      noteAt: null,
      note(/* on */) {},
      howl: soon,
    },
    hawk: { visible: true, at: [0, 0, 0], cry: nothing, pass: soon },
    /** land/river.system.js: the Bow and the Elbow */
    river: {
      thin: null, //                  { x, z, r }: the place where the ice is clear enough to look through
      knock(/* { x, z } */) {},
      rub(/* { x, z, r } */) {}, //    a finger clears the frost
      below(/* i, { x, z, heading, length, color, amount } */) {}, // a shape under the ice, for the trout
      print: nothing, //              skates leave a line: print({ x, z, x2, z2 })
      sing(/* x, z, r */) {
        return false; //              is there ice that can sing
      },
      far(/* on */) {}, //            the reflection also shows what only the river remembers
    },
    /** audio.system.js. Sounds are listed in docs/ARCHITECTURE.md. Nothing is heard before the first tap. */
    audio: {
      ready: false,
      muted: true,
      play(/* name, { at, gain = 1, rate = 1, delay = 0, caption } */) {},
      loop(/* name, { at, gain = 1, rate = 1 } */) {
        return handle();
      },
      unlock: nothing,
      setMuted(/* bool */) {},
      duck(/* seconds */) {},
      prepare(/* ...names of long or rare sounds, made ahead */) {},
    },
    /** camera.system.js. az and el in radians; az 0 looks from the north (world +z). */
    rig: {
      enabled: true,
      busy: false,
      state: { az: 0, el: 0.2, dist: 46, tier: 'desk', fov: 30 },
      flyTo: soon, // flyTo({ at, dist, az, el, seconds, fov, r }): never through terrain or buildings. r: half the size of a creature that is there now; without it the eye is set to what is built behind it
      home: soon,
      stop: nothing,
      taken: 0,
      homeIf: soon, // taken changes whenever a hand or a flight takes the camera; homeIf(taken): home, unless somebody has taken it since
      play: soon, //  play([{ at, dist, az, el, seconds, hold, fov, on }]): a scripted path (the tour)
      focusOn: soon,
      back: nothing, // focusOn(touchable | id): to its best view, around obstacles, and after it if it walks; back() to where the visitor was before
      highlight(/* touchable id | null */) {}, // shimmer it and turn gently until it can be seen (keyboard focus)
      tour: soon,
      tilt: soon, // the scripted 60 seconds; tilt(true) asks the phone for its orientation
      // CSS pixels, refraction included
      project(/* [x, y, z] */) {
        return { x: 0, y: 0, visible: false, dist: 0 };
      },
      distanceTo(/* [x, y, z] */) {
        return Infinity;
      },
      // nothing stands between the camera and that point
      sees(/* [x, y, z], near */) {
        return false;
      },
      // the touchables on no list that are plain to see from here
      near() {
        return [];
      },
      // the visitor can make out a thing of that size there: in the picture, nothing before it, no paper over it, and sharp enough
      plain(/* [x, y, z], radius */) {
        return false;
      },
      frame: nothing,
      carryOver: nothing,
      idle: 0, // frame({ top, right, bottom, left } | null): keep the picture clear of paper; seconds since the last input
    },
    /** Only one ceremony has the stage: midnight on New Year's Eve, a ballot on its way into the hat, a secret that needs everyone's eyes. begin() answers false while another
     *  one runs. Idle lines and whoever strolls about wait while ctx.ceremony.id is set. Always end() what you began; it also ends by itself. */
    ceremony: {
      id: null,
      until: 0,
      begin(id, seconds = 90) {
        const t = performance.now();
        if (this.id && this.id !== id && t < this.until) return false;
        this.id = id;
        this.until = t + seconds * 1000;
        bus.emit('ceremony', { id, on: true });
        return true;
      },
      end(id) {
        if (this.id !== id) return;
        this.id = null;
        bus.emit('ceremony', { id, on: false });
      },
      get busy() {
        if (this.id && performance.now() > this.until) this.end(this.id);
        return !!this.id;
      },
    },
    /** rites/post.system.js: what the coyote brings. One thing at a time, letters before postcards. put() may be called again with the same id. */
    post: {
      waiting: 0, //                  how many he is holding
      put(/* { id, kind: 'letter' | 'postcard', title, open } */) {}, // open(): what happens when the visitor takes it, usually ctx.ui.open(...)
      take: soon, //                  the visitor takes the first one (the coyote was tapped, or the list was used)
      kept: [], //                    what lies in the mailbox: { id, kind, title, open }
    },
    /** rota.system.js: who is out tonight, chosen by the date: 'bears' 'hound' 'roper' 'train' 'coyotes' 'balloon'. ctx.rota.is('bears') */
    rota: {
      tonight: null,
      is(id) {
        return this.tonight === id;
      },
    },
    /** eggs/index.js. A module that owns a secret says how to force it: ctx.eggs.define('chinook', () => { ... }). ctx.discover(id) records it. */
    eggs: {
      catalog: CATALOG,
      force: new Map(),
      found: new Set(),
      define(id, force) {
        this.force.set(id, force);
      },
      has(id) {
        return this.found.has(id);
      },
      brand(/* id, canvasContext, size */) {}, // that secret's brand, burnt in and cold, on whatever lies there: size x size from 0, 0. Resolves when it is drawn
      own: null, // the visitor's own brand, { style, letter, reads }: who has found them all may choose one. brand('own', ...) draws it. event brand:own { reads }
      async trigger(id) {
        const f = this.force.get(id);
        if (!f) {
          console.warn(`[eggs] no trigger for "${id}"`);
          return;
        }
        await f(ctx);
      },
    },
    /** ui/walk/index.js: the guided walk. leg changes whenever it moves on or a hand takes the globe */
    walk: { playing: false, busy: false, leg: 0, stop: null, shows: () => false, offer: nothing },
    /** ui/index.js. See docs/ARCHITECTURE.md. */
    ui: {
      enter: soon,
      define: nothing,
      open: nothing,
      close: nothing,
      toggle: nothing,
      has: () => false,
      panel: null,
      tool: nothing,
      hide: nothing,
      refresh: soon,
      quiet: nothing,
      instead: nothing,
      stuck: nothing,
      icon: nothing,
      root: null,
      inset: { top: 0, right: 0, bottom: 0, left: 0 }, // inset: CSS pixels covered by paper
      announce(text) {
        bus.emit('announce', { text });
      },
    },
  };
}
