import { ANCHORS } from '../../core/layout.js';
import { damp, smoothstep } from '../../core/random.js';
import { Lens } from '../creatures/lib/puppet.js';
import { Ride } from './rodeo-ride.js';
import { Life } from './rodeo-show.js';
import { Roper } from './roper.js';
import { CHUTE, STAND, BARREL, BOOTH } from './rodeo.js';
import { ROPER } from './rodeo-people.js';

// The infield, alive. Whoever opens the middle chute has to hold on: a finger, the mouse or the space bar, for eight seconds, while the whole globe bucks a little with the horse.
// (rodeo-ride.js: what happens, rodeo-show.js: what one sees. The roper has a system of his own, roper.system.js.)
//
//   ctx.systems.rodeo.start({ auto })     auto: the rider holds on by himself        .life  .ride  .roper
const { sin, cos, PI, max } = Math,
  TAU = PI * 2;
const LINES = [
  'The horse has had a good week. The riders have had a horse.',
  'Next up, whoever opens the middle chute.',
  'Pancakes are on the other side of the marquee. Tell them the horse sent you.',
  'That was the wind. Eight and a half points.',
  'If your hat is gone, look up.',
];

export default {
  id: 'rodeo',
  order: 45,
  init(ctx) {
    const { audio, touch } = ctx,
      ride = new Ride(happens),
      roper = new Roper(),
      life = new Life(ctx, ride, roper),
      at = ANCHORS.rodeo,
      world = (x, y, z) => life.world(x, life.ground(x, z) + y, z, life.middle.clone()).toArray(),
      chute = world(0, 0.2, CHUTE.z),
      stand = world(STAND.x - 0.15, 0.25, STAND.z),
      booth = world(0, BOOTH.floor + 0.2, BOOTH.z),
      lens = new Lens(ctx),
      sharp = [0, 0, 0];
    let mine = 0, //        nobody has taken the camera since
      leg = 0,
      eyes = false, //      the camera came along
      again = false,
      quake = 0,
      iris = 1,
      line = 0;

    // ---- holding on: every pointer that goes down on the picture while the ride is on, and the space bar. The camera does not get to hear of them
    const down = new Set();
    let space = false;
    const riding = () => ride.phase === 'set' || ride.phase === 'ride',
      swallow = (e) => {
        e.stopImmediatePropagation();
        e.preventDefault?.();
      },
      onDown = (e) => {
        if (!riding() || e.target !== ctx.engine.canvas) return;
        down.add(e.pointerId);
        swallow(e);
      },
      onMove = (e) => down.has(e.pointerId) && swallow(e),
      onUp = (e) => {
        if (!down.delete(e.pointerId)) return;
        swallow(e);
      },
      onKey = (e) => {
        if (e.key !== ' ' || !(riding() || space)) return;
        if (/^(input|textarea|select)$/i.test(e.target?.tagName ?? '')) return;
        space = e.type === 'keydown';
        swallow(e);
      },
      onMenu = (e) => riding() && swallow(e), // a long press is what is asked for here
      letGo = () => {
        down.clear();
        space = false;
      };
    const ears = [['pointerdown', onDown], ['pointermove', onMove], ['pointerup', onUp], ['pointercancel', onUp], ['keydown', onKey], ['keyup', onKey], ['contextmenu', onMenu]]; // prettier-ignore
    for (const [n, fn] of ears) addEventListener(n, fn, { capture: true, passive: false });
    addEventListener('blur', letGo);

    async function start({ auto = false, watch = true } = {}) {
      if (riding()) return;
      if (ctx.ceremony.busy) return void ctx.say?.('In a moment. Everybody is looking the other way.', { seconds: 4 });
      if (!ride.ready) {
        if (!again)
          ctx.say?.(
            ride.phase === 'made' ? 'He is still bowing. The horse has asked for a minute.' : 'One moment. He is looking for his hat.',
            { seconds: 4 },
          );
        again = true;
        return;
      }
      again = false;
      leg = ctx.walk.leg;
      audio.prepare('chute', 'crowd.cheer', 'applause', 'whoop', 'klaxon');
      if (watch) {
        // a picture that is higher than wide needs a step back to hold the whole ring
        const back = Math.min(1.5, max(1, 0.95 / ctx.camera.aspect) ** 0.75);
        ctx.rig.flyTo({ at: world(0.08, 0.31, -0.1), dist: 2.4 * back, az: at.h - 0.12 - 0.25 * (back - 1), el: 0.2, seconds: 1.3 });
        mine = ctx.rig.taken;
        eyes = true;
      }
      ride.start({ auto });
      if (!auto)
        ctx.say?.(
          matchMedia('(pointer: coarse)').matches
            ? 'Press and hold. Eight seconds.'
            : 'Press and hold, or hold the space bar. Eight seconds.',
          { seconds: 5, fresh: 3 },
        );
    }
    /** What the ride tells. */
    function happens(what) {
      const there = life.bronc.at.toArray(),
        play = (name, gain, o = {}) => audio.play(name, { at: o.at ?? there, gain, ...o });
      if (what === 'nod') play('horse.nicker', 0.4, { rate: 0.85, caption: '' });
      else if (what === 'gate') {
        play('chute', 0.9, { at: chute, caption: 'The gate flies open' });
        play('bull.snort', 0.7, { delay: 0.1, caption: '' });
        play('crowd.murmur', 0.5, { at: stand, caption: '' });
      } else if (what === 'half') play('whoop', 0.5, { at: stand, caption: 'Somebody whoops' });
      else if (what === 'slip') {
        play('whoosh', 0.35, { rate: 1.2, caption: '' });
        letGo();
      } else if (what === 'land') {
        const [x, z] = ride.rider.to,
          p = world(x, 0.02, z);
        ctx.snow.stamp({ x: p[0], z: p[2], r: 0.1, depth: 1, shape: 'round' });
        ctx.snow.burst({ at: p, power: 0.35, radius: 0.16 });
        ctx.vapour.puff({ at: p, count: 9, size: 0.09, spread: 0.34, color: 'snow', seconds: 1.3, opacity: 0.7 });
        audio.play('snow.slide', { at: p, gain: 0.55, rate: 1.3, caption: 'He lands in soft snow' });
        play('applause', 0.45, { at: stand, delay: 1.6, caption: 'People clap for him' });
        const s = Math.floor(ride.clock * 10) / 10;
        ctx.say?.(
          ride.held
            ? `${s.toFixed(1)} seconds. The snow is soft and the horse is ready when you are.`
            : 'Nobody held on. Press the picture and keep holding, or hold the space bar.',
          { seconds: 6 },
        );
      } else if (what === 'made') {
        letGo();
        life.cheer(6.5);
        life.hats();
        quake = 0;
        play('klaxon', 0.9, { at: booth, caption: 'The horn: eight seconds' });
        play('crowd.cheer', 0.95, { at: stand, delay: 0.15, caption: 'Hats fly' });
        ctx.say?.('Eight seconds. That is all of them.', { seconds: 6 });
        ctx.marquee.say?.(['EIGHT', 'SECONDS'], 12);
        ctx.discover?.('eight-seconds');
      } else if (what === 'ready') {
        if (again) return void start();
        // home again, unless somebody has taken the globe meanwhile
        if (eyes && ctx.rig.taken === mine && leg === ctx.walk.leg) ctx.rig.homeIf(mine);
        eyes = false;
      }
    }

    /** Whoever stands nearest to the middle of the picture, for somebody who is close enough to want to see a face. */
    const v = life.middle.clone();
    function amid() {
      const { view, camera } = ctx;
      if (!view.inside || !life.shown || life.away > 3 || view.dist > 3.4) return null;
      let best = null,
        far = 0.34;
      for (const { at: p } of life.were) {
        v.set(p.x, p.y + 0.3, p.z).project(camera);
        const d = Math.hypot(v.x * 0.8, v.y);
        if (v.z < 1 && d < far) {
          far = d;
          best = p;
        }
      }
      return best;
    }

    const spots = [
      touch.add({
        id: 'chute',
        name: 'The middle chute',
        meaning: 'Open it, then press and hold for eight seconds. The horse will not make it easy.',
        at: chute,
        r: 0.17,
        order: 42,
        focus: { dist: 2.2, az: at.h + 0.06, el: 0.19 },
        act: () => start(),
      }),
      touch.add({
        id: 'clown',
        name: 'The man in the barrel',
        meaning: 'He is braver than he looks, and he looks quite brave for somebody in a barrel.',
        at: world(BARREL[0], 0.24, BARREL[1]),
        r: 0.1,
        order: 42.2,
        focus: { dist: 0.95, az: at.h + 0.2, el: 0.12 },
        act() {
          life.dive();
          audio.play('wood.knock', {
            at: world(BARREL[0], 0.1, BARREL[1]),
            gain: 0.45,
            rate: 0.8,
            caption: 'Somebody ducks into a barrel',
          });
        },
      }),
      touch.add({
        id: 'announcer',
        name: 'The announcer',
        meaning: 'He sees everything from up there and says most of it.',
        at: world(0, BOOTH.floor + 0.24, BOOTH.z),
        r: 0.14,
        order: 42.3,
        focus: { dist: 1.25, az: at.h, el: 0.05 },
        act() {
          ctx.say?.(LINES[line++ % LINES.length], { who: 'announcer', seconds: 6 });
        },
      }),
      touch.add({
        id: 'grandstand',
        name: 'The grandstand',
        meaning: 'Cold knees, warm blankets, good seats.',
        at: stand,
        r: 0.3,
        order: 42.4,
        focus: { dist: 1.4, az: at.h + 2.35, el: 0.22 }, // out of the ring: from outside a light pole stands before their faces
        act() {
          life.cheer(2.6);
          audio.play('crowd.cheer', { at: stand, gain: 0.45, caption: 'The grandstand cheers' });
        },
      }),
      touch.add({
        id: 'roper',
        name: 'The fancy roper',
        meaning: 'Practising since lunch. Every loop begins small and round.',
        at: world(ROPER.at[0], 0.26, ROPER.at[1]),
        r: 0.16,
        order: 42.5,
        focus: { dist: 1.35, az: at.h + ROPER.h, el: 0.1 },
        act() {
          if (!roper.quiet) roper.do(roper.trick === 'skip' ? 'over' : 'skip');
          audio.play('rope', { at: world(ROPER.at[0], 0.3, ROPER.at[1]), gain: 0.5, caption: 'A rope sings in the air' });
        },
      }),
    ];
    ctx.eggs.define('eight-seconds', () => start({ auto: true }));

    return {
      ride,
      life,
      roper,
      start,
      world,
      update(dt, t) {
        ride.step(dt, down.size > 0 || space);
        life.update(dt, t);
        const b = ride.bronc;
        // a phone feels it in the hand
        if (life.thud) {
          if (down.size && !ctx.calm) navigator.vibrate?.(8 * life.thud);
          life.thud = 0;
        }
        // the eye goes with the horse. Else it rests on whoever stands in the middle of the picture
        const out = eyes && ctx.rig.taken === mine && ride.phase !== 'wait',
          who = out ? (b.way === 'in' ? null : life.bronc.at) : amid();
        if (who) {
          const k = lens.k < 0.05 ? 1 : 1 - Math.exp(-6 * dt);
          sharp[0] += (who.x - sharp[0]) * k;
          sharp[1] += (who.y + 0.3 - sharp[1]) * k;
          sharp[2] += (who.z - sharp[2]) * k;
        }
        lens.step(sharp, out ? 0.08 : 0.03, !!who, dt);
        iris = damp(iris, out ? 0.5 : 1, 4, dt);
        if (iris < 0.99) ctx.camera.userData.aperture *= iris;
        // the whole globe bucks with it, gently. Never for those who asked for calm
        const on = eyes && !ctx.calm && b.way === 'buck' && (ride.phase === 'ride' || ride.phase === 'made') ? b.k : 0;
        quake = damp(quake, on, on > quake ? 6 : 3, dt);
        if (quake > 0.002) {
          const a = b.u * TAU,
            w = ctx.wobble;
          w.x += quake * (0.0105 * sin(a + 0.5) + 0.004 * sin(2 * a));
          w.z += quake * 0.0085 * b.twist * smoothstep(0.35, 0.7, b.u - Math.floor(b.u)) * cos(a * 0.5);
          w.y += quake * 0.004 * sin(a * 0.5);
        }
      },
      prepass() {
        life.draw();
      },
      dispose() {
        for (const [n, fn] of ears) removeEventListener(n, fn, { capture: true });
        removeEventListener('blur', letGo);
        for (const s of spots) touch.remove(s);
        lens.dispose();
        life.dispose();
      },
    };
  },
};
