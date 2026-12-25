# Architecture

How the globe is put together, and the agreements modules rely on. The source files named here carry the details in their header comments.

## What it is

A snow globe with Calgary in it. The Saddledome stands in the middle, the Rockies are the backdrop, and around the Dome lie the Stampede grounds (left), the winter of 1988 (right), downtown and the Tower (behind), and the place where the Elbow meets the Bow (in front). A visitor gives a first name, looks around, and votes on what the Dome should be next. Every vote lights one more lamp on its rim. At New Year one name comes out of the hat, and that person gets a snow globe made only for them. Whoever comes back finds something new: a postcard, a fortune, a gift, somebody else out tonight.

## Folders

```
index.html            page shell          harness.html + src/harness.js   viewer for single modules (development only)
src/main.js           boot order          src/core/      engine, materials, kit, camera, input, clock, site plan: shared by everything
src/world/globe/      glass, base, room   src/world/sky/      sky, light, weather
src/world/seasons/    what changes with the time of year
src/world/land/       terrain, Rockies, ground, rivers        src/world/snow/     flakes, snow map, shake
src/world/dome/       the Saddledome: building, seats, roof, and uses/, what it can become
src/world/plaza/      the hat, the marquee, the mailbox       src/world/city/     downtown, Tower, CTrain, Peace Bridge, street lamps, fireworks
src/world/stampede/   wheel, midway, rodeo, wagons, camp      src/world/games/    Olympic Plaza, the bears, ski jump, sled
src/world/people/     people of every kind                    src/world/creatures/  animals          src/world/nature/   trees, vapour
src/eggs/             secrets             src/audio/     synthesized sound     src/ui/        interface
src/rites/            the vote, the New Year draw, letters, postcards, voices       src/store/     ApiStore, LocalStore       src/share/   link, card, film
shared/               the vote's rules, names, care: used by browser and server
server/               API and CSV files   test/          npm test              tools/         screenshots, link preview, checks
```

The source is formatted with Prettier (settings in `.prettierrc.json`; `npx prettier@3 --write .`). It is not a dependency.

## Modules

Files are found by name, so adding one never means editing a list.

**`*.system.js`** exports `{ id, order, init(ctx) }`. `init` may be async and may return `{ update(dt, t), prepass(dt, t), dispose() }`. Lower `order` starts first: glass 5, base 6, sky 10, rockies 15, ground 20, snow 30, everything else 40 to 60.

**`*.piece.js`** exports one piece or an array of pieces. A piece stands at an anchor of `src/core/layout.js` and is written in its own space: origin on the ground, +y up, +z its front.

```js
export default {
  id: 'hat', anchor: 'hat',          // a name in ANCHORS, or { x, z, h, y? }
  lod: [2.6, 11],                    // camera distance to the piece's surface: nearer than 2.6 detail 2, nearer than 11 detail 1, else detail 0
  static(k, ctx, h) {                // runs once per detail level (k.d = 2 macro, 1 diorama, 0 desk). No moving parts, no randomness except k.rng
    k.box(.6, .3, .4, { kind: 'wood', color: 'board', base: true, bevel: .02 });
    if (k.d === 2) { /* what only a nose at the glass will see */ }
  },
  setup(ctx, h) {                    // once: moving parts, touchables, lamps, solids
    h.solid({ type: 'box', size: [.6, .4, .4] });
    h.gap({ at: [0, .2, .3], size: [.4, .3, .1] });   // whatever hangs in here does not stop the camera: a fringe over a counter
    const brim = h.mesh('brim', (k) => { ... }, { at: [.1, .34, 0] });
    h.touch({ id: 'hat', name: 'The great white hat', meaning: 'Your vote goes in here', at: [0, .35, 0], r: .5, order: 2, focus: { dist: 2.4, el: .3 }, act() { ... } });
    return { update(dt, t) { ... } };
  },
};
```

A system may also carry `draws: true` (it draws while it is being built, so it waits for the first picture) and offer `ahead()` on what `init` returns: something late or rare that should be built in idle time, long before it shows itself.

Static geometry is baked into world space and drawn as one mesh per piece. All of it is also drawn, through one merged proxy, into the picture from above that says where snow settles and where the camera must not go; and `casters.js` makes it throw shadows, coarse when the shadow map covers much land, detail 1 when it covers a few steps. Nothing needs to be registered for either.

**`ctx`** is the one object every module receives. Its services are declared, with signatures, in `src/core/services.js`: that file is the contract between modules. Owners fill them in with `extend(ctx.name, {...})`; callers call them at the moment of use and never keep a copy. A service whose owner has not loaded does nothing and answers sensibly, so no caller has to ask whether it is there.

## World

