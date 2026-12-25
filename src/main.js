// Boot order:
//   0 the style sheet alone shows the globe on its desk (core/stand-in.css), long before anything can be drawn
//   1 the camera and the interface: the visitor is recognised or asked for a name, on that picture
//   2 meanwhile sky, glass and base are built and their programs compiled; then the real picture fades in, frosted
//   3 the world is built across frames, beside the compilers and then behind the frost, and everything in it is drawn once unseen
//   4 the frost melts
import './ui/style.css';
import './core/stand-in.css';
import { createContext, buildWorld, loadFonts, nextFrame } from './core/context.js';
import { systemLoaders, pieceLoaders, loadModules } from './world/index.js';
import { createStore } from './store/index.js';
import { createUI } from './ui/index.js';
import { flags } from './core/flags.js';
import { wall, wallHours } from './core/clock.js';
import { Works } from './core/works/index.js';

const FIRST = ['sky', 'glass', 'image', 'base'];

const idle = () =>
  new Promise((done) => {
    (window.requestIdleCallback || ((f) => setTimeout(f, 60)))(done, { timeout: 400 });
  });

/** Lay the painted globe exactly over the real one, wherever the camera waits: in a film, a still or a calm world it stands closer. */
function align({ engine }) {
  // seen from within there is nothing to lay it over
  if (engine.view.tier !== 'desk') {
    for (const name of ['--globe-r', '--globe-x', '--globe-y']) html.style.removeProperty(name);
    return;
  }
  const g = engine.glassRect(),
    k = engine.cssW / engine.W,
    r = (g.z * k) / 2.04;
  for (const [name, v] of [
    ['--globe-r', r],
    ['--globe-x', (g.x + g.z / 2) * k],
    ['--globe-y', engine.cssH - (g.y + g.w / 2) * k],
  ])
    html.style.setProperty(name, `${v.toFixed(2)}px`);
}

/** The light in which the painted globe stands: how high the sun is over Calgary, to a degree or so. The sky itself knows it better (core/astro.js),
 *  but it is not here yet. */
const paint = (ms) => {
  const day = (wall(ms) - Date.UTC(wall(ms).getUTCFullYear(), 0, 0)) / 864e5,
    tilt = -0.409 * Math.cos((day + 10) / 58.09),
    turn = ((wallHours(ms) - 13.6) * Math.PI) / 12, // at UTC-6 it is noon at 13:36
    height = 0.7776 * Math.sin(tilt) + 0.6288 * Math.cos(tilt) * Math.cos(turn);
  html.dataset.light = height > 0.09 ? 'day' : height > -0.072 ? 'dusk' : 'night';
};
/** The real picture fades in over the painted one, unless it has been lost again meanwhile. */
function appear({ engine }, then) {
  if (engine.lost) return;
  html.classList.add('lit');
  setTimeout(() => {
    if (!engine.lost) html.classList.add('settled');
    then?.();
  }, 1200); // see core/stand-in.css
}

