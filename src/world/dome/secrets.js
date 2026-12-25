// What the Dome keeps to itself. Four of the secrets live under its roof, and one of them is the roof.
//
//   under-the-roof   a finger rests on the saddle: the frost goes from there, and it stays clear for a while
//   c-of-red         the wave: whoever it passes wears red, and then everybody holds up a card
//   spring-of-89     a banner in the rafters
//   high-water       a brass marker beside a stair
import { Vector3 } from 'three';
import { DOME, GROUND } from '../../core/layout.js';
import { smoothstep } from '../../core/random.js';
import { Shower } from './shower.js';
import { MARK, Water } from './water.js';
import { BANNER_89, ROOF_R, bannerAt, saddle } from './outline.js';
import { BACK, ROWS, rowAt, seatAt, toDome, toWorld } from './shape.js';

export function secrets(ctx, { crowd, lamps, frame }) {
  const { bus, dome, rig, touch } = ctx,
    open = () => dome.clearness > 0.5,
    waits = [];
  /** Seconds that pass only while the picture moves. */
  const wait = (s) => new Promise((done) => waits.push({ s, done }));
  /** For whoever asks from outside: first the roof has to clear. */
  const enter = async (seconds) => {
    if (dome.clearness < 0.9) await Promise.race([dome.show(dome.home, { seconds, by: 'egg' }), wait(3.5)]);
    if (dome.clearness < 0.9) await Promise.race([dome.clear(1, 1.2), wait(2)]);
  };

  // ---- under the roof -----------------------------------------------------------------------------------------------------------------------
  const onRoof = (hit) => {
    if (!hit) return false;
    const [x, y, z] = toDome([hit.x, hit.y, hit.z]);
    return Math.hypot(x, z) < ROOF_R && Math.abs(y - saddle(x, z)) < 0.25;
  };
  let press = null;
  const reveal = (at) => {
    dome.clear(1, 2.2, { from: at });
    dome.show(dome.home, { seconds: 45, by: 'touch' });
    ctx.discover('under-the-roof', { at });
  };
  const off = [
    bus.on('hold:start', (e) => {
      if (!ctx.view.inside || dome.clearness > 0.02 || (e.touch && e.touch.id !== 'dome') || !onRoof(e.hit)) return;
      press = { t: 0, at: [e.hit.x, e.hit.y, e.hit.z] };
      dome.clear(0.4, 1.1, { from: press.at });
      ctx.audio.play('breath', { at: press.at, gain: 0.6, caption: '' });
    }),
    bus.on('hold:end', () => {
      if (press) dome.clear(0, 0.9);
      press = null;
    }),
  ];
  ctx.eggs.define('under-the-roof', async () => {
    await rig.flyTo({ at: dome.at, dist: 7.6, az: -0.12, el: 0.5, seconds: 2.4 });
    reveal(toWorld([-0.9, saddle(-0.9, 1.3), 1.3]));
  });

  // ---- the C of Red -------------------------------------------------------------------------------------------------------------------------
  let red = false;
  async function cOfRed(from) {
    if (red) return crowd.cheer(0.4);
    red = true;
    const was = crowd.goal;
    crowd.fill(1, 0.9);
    dome.board(['GO FLAMES GO'], 5);
    await crowd.wave({ from, dye: true });
    crowd.cards(1);
    crowd.cheer(0.8);
    lamps.run(0);
    dome.board(['THE', 'C OF RED'], 9);
    ctx.discover('c-of-red', { at: dome.at });
    // from above one sees what it says, unless the visitor is busy
    if ((rig.idle ?? 9) > 2) rig.flyTo({ at: dome.at, dist: 8.4, az: -0.08, el: 1.08, seconds: 2.8 });
    await wait(9);
    crowd.cards(0);
    await wait(3);
    crowd.wear(null);
    crowd.fill(was, 4);
    red = false;
  }
  /** Where in the seats somebody has tapped: the angle, or null. */
  const inSeats = (hit) => {
    if (!hit) return null;
    const [x, y, z] = toDome([hit.x, hit.y, hit.z]),
      r = Math.hypot(x, z),
      a = Math.atan2(x, z);
    if (r < rowAt(0, a).r - 0.02 || r > BACK) return null;
    let i = 0;
    while (i < ROWS - 1 && rowAt(i + 1, a).r <= r) i++;
    return y > rowAt(i, a).y - 0.08 && y < rowAt(i, a).y + 0.26 ? a : null;
  };
  off.push(
    bus.on('tap', ({ hit, touch: t }) => {
      if (t || !open() || ctx.ui?.panel) return;
      const a = inSeats(hit);
      if (a != null) cOfRed(a);
    }),
  );
  const far = Math.PI + 0.262, // between two stairs, opposite the doors
    seat = toWorld(seatAt(3, far)),
    mine = [
      touch.add({
        id: 'seats',
        name: 'The seats',
        meaning: 'Nearly nine hundred in here, and not one of them behind a pillar.',
        at: [seat[0], seat[1] + 0.1, seat[2]],
        r: 0.3,
        order: 43,
        enabled: open,
        focus: { dist: 5.2, az: 0, el: 0.6, clear: 4 },
        act: () => cOfRed(far),
      }),
    ];
  ctx.eggs.define('c-of-red', async () => {
    await enter(40);
    await rig.flyTo({ at: dome.at, dist: 8.4, az: -0.08, el: 0.9, seconds: 2 });
    await cOfRed(far);
  });

  // ---- the spring of 1989 -------------------------------------------------------------------------------------------------------------------
  const flag = toWorld(bannerAt(BANNER_89, 0.5)),
    way = BANNER_89.a + Math.PI + DOME.h; // from the banner toward the ice
  let shower = null;
  function spring() {
    if (shower) return;
    shower = new Shower(ctx, flag);
    ctx.audio.play('paper', { at: flag, gain: 0.8, caption: '' });
    ctx.audio.play('applause', { at: dome.at, gain: 0.7, delay: 0.3 });
    crowd.cheer(0.9);
    dome.board(['STANLEY CUP', '1989'], 9);
    ctx.discover('spring-of-89', { at: flag });
  }
  const banner = touch.add({
    id: 'banner-89',
    name: 'A banner in the rafters',
    meaning: 'It says 1989, and everybody over forty is smiling.',
    at: flag,
    r: 0.2,
    order: 44,
    hidden: true,
    enabled: open,
    focus: { dist: 1.9, az: way, el: -0.32, clear: 1 },
    act: spring,
  });
  mine.push(banner);
  ctx.eggs.define('spring-of-89', async () => {
    await enter(40);
    await rig.focusOn(banner);
    spring();
  });

  // ---- high water ---------------------------------------------------------------------------------------------------------------------------
  const brass = toWorld(MARK.at),
    back = MARK.a + Math.PI + DOME.h; // the way from the marker to the ice
  let water = null,
    tide = null;
  function flood() {
    if (tide) return;
    water ??= new Water(ctx, frame);
    tide = { t: 0, was: crowd.goal, said: 0 };
    crowd.fill(0, 1.2); // nobody was in there
    dome.board(['JUNE 2013', 'ROW 8'], 9);
    ctx.audio.play('drop', { at: brass, gain: 0.9, caption: 'Water rises, as a line of light' });
    ctx.discover('high-water', { at: brass });
    // a few steps back, so that one sees where it comes from and where it stops
    if (ctx.camera.position.distanceTo(new Vector3(...brass)) < 2.6)
      rig.flyTo({
        at: [brass[0] + 0.5 * Math.sin(back), brass[1] - 0.12, brass[2] + 0.5 * Math.cos(back)],
        dist: 3,
        az: back,
        el: 0.42,
        seconds: 2.6,
      });
  }
  const marker = touch.add({
    id: 'high-water',
    name: 'A brass marker',
    meaning: 'It is as high as the river was in June 2013.',
    at: brass,
    r: 0.075,
    order: 45,
    hidden: true,
    enabled: open,
    focus: { dist: 1.5, az: back, el: 0.3, clear: 1 },
    act: flood,
  });
  mine.push(marker);
  ctx.eggs.define('high-water', async () => {
    await enter(40);
    await rig.flyTo({ at: [dome.at[0], GROUND + 0.4, dome.at[2]], dist: 7, az: -0.05, el: 0.62, seconds: 2.4 });
    flood();
  });
  const RISES = 3.8,
    STAYS = 1.8,
    FALLS = 3.2;

  return {
    get busy() {
      return red || !!tide || !!shower;
    },
    update(dt) {
      for (let i = 0; i < waits.length; i++) if ((waits[i].s -= dt) <= 0) waits.splice(i--, 1)[0].done(true);
      if (press && (press.t += dt) > 0.75) {
        const { at } = press;
        press = null;
        reveal(at);
      }
      if (shower && !shower.update(dt)) {
        shower.dispose();
        shower = null;
      }
      if (tide) {
        tide.t += dt * (ctx.calm ? 0.8 : 1);
        const t = tide.t - 1,
          high = smoothstep(0, RISES, t) * (1 - smoothstep(RISES + STAYS, RISES + STAYS + FALLS, t));
        water.set(high, smoothstep(0, 0.8, t) * (1 - smoothstep(RISES + STAYS + FALLS - 0.6, RISES + STAYS + FALLS + 0.4, t)));
        if (t > RISES + STAYS + FALLS + 0.6 && !tide.said) {
          // it dried out, and they all came back
          tide.said = 1;
          dome.board(['BACK BY', 'SEPTEMBER'], 6);
          crowd.fill(Math.max(tide.was, 0.7), 2);
        }
        if (t > RISES + STAYS + FALLS + 3) {
          crowd.cheer(0.7);
          tide = null;
        }
      }
    },
    dispose() {
      for (const f of off) f();
      for (const t of mine) touch.remove(t);
      shower?.dispose();
      water?.dispose();
    },
  };
}