Units: glass radius 10. A grown person is 0.42 tall, the Dome 8.3 across, the Tower 5.0 tall, the highest peak 5.2 above the ground. World axes: +y up, **+z north-east** (toward the default camera), **-z south-west** (behind the Dome, where the sun goes down in winter), **+x north-west** (the right of the picture), **-x south-east** (its left). Heading 0 faces +z and grows counter-clockwise seen from above, so `rotation.y = heading`.

`src/core/layout.js` is the map: every anchor, the rivers, the paved walk, the race road, the track, the lamps, the trees, the peaks. What stands somewhere takes its place from there.

The globe never moves. The camera orbits it, and `ctx.roomFrame` (desk, window, lamp) follows the camera's azimuth, which reads as the globe turning on the desk. A shake or tip is `ctx.wobble`, applied by the camera rig as an inverse tilt; the base and the glass sit in the room scene root and stay put. `ctx.gravity` is the unit vector that points down inside the globe at this moment.

`ctx.terrain.heightAt(x, z)`, `.normalAt`, `.clear(x, z)` describe the land. `ctx.topdown.heightAt(x, z)` gives the highest solid thing there, roofs included. `ctx.colliders` holds simple solids for the camera and for walking animals.

## Modelling

`Kit` (`kit.js`) builds geometry in code and merges it as it goes: `box`, `cyl`, `lathe`, `tube`, `rope`, `sheet`, `quad`, `extrude`, `ball`, nested frames with `at`, `mirror`. `Clay` (`clay.js`) is for organic forms: volumes that melt into each other, meshed with surface nets, with colours, fur direction and skin weights worked out from the volumes. `makeRig` (`rig.js`) turns a Kit into an animated creature with its own bones, one draw call each. Macro geometry (detail 2) is made in the workshop, see Start: a model made there is listed in a `*.models.js` or `*.recipes.js` file next to its source.

`sheet(fn(u, v))` shows its front where u runs right and v runs up. A wall seen from outside, going round: `a = u * TAU`, `[sin a * r, y, cos a * r]`. A roof seen from above with v outward: `a = -u * TAU`.

### People (`src/world/people/`)

Everybody in the globe comes from here, so that the crowd looks like one city: every shade of skin, every age, and hats for the weather. `looks.js` says what they wear, `moves.js` how they move, `people.js` draws one, `folk.js` lets them walk about.

```js
person(k, { at, h, seed: 7, as: 'western', move: 'wave', t: .3, ...look })        // one who stands still, into any Kit
const crowd = new Folk(ctx, { name: 'skaters', centre, radius, people: [{ seed: 1, as: 'skater' }, ...] });      // many who move, one draw call
crowd.put(i, { x, y, z, h, lean, move: 'skate', t }); crowd.update();              // every frame
const one = puppet(ctx, { name: 'roper', seed: 4, as: 'western' });                // one with the finest detail: one.root, one.act('lasso', t), one.update(ctx.camera)
// as: winter western fan skater player chef band crew plain      moves: stand walk run skate glide wave cheer clap dance sit ride push sing strum lift work lasso
```

`node tools/shot.mjs --pieces people --systems sky,ground --views "t=0/-2.85/4.6 el=10 d=3 fov=40 hour=11"` shows all of them.

## Start

`index.html` paints a globe with gradients (`src/core/stand-in.css`), so there is something to look at with the first paint, and the question of the gate is asked within a couple of seconds. `src/main.js` then brings in the real one: camera, glass, base and room first; the world is built across frames (`src/world/index.js`, at most 12 ms at a time) while the visitor thinks about their name; the frost melts when everything in sight has been drawn once.

- **Shaders** (`src/core/works/programs.js`, `rehearsal.js`): the drivers compile beside the page, nobody asks a program whether it is ready before it is, and everything is drawn once, unseen, before it can be seen. `engine.warm('first' | 'seen' | 'all', pause)` does that a few meshes at a time; where a processor does the drawing, the programs of the next few are linked while those of the last few are drawn.
- **Geometry** (`src/core/works/`): one to three web workers build the finest detail of every piece, tree and animal from the same source files, number for number what the page would have built. The page takes in one per frame. Where there are no workers it builds them itself in idle time (`engine.meanwhile()`). `ctx.detailed` and the event `detailed` say that all of it has arrived.
- **Budget** (`src/core/stage.js`, `quality.s.triangles`): 800,000 triangles a frame at `high`, 440,000 at `medium`, 335,000 at `low`, over all passes, and a reserve of 12 percent for what one has come to see. The piece the visitor flies to has its finest detail before the camera arrives; the others get what distance and the lens let one see (`src/core/sight.js`), the nearest and sharpest first, and what is left over goes to sharp ones a little farther away. All of it is settled underway, so nothing changes before the eyes of somebody who has arrived.
- **Only what is in the picture**: the land is a mesh of its own making (`src/core/heightfield.js`), fine where feet and buildings are; the mountains are cut into sectors (`src/core/sectors.js`), land, paving and the shadows of woods into squares (`src/core/mosaic.js`), long pieces into slices (`src/core/slices.js`). Swarms put those in the picture at the head of their list (`front()` in `src/core/sight.js`). A shadow is only drawn if it can fall into the picture (`shades()` there). Each hooks into `onBeforeRender` and puts everything back afterwards, so any other camera still gets the whole.