async function boot(canvas) {
  paint(flags.time ?? Date.now());
  let ctx;
  try {
    ctx = createContext(canvas, { replace: true });
  } catch (e) {
    if (document.createElement('canvas').getContext('webgl2')) throw e;
    const { noWebGL } = await import('./ui/fallback.js');
    html.classList.add('plainly');
    noWebGL(document.getElementById('ui'));
    return;
  }
  const { engine } = ctx;
  engine.curtain = true;
  engine.gated = !flags.still;
  if (flags.debug || flags.still || import.meta.env.DEV) window.ctx = ctx;
  const meta = document.querySelector('meta[name=changeover]')?.content;
  if (meta && Number.isFinite(Date.parse(meta))) ctx.clock.changeover = Date.parse(meta);

  // What the first picture needs is loaded first: on a slow line the world and the fonts would only be in its way. And before all of it one short
  // question goes out, whether there is a server: behind the files it would wait so long that the answer came too late.
  const store = createStore(ctx),
    camera = loadModules(systemLoaders, ['camera']),
    first = loadModules(systemLoaders, FIRST),
    loaded = Promise.all([camera, first]);
  const fonts = loaded.then(() => loadFonts(ctx)),
    rest = loaded.then(() =>
      Promise.all([loadModules(systemLoaders, null, [...FIRST, 'camera']), loadModules(pieceLoaders, null, ['swatch', 'people'])]),
    );
  // the workshop reads the same files, so it opens when they are here
  rest.then(
    () => {
      if (window.Worker) ctx.works = new Works(ctx);
    },
    () => {},
  );

  // The camera needs no picture. Once it stands, the question of the gate can be written where the glass is, or will be.
  await buildWorld(ctx, { systems: await camera, pieces: [], partial: true });
  let turns = 0;
  const moved = ctx.bus.on('resize', () => {
    turns = 0;
  });
  engine.start(() => {
    if (engine.ticks && turns < 3) {
      turns++;
      align(ctx);
    }
  });
  const stage = first.then(async (systems) => {
    await buildWorld(ctx, { systems, pieces: [], partial: true });
    ctx.glass.frost = 1;
  });
  const picture = stage.then(async () => {
    await engine.warm('first'); // compile the programs of the first picture without waiting for any of them
    engine.curtain = false;
    ctx.opened = true;
    await engine.shown();
    appear(ctx, moved);
    await nextFrame();
    await nextFrame(); // the fade is on its way to the screen before anything more is asked of the graphics processor
  });
  ctx.store = await store;
  createUI(ctx); // fills in ctx.ui
  clouded(ctx);
  // While a visitor thinks about their name the world is built, and everything in sight drawn once, unseen. That begins when the snow stands, which draws
  // while it is being built: its programs would be compiled after all the others, and the page would stand still until then.
  let warming = false;
  const warm = () => {
    if (!warming) {
      warming = true;
      engine.warm('seen').finally(() => {
        warming = false;
      });
    }
  };
  const world = Promise.all([rest, stage]).then(([[systems, pieces]]) =>
    buildWorld(ctx, {
      systems,
      pieces,
      after: picture,
      onProgress: (p, id, draws) => {
        if (!draws) warm();
        ctx.bus.emit('progress', p);
      },
    }),
  );
  // The finest details are made behind the frost. (A processor that also has to draw makes them later: first the door opens.)
  const open = new Promise((r) => ctx.bus.once('entered', r)),
    fine = (engine.software ? open : world).then(() => finest(ctx));
  fine.catch((e) => console.error('[finest]', e));

  // Resolves once we know whose globe this is: a returning visitor, ?guest=, a share link, or a name typed at the gate.
  const { visitor, owner } = await ctx.ui.enter();
  ctx.visitor = visitor;
  if (ctx.memory.belongs(visitor.id)) ctx.bus.emit('memory:cleared'); // somebody else than last time
  const rare = await ctx.ink.loadGlyphs(owner.firstName); // characters our own font files lack
  ctx.setOwner(owner);
  if (owner.mine) ctx.visits = ctx.memory.visit(ctx.clock); // { count, streak, days, firstToday }
  await Promise.all([world, fonts]);
  if (rare) ctx.ink.paintAll();
  await engine.warm('seen');
  await ctx.ink.settle(nextFrame); // no sign is blank when the frost melts, however few pictures a second there are
  engine.hold = true;
  ctx.bus.emit('ready'); // nothing else happens on this thread while the frost melts
  await ctx.glass.melt(ctx.calm ? 1.2 : engine.software ? 1.8 : 3.2);
  engine.hold = false;
  ctx.clock.start();
  ctx.entered = true;
  ctx.bus.emit('entered', { visitor, owner });
  days(ctx);
  await fine; // what is still missing of the finest details arrives in idle time, nearest things first
  ctx.detailed = true;
  ctx.bus.emit('detailed');
  // What is still hidden is made and prepared long before it shows itself. A system that builds something late offers `ahead()`.
  // Where a processor does the drawing, every such preparation stops the picture for a moment: there it waits until nothing is going on.
  let used = 0;
  for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input'])
    addEventListener(e, () => (used = performance.now()), { capture: true, passive: true });
  const watched = () => performance.now() - used < 4000 || ctx.rig.idle < 4 || staged(ctx),
    later = Object.entries(ctx.systems).filter(([, s]) => s.ahead);
  for (const [id, s] of later) {
    do await idle();
    while (engine.software && watched());
    try {
      await s.ahead();
    } catch (e) {
      console.error(`[ahead] "${id}"`, e);
    }
  }
  const ready = async () => {
    await engine.warm('seen', watched);
    await engine.warm('all', watched);
  };
  ctx.bus.on('context:shown', ready);
  await ready(); // a lost graphics context has forgotten every program
}

/** The graphics processor may drop everything it holds: a phone does that to a page it has put aside. Until all is made again, the painted globe
 *  of the opening stands where the real one was, and the real one fades in over it as it did then. */
function clouded(ctx) {
  const { engine, bus } = ctx;
  let timer = 0,
    turn = 0;
  bus.on('context:lost', () => {
    turn++;
    paint(+ctx.clock.sceneDate());
    align(ctx);
    html.classList.remove('lit', 'settled');
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (engine.lost) ctx.ui.stuck();
    }, 9000); // some browsers never give it back
  });
  bus.on('context:restored', async () => {
    clearTimeout(timer);
    ctx.ui.stuck(false);
    if (!ctx.opened) return;
    const mine = ++turn; // before the first picture the opening goes its own way
    engine.curtain = true;
    await engine.warm('seen');
    await ctx.ink.settle(nextFrame);
    if (mine !== turn) return;
    engine.curtain = false;
    await engine.shown();
    if (mine !== turn) return;
    appear(ctx);
    bus.emit('context:shown');
  });
}

/** A page may stay open for days. The first quiet second of a new one is announced to everybody who has something to change: the weather, where the
 *  magpie sits, a crack in the glass. And whoever then touches the globe has come back, so that no day is missing from the row. */
function days(ctx) {
  const { clock, bus } = ctx,
    back = () => {
      if (ctx.owner?.mine !== false) {
        ctx.visits = ctx.memory.visit(clock);
        bus.emit('visits', ctx.visits);
      }
    };
  let day = clock.dayKey();
  setInterval(() => {
    const now = clock.dayKey();
    if (now === day || ctx.ceremony?.busy) return;
    day = now;
    removeEventListener('pointerdown', back);
    addEventListener('pointerdown', back, { once: true });
    bus.emit('day', { key: now });
  }, 1000);
}

/** The finest detail of everything: from the workshop, and what it cannot make on the page. That holds the page up for a moment each time,
 *  so it waits until nobody is turning the globe; but not for ever. */
async function finest(ctx) {
  await ctx.works?.finest();
  ctx.works?.close();
  while (ctx.engine.meanwhile?.()) {
    const t = performance.now();
    do await idle();
    while (ctx.engine.hold || (ctx.engine.software && staged(ctx)) || (ctx.rig.idle < 1 && performance.now() - t < 8000));
  }
}
/** A ceremony, or a flight of the camera: something is being shown. */
const staged = (ctx) => !!(ctx.ceremony?.busy || ctx.rig.busy);

const html = document.documentElement,
  canvas = document.getElementById('globe');
// the workshop loads this file too (works/worker.js), and there nothing starts
if (canvas)
  boot(canvas).catch((e) => {
    console.error(e);
    html.classList.add('failed');
  });