## Materials

`makeMaterial` (`material.js`) patches `MeshStandardMaterial`. Every material made with it takes settled snow on upward faces that see the sky, lamplight, moving glows, contact occlusion, water haze, hover shimmer and glints without asking. Things built with `Kit` share **one** material: choose a substance per primitive with `kind` and a palette colour with `color`. three makes three programs of it: for what stands still, for what moves (skinned) and for what is there many times over (instanced). The last two know only the substances in `MOVING` and `MANY` (`material.js`); add a kind there before you use it on something that moves.

Relief: put coarse relief in `s.height`; put fine relief in `s.dq` (slope in object space) or `s.dg` (slope in grain space), using `vnoised`, so close-ups stay smooth. Fade any detail with `lodf(size)` before it aliases.

Writing: `ctx.ink.region(id, w, h, painter)` reserves a rectangle of the shared atlas, and `ink: region` on a primitive puts it there, painted or `engrave`d. Repaint with `ctx.ink.paint(id)`. Anything a visitor typed goes through `fitText` or `wrapText`, and through `ctx.ink.loadGlyphs(text)` before painting. The atlas has 2048 x 2560 pixels for the whole world, and each set inside the Dome has one of its own: a plaque gets 1024 x 256, a sign 256 x 256 or so. Faces (`src/core/ink.js`, `src/core/fonts.js`): `SHOW` for signs and titles, `READ` for print, `HAND` for handwriting; in the page `var(--show)`, `var(--read)`, `var(--hand)`.

A surface that `Kit` cannot make gets its own material from `kitMaterial(ctx.u, params, kinds)`. `kinds` names the substances it really uses; the others are left out of its program, which then compiles in a fraction of the time. Trees split themselves further with `treeMaterial(ctx, part)` (`nature/lib/substance.js`), creatures with `puppetSkin(ctx, looks, { wears })` (`creatures/lib/skin.js`), where `wears` lists what a creature is made of; the things on the desk with `madeOf(material, ...meshes)` (`globe/base/stuff.js`).

Inside a loop, sample with `textureLod(t, uv, 0.)`: compilers on Windows unroll a loop that asks for the automatic level of detail, or give it an undefined one.

Colours come from `src/core/palette.js`.

## Light

One directional light: the sun by day, the moon by night (`u.uSunDir`, `u.uSunColor`). The sky fills in through an environment map. Lamps and windows are substances (`window`, `tower`, `neon`, `tent`, `flame`) that light up with `u.uLamp`; the light they throw on their surroundings is painted into a plan with `h.lamp({ at, color, power, radius })`. Four moving glows are available from `ctx.lights.glow()`. Nothing else may add lights to the interior scene.

## The picture

`engine.js` draws a frame in this order: updates, prepasses (snow, river reflection, ink, lamp plan), shadow map (cached, renewed when the light or the view moves), the world under the glass into an HDR picture with depth, the room with the glass that bends that picture, and `post.js`: depth of field once for whatever the camera sees, bloom, ripple, jewel, filmic curve, vignette, paper grain.

The picture under the glass normally covers the window. When someone looks at the base from near by, the glass has to show things that lie beyond the window's edge; `framing.js` then frames that picture around exactly what the glass will ask for (`Lens.reach`).

| Name | What it is |
|---|---|
| `ctx.engine.stats.passes.{shadow, interior, room, post}`, `.prepasses[]` | `{ calls, triangles, last, lastTriangles }`; `ctx.engine.times` holds the last 120 frame intervals |
| `ctx.engine.warm(what, pause)` | compiles programs and uploads meshes before they are needed, a few at a time and without waiting for a compiler: `'first'` the room, `'seen'` what is visible, `'all'` also what is hidden |
| `ctx.engine.meanwhile()` | builds one more finest detail on the page, for what the workshop could not make; false when none is left |
| `ctx.engine.tick(dt, out, gated)`, `.alone(draw)`, `.quiet()`, `.shown()` | one frame by hand; a drawing that nothing else may disturb; promises: no compiler at work, the first picture on the screen |
| `ctx.engine.curtain`, `.gated`, `.hold`, `.busy` | the real picture is not shown yet; only what is ready is drawn; nothing is built just now; something is |
| `ctx.engine.capture(w, h, { before(camera), after(camera), supersample })` | a still of any size, as a canvas |
| `ctx.engine.surfaceAt(u, v)` | the point seen there. Reads the GPU: on taps only |
| `ctx.engine.software` | the browser draws without a GPU |
| `ctx.engine.post.look` | what sky, weather and secrets may change: `exposure`, `saturation`, `tint`, `vignette`, `bloom`, `aperture`, `roomAperture`, `tiltShift`, `flare { x, y, amount, color }`, `ripple { x, y, amount }`, `fade` |
| `ctx.quality` | `tier`, `step`, `s` (settings), `limit`, `paused`, `set(tier)`. It measures the frame time and gives up flakes, then shadows, effects and resolution, in small steps, and takes them back when there is room. Where all six steps still leave fewer than thirty frames a second it goes on in the tier below. The next visit begins one step above where the last one came to rest |
| `ctx.debug` | only with `?debug=1`: `wireframe(on)`, `draw()`, `close()`; key W |

`node tools/perf.mjs` counts calls and triangles per view, looks for growth, a lost context and a hidden tab, and fails when a budget is broken.

## Layers

| Layer | Meaning |
|---|---|
| `MAIN` 0 | drawn by the camera |
| `REFLECT` 1 | also drawn, mirrored, in the river: the sky, a light twin of the mountains and of the Dome, the moon, the Tower's detail 0 |
| `SOLID` 2 | drawn once from above into the top-down plan |
| `SHADOW` 3 | casts shadows (with `castShadow`). Nothing else does |

## Motion

Wind and shaking reach geometry through the `wind` and `jingle` weights of `Kit` primitives, so hanging things need no code. Animated objects read `ctx.wind.at(x, y, z)`. No visible loop is shorter than 60 seconds: combine incommensurate periods or noise. `ctx.calm` is true for visitors who prefer reduced motion: slow down, do not shake the camera, never flash. Nothing flashes faster than three times a second, ever.

Randomness: geometry uses `rng(name)` and `k.rng` (the same on every visit). Things that change by day use `ctx.clock.daily(name)`, which `?seed=` pins. `Math.random()` is only for effects nobody will compare.

Time: `ctx.clock.now()`, never `Date.now()`. The globe keeps **Calgary time**, wherever the visitor sits: `wallHours()` and `wall()` in `src/core/clock.js` give the hour and the date there, and nothing asks the browser for its own. Alberta stays on summer time all year (UTC-6), so the New Year begins at `2027-01-01T00:00:00-06:00` (`shared/config.js`). With `?time=` the clock stands still until `ctx.clock.start()`, which `main.js` calls when the globe opens. A device whose clock is wrong by less than a day is put right by the server's `Date` header (`ctx.clock.agree`), so that the year turns for everybody at once. `ctx.clock.sceneDate()` and `.hours()` for light; `ctx.clock.turned` and `.msToChangeover()` for the calendar.

## The Saddledome (`ctx.dome`)

`src/world/dome/shape.js` has the inside in numbers: floor, rink, rows, stairs, gate, the board over the middle. `dome.piece.js` and `dome.system.js` are the building: wall, ring beam with its lamps, concourse, seats and their crowd, the board, and the roof. **The roof never comes off.** It clears like a frosted window, the cable net stays, and one looks in. `uses.system.js` and `uses/` are what stands on the floor: the ice at rest, and one small world for every choice on the ballot (`shared/uses.js`).

```js
await ctx.dome.clear(1, 2.5);                 // the roof clears (0: it frosts over again)          .clearness
await ctx.dome.show('music', { seconds: 60 })  // it clears, and the Dome becomes that; resolves when it stands. { idea } is written on the board for 'own'. quick: for somebody who leafs through the choices
await ctx.dome.rest();                        // back to what stands there by itself: ctx.dome.home, the ice, or the visitor's own choice once they have voted
ctx.dome.use                                  // what stands there now
ctx.dome.house(.2, 1.5)                       // the light over seats and floor; null: as the hour has it
ctx.dome.board(['GOAL!'], 6)                  // up to three short lines on the board over the middle
ctx.dome.crowd.fill(.8, 3)  .cheer(1)  .wave()     ctx.dome.horn()
ctx.dome.setLamps(count, { mine, gold })      // one lamp for every vote. mine: the ballot number of the visitor, whose lamp is a little warmer.
                                              // gold: so many places on the ring are golden; in the last hour of the year the ring fills up
await ctx.dome.light({ number, name })        // a new one comes on
ctx.dome.lampAt(number)                       // where it is
```

Inside the Dome neither sun nor sky shines (`inHall` in `core/material.js`): what one sees by is the house light, `ctx.dome.house()`. `harness.html?use=music` puts a set on the floor for looking at it.

The lamp of ballot `n` is number `(n - 1) % RIM_LAMPS`. When all of them burn, further votes make them brighter.

## The plaza

`ctx.hat.drop({ from, use, name })` a ticket stub falls into the great white hat; `tip()` it greets; `stir(seconds)` and `toss({ name })` are for the draw. Touching it says `hat` on the bus, and the ballot opens. `ctx.marquee.say(lines, seconds)` writes on the sign; by itself it counts the days. The mailbox on the front bank says `mailbox` when touched: letters and postcards are kept there. What the coyote brings goes through `ctx.post.put({ id, kind, title, open })`: it carries one thing at a time, letters before postcards, and what has been read lies in the mailbox (`ctx.post.kept`).

## Downtown

`src/world/city/downtown/towers.js` builds the towers one by one, so that each can be told from the others by its shape: Eighth Avenue Place, Bankers Hall with a golden and a silver hat, Stephen Avenue Place, Brookfield Place, Telus Sky, Suncor Energy Centre and The Bow, and between them the lower blocks (`blocks.js`). They stand in the order one sees them in from the Dome, 0.019 units to a metre, and about a third slimmer than they are, so that the mountains show between them. The Calgary Tower is a piece of its own (`tower.piece.js`): `ctx.tower.flame(true, seconds)` lights it.

Their walls are three substances of `core/material.js`: `tower` for walls of glass, `facade` for walls with windows in them (`metal` 0 single ones, 0.3 wide panes in a thin grid, 1 long rows), `flood` for what is lit from below after dark.

## Events (`ctx.bus`)

| Event | Payload | Meaning |
|---|---|---|
| `progress`, `world:built` | 0..1, - | the world is being built; it stands |
| `owner` | `{ firstName, since, mine, shareId, brandCount }` | whose globe this is. Everything that shows a name repaints |
| `ready`, `entered` | -, `{ visitor, owner }` | everything is painted; the frost has melted |
| `detailed` | - | macro geometry is complete |
| `quality` | `{ tier, step, settings }` | the governor changed something |
| `resize`, `context:lost`, `context:restored`, `context:shown` | | `restored`: everything has to be made again; `shown`: the picture is back. Meanwhile the painted globe of the opening is on the page (`main.js`) |
| `calm`, `photo`, `sound` | `{ on }`, `{ on }`, `{ muted }` | modes |
| `tier` | `{ tier, from }` | zoom tier: `desk`, `diorama`, `macro` |
| `crossing` | `{ inside }` | the camera passed through the glass |
| `tap`, `doubletap` | `{ u, v, x, y, ray, hit, touch, place }` | u, v on screen 0..1 (y up); x, y CSS pixels; `hit` world point or null; `touch` the touchable or null; `place`: `in` the globe, on its `base`, in the `room` |
| `hold:start`, `hold:move`, `hold:end` | the same | press and hold. A touchable with `pull: true` is taken hold of by any drag that begins on it, from less than 3.2 away: a lever, a sled, a patch of thin ice |
| `touch` | `{ id, how, target }` | a touchable was used (tap, key, list) |
| `touchables` | - | the list changed |
| `shake`, `shake:settled` | `{ strength, how }`, - | how: `key`, `flick`, `device`, `button`, `egg` |
| `say`, `announce` | `{ text, who, kind, seconds, fresh }`, `{ text }` | a line on the edge (dropped if it has waited longer than `fresh` seconds); screen reader only |
| `egg:found`, `egg:new` | `{ id }`, `{ id, count, total }` | asked for by `ctx.discover`; recorded for the first time |
| `hat`, `fortune`, `mailbox` | - | the hat, the fortune-teller's cabinet, the mailbox has been touched |
| `vote:saved` | `{ ballot, first }` | the store has taken the ballot. first: false when somebody changed their vote |
| `vote:dropped`, `vote:shown` | `{ ballot, first }` | the stub has fallen into the hat; the Dome has shown what was voted for, and the lamp burns |
| `dome:use` | `{ use, by }` | something else stands on the floor. by: `vote`, `choice`, `touch`, `egg`, `rest` |
| `outcome` | `{ outcome }` | after New Year: the result and the draw have arrived or changed (`store.me().outcome`) |
| `letter` | `{ waiting }` | how many letters the coyote is holding |
| `postcard` | `{ id, fresh }` | today's postcard has been read |
| `ceremony` | `{ id, on }` | something has the stage to itself, or gives it back (`ctx.ceremony`) |
| `gift` | `{ name }` | a globe was shaken for a friend |
| `weather`, `season` | `{ kind }`, `ctx.season` | they have changed |
| `race`, `train` | `{ on }`, `{ at }` | the wagons are running; the CTrain: `station`, `away` |
| `memory:cleared` | - | the page belongs to somebody else than it seemed at first |
| `changeover`, `changeover:stroke`, `changeover:done` | `{ live, rehearsal }` | the last seconds begin; the year turns; the show has ended |
| `word` | `{ id }` | somebody has typed a word the globe knows (`src/rites/words/lexicon.js`) |
| `day` | `{ key }` | the date in Calgary changed while the page was open (told after a ceremony, never during one) |
| `visits` | `{ count, streak, days, firstToday }` | how often this visitor has come |
| `rota`, `rota:out` | `{ id, night }`, `{ id, out }` | who has this night; it is dark enough, or light again |
| `rewards` | `{ list, fresh }` | gifts for days in a row |
| `panel`, `panel:defined`, `panel:size`, `tools` | `{ id, open }`, `{ id }`, -, - | an interface panel opened, closed, was offered, changed size; the toolbar changed |

## Camera (`ctx.rig`)

One continuous zoom from the desk (62 units away) to the grain of a plank (0.25). A distance field of land and buildings, worked out in a worker, keeps the lens out of everything; flights go round what stands in the way, and the glass is crossed only on purpose.

```js
ctx.rig.state                                        // az, el, dist, tier, fov: read only
await ctx.rig.flyTo({ at, dist, az, el, seconds, fov, r })   ctx.rig.home()   ctx.rig.stop()   // r: half the size of something alive at that place, which the eye is then set on
await ctx.rig.focusOn(touchable | id, { cut })   ctx.rig.back()    // to its best view, following it if it walks; cut: without a flight; and back to where the visitor was
                                                     // a touchable names that view with `focus: { dist, az, el, clear, aim, front }`, or a function that returns one: aim is another point to look at than the one touched, front how far before its middle the face lies on which the lens is set
await ctx.rig.play([{ at, dist, az, el, seconds, hold, fov, on }])   ctx.rig.tour()   // a scripted path; the 60 second film of ?tour=1
ctx.rig.project(at)   ctx.rig.distanceTo(at)   ctx.rig.sees(at, near)                 // CSS pixels with refraction; how far; whether anything stands between
ctx.rig.plain(at, r)                                 // could the visitor make out a thing of this radius there: in the picture, nothing and no paper before it, sharp and large enough? Secrets ask this before they count as found
ctx.rig.frame({ top, right, bottom, left } | null)   // keep the picture clear of paper that covers an edge
ctx.rig.highlight(id | null)                         // keyboard focus: shimmer it, and turn until it can be seen
ctx.rig.tilt(true)                                   // device tilt; only ever called from a tap, because the phone may ask
ctx.rig.idle                                         // seconds since the visitor last did anything
const mine = ctx.rig.taken; ... await ctx.rig.homeIf(mine)   // home again, unless a hand or another flight has taken the camera meanwhile
ctx.colliders.add({ ..., moves: true })   ctx.rig.field.build()   // things that walk; and measure the space again after building something late
```

## Sky and weather (`ctx.sky`, `ctx.weather`)

`ctx.sky.shift(hour | null, seconds)` moves the light to another hour and back without touching the clock, for secrets that bring their own light; `shifted`, `dark`, `moonlight`, `night` say how it stands now. What else the sky can do is said in the files under `src/world/sky/`. `ctx.weather.kind` is the day's own (`calm`, `flurry`, `clear`, `mist`, `chinook`), `set(kind, seconds)` changes it, and `mix { mist, gloom, crisp, ... }` is how much of each there is at the moment: mist lifts in the course of the morning, so ask the mix, not the kind.

`ctx.season` is what the year brings after New Year: `{ id, name, meaning, seen }`, with an empty `id` between the seasons; the bus says `season` when it changes. The corner note, the tab's title and the description of the scene read it.

## Snow (`ctx.snow`)

`stamp({ x, z, r, depth, h, shape })` and `stampCanvas(canvas, { x, z, w, h, heading, depth })` press prints and writing into one height picture that new snow slowly fills; `smooth()` fills it at once. `burst` `whirl` `flash` `gold` `blizzard` move, light and gild the flakes. `count` is the number in use, `landed` the share at rest after a shake, `funnel` the place of a whirlwind for whoever rides it.

## Secrets

A module that owns a secret calls `ctx.discover(id)` when a visitor finds it, and `ctx.eggs.define(id, force)` to say how `?egg=<id>` brings it about. Titles, riddles, stories and how each brand is read are in `src/eggs/catalog.js` (`ctx.eggs.catalog`). `ctx.eggs.brand(id, canvasContext, size)` draws a brand.

The ids, what brings each one about, and the calls, events and sounds that serve a single secret are in `docs/SECRETS.md`: spoilers live only there.

## Sounds (`ctx.audio`)

`play(name, { at, gain, rate, delay, caption })` and `loop(name, { at, gain, rate })`. Every sound has a default caption. Names, loudness and captions are in `src/audio/table.js`; the sounds are cooked in a worker from the recipes in `src/audio/recipes/`, and where a browser has no module workers the page cooks them itself, in idle time. `prepare(...names)` has long or rare sounds made ahead of time. `phrase()` in `src/audio/tune.js` gives the melody of the music box as notes. A name nobody has made yet is silent.

Loops: `wind` `snow` `river` `steam` `fire` `chinook` `crowd.murmur` `calliope` `griddle` `rink` `gallop` `wagon` `city`.
Voices and hands: `crowd.cheer` `crowd.wave` `applause` `clap` `whoop`.
Dome: `goal.horn` `organ` `puck.hit` `puck.post` `skate` `skate.stop` `house.on` `guitar` `choir` `drums` `bounce`.
Hat and paper: `ticket.tear` `ticket.drop` `hat.tip` `paper` `paper.fold` `page` `pen` `brush` `swish` `stamp` `brand` (hot iron on leather) `chime` `spark` `pop`.
Stampede: `klaxon` `chute` `bull.snort` `rope` `flapjack` `wheel.creak` `midway.bell` `coin.toss` `coin.land` `fortune.wake` `card`.
1988: `sled` `sled.tip` `ski` `ski.land` `torch`.
City: `train.bell` `train.pass` `train.far` `train.doors` `flame` `lift` `firework.launch` `firework.burst` `firework.crackle`.
Animals: `coyote.yip` `coyote.howl` `magpie` `horse.nicker` `horse.hoof` `hawk.cry` `owl.hoot` `hound.bark` `hound.pant` `rabbit.thump` `splash` `rumble`.
World: `step.snow` `ice.crack` `ice.knock` `ice.sing` `drop` `gust` `whoosh` `breath` `glass.tap` `glass.crack` `glass.mend` `creak` `key.wind` `snow.slide` `wood.knock` `bell.small` `bell.sleigh` `aurora`.
Music box: `musicbox.tune` `musicbox.note` `musicbox.phrase`, and `musicbox.auld`.

## Interface (`ctx.ui`)

The interface sits at the edges; the middle of the glass stays clear. Panels are paper slips that slide in from an edge (the bottom on phones, the side on wide screens) and never cover the globe's centre.

```js
ctx.ui.define('fortune', { title: 'Your fortune', tall, focus, className, build(el, data, api) { ... }, onClose() {} });   // build fills an empty element
//   api: { id, el, body, close(), title(text), rebuild(data), fit() }
ctx.ui.open('fortune', data);  ctx.ui.toggle(id, data);  ctx.ui.close(id?);  ctx.ui.has(id);  ctx.ui.panel;   // panel: id of the open one or null. open() before define() waits for it
ctx.ui.tool({ id, label, icon, order, act | panel, hint, state(), when() });                       // a button on the edge toolbar; the same id again changes it. Icons: src/ui/icons.js
ctx.ui.hide(true);                                                                                // photo mode, tour, card
ctx.ui.instead(el | null);                                                                        // another strip stands in the place of the toolbar
await ctx.ui.refresh();                                                                           // asks the store again: updates ctx.me, emits `outcome`
ctx.ui.quiet();                                                                                   // takes the spoken line and those waiting off the screen, before something the visitor is to read
ctx.ui.announce(text);  ctx.ui.icon(name, size);  ctx.ui.root;  ctx.ui.inset;                     // inset: CSS pixels covered by paper { top, right, bottom, left }
```

`ctx.ui.stuck(true)` leaves a strip with a way out on the page when the picture does not come back. `src/ui/back.js` gives the back gesture of a phone something to close (`CloseWatcher`, where the browser has it).

The slips `year`, `settings`, `more`, `scene`, `about`, `touch` and `check` (the hat check) belong to the shell. `vote`, `fortune`, `letter`, `results`, `book` and `share` are defined by their own parts, and their buttons appear with them. Whatever a visitor opens later lives in `src/ui/<part>/index.js`, `src/eggs/index.js` or `src/share/index.js` and exports `install<Something>(ctx)`, which the interface calls once after `entered`. Helpers: `h s bdi` in `src/ui/dom.js`, the branding iron in `src/ui/book/burn.js`. Tokens, type and controls: the head of `src/ui/style.css`.

`ctx.memory` keeps small facts in this browser: `get(key, fallback)`, `set`, `add`, `once`, `remove`. Sound, captions, calm mode and quality belong to the device; everything else to the visitor, under their id, and moves in with them when they get a globe. Under `?time=` it writes into a book of its own, so a look ahead changes nothing for the real days.

Text is always set with `textContent`. There are no inline styles or scripts: the content security policy forbids them, so anything dynamic uses classes, attributes, or `element.style.setProperty` from script.

## The guided walk (`ctx.walk`)

`src/ui/walk/`: `stops.js` says where it leads and how long a stop lasts, `strip.js` is the paper with the arrows and the small sheet that leads back, `choice.js` the question before and after, `homeward.js` what is said at the end, `index.js` the player. A stop is a secret, and the player calls the same `force` as `?egg=<id>` does. The one exception is the last, `music-box`: after the vote it flies to the key and calls `ctx.base.wind()`.

```js
ctx.walk.start(level, id?)   .hold()   .next()   .back()   .roam()   .resume()    // level 1 short, 2 medium, 3 full, 4 New Year
ctx.walk.playing   ctx.walk.stop   ctx.walk.shows(id)                             // its strip is there; which secret it shows
ctx.walk.busy                                                                     // that, or it is about to ask: hints and voices wait
ctx.walk.leg                                                                      // another number at every stop, and when a hand takes the globe
```

A secret whose show flies the camera a second time, seconds after it began, has to compare `leg` before it does: the walk may have gone on. The walk moves the hour through `clock.scrubHours`, which may be more than 24, and gives it back when it ends. It asks for its length only when no slip lies open, no ceremony plays and no New Year show is still to be told (`ctx.systems.changeover.due`). What it remembers is `walk` in `ctx.memory`: `{ length, at: 'way' | 'vote' | 'key' | '' }`.

## The vote (`ctx.store`, `shared/ledger.js`)

One person, one ballot. It can be changed until the year turns. Until then neither the globe, nor the server, nor the tools say how the vote stands: only how many have voted. (Whoever has the disk can read the files. The voters are told.) At New Year the count is opened, and one ballot is drawn at random from all of them, each with the same chance, whatever it was cast for.

`shared/ledger.js` holds those rules and is run by the server (rows in CSV files) and by the browser when there is no server (rows in local storage), so both behave alike. `createStore(ctx)` picks `ApiStore` when `/api/health` answers and `LocalStore` when it does not. If the first question got no answer at all, it is asked once more while the frost is still up (`store.meanwhile`), and the gate waits up to seven seconds for that before it starts a globe in the browser. Both offer the same interface:

```js
store.kind                                    // 'api' | 'local'
store.counted                                 // does a vote cast here take part in the draw? false without a server, and for ?guest=
store.session                                 // null | { visitorId, firstName, shareId, hatCheck?, since }
await store.register({ firstName, tz })       // -> { visitor, hatCheck }          signs in and remembers. hatCheck: three words that open the globe on another device
await store.restore(hatCheck)                 // -> { visitor }
await store.guest(firstName)                  // -> { visitor }                      ?guest=: forgotten when the tab closes
await store.me()                              // -> { visitor, ballot, outcome, discoveries }
await store.vote({ use, idea, why })          // -> { ballot }                       casts it, or changes it. idea: only with use 'own'
await store.letterRead()                      // the New Year letter has been opened
await store.claim({ fullName, contact, inside, plaque, answer, shown })              // the winner says where the globe goes, and what should be in it. -> { outcome }
await store.discover(eggId)
await store.link(shareId)                     // this visitor opened that share link
await store.globe(shareId)                    // -> { firstName, since, brandCount, voted }
await store.stats()                           // -> { voterCount, visitorCount, closesAt, closed, results: null | [{ use, votes }], winner: null | { firstName } }
await store.erase()                           // deletes the visitor everywhere, and this browser's memory of them
await store.leave()                           // signs out on this device; the hat check opens the globe again
// visitor { id, firstName, since, shareId, brandCount, friends, friendsVoted }      ballot null | { number, use, idea, why, flag, castAt, changedAt }
// outcome null | { at, drawn, voters, results: [{ use, votes }], you: 'won' | 'voted' | 'missed', winner: null | { firstName }, readAt, claim: null | { question, sentAt, inside, plaque, shown } }
// failures throw StoreError { code, message }: 'invalid-name' 'invalid-use' 'invalid-idea' 'invalid-why' 'closed' 'not-yours' 'wrong-answer' 'invalid-full-name' 'invalid-contact'
//   'invalid-inside' 'invalid-plaque' 'not-found' 'rate-limited' 'offline' 'unauthorized'. Their messages are written to be shown
```

`shared/` holds plain ES modules with no browser or Node APIs: `uses.js` (the choices, and every word about them), `ledger.js`, `draw.js` (how the draw works, in words: the server prints them on the page `/draw`, the interface on a slip), `names.js` (`checkFirstName(raw) -> { ok, value, reason }`), `text.js` (`checkIdea`, `checkWhy`), `care.js` (`screenWords(text) -> '' | 'care' | 'threat'`, `careReply`), `people.js`, `words.js` (hat checks), `config.js`.

`?demo=1` fills the hat with a made-up crowd (`shared/crowd.js`), `?demo=voted` lets the hat go round for somebody else and `?demo=won` for the visitor. `?time=2027-01-01T00:00:00` turns the year.

## Budgets

On a phone in diorama view, every pass counted: under 150 draw calls and 500,000 triangles. Per module: a set piece costs one call at rest and at most two more for moving parts while the camera is near; it has at most 1k triangles at detail 0, 8k at detail 1 (14k for the Dome) and 60k at detail 2 (90k for the Dome). A creature is one call plus one for its shadow, at most 1.2k / 4k / 14k triangles.
Hide moving parts nobody can see. Allocate nothing per frame. Dispose what you create.
