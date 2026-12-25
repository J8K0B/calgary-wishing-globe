import { extend } from '../../core/services.js';
import { CONFLUENCE, POPLARS, WATER } from '../../core/layout.js';
import { Sound } from '../../audio/sound.js';

// ctx.audio: everything that can be heard. All of it is computed (src/audio/), nothing is downloaded.
//   play(name, { at, gain = 1, rate = 1, delay = 0, caption })     at: world position; without it the sound is in the visitor's hands. caption: '' or ' ' for none
//   play('musicbox.phrase', { at, phrase: 'motto' })               a, b, echo, climb, end, motto (the first three notes); see src/audio/tune.js
//   loop(name, { at, gain }) -> { set({ at, gain }), stop(seconds) }     may be asked for before there is any sound
//   duck(seconds)     prepare(...names): have rare sounds made before they are needed     setMuted(on), unlock()
// Names, levels and captions: src/audio/table.js. Checks that need no ears: tools/sound/check.mjs and stage.mjs, both part of npm test; tools/sound/listen.js renders whole scenes to be looked at.
// The wind and the hush of the snow start by themselves, and so do a train bell, the ice and an owl, far away and rarely.
const PACE = 1 / 15; // the ear is moved this often; the audio clock smooths the steps

export default {
  id: 'audio',
  order: 40,
  init(ctx) {
    const { bus, memory, clock } = ctx,
      still = !!ctx.flags.still;
    const sound = new Sound({
      muted: !!memory.get('muted', false),
      say: (text) => ctx.say(text, { kind: 'sound' }),
      changed: (muted) => bus.emit('sound', { muted }),
      calm: () => ctx.calm,
    });
    extend(ctx.audio, {
      get ready() {
        return sound.ready;
      },
      get muted() {
        return sound.muted;
      },
      play: (name, o) => sound.play(name, o),
      loop: (name, o) => sound.loop(name, o),
      unlock: () => sound.unlock(),
      duck: (s) => sound.duck(s),
      prepare: (...names) => sound.prepare(...names),
      setMuted(on) {
        memory.set('muted', !!on);
        sound.setMuted(on);
      },
    });

    // ---- the first touch, and every later one: phones take the sound away after a call and only give it back to a finger
    const wake = () => sound.unlock(),
      hands = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'],
      how = { capture: true, passive: true };
    if (!still) for (const e of hands) addEventListener(e, wake, how);
    const see = () => sound.hide(document.hidden);
    document.addEventListener('visibilitychange', see);
    const off = [bus.on('crossing', () => sound.play('pop', { gain: 0.3, rate: 0.42, caption: '' }))]; // the surface closes behind one's ears

    // ---- what the night is made of just now
    const [owl] = POPLARS,
      w = {
        wind: 0,
        side: 0,
        pushX: 0,
        pushZ: 0,
        falling: 0,
        stir: 0,
        night: 0,
        quiet: true,
        toMidnight: 99,
        out: 1,
        river: { ...CONFLUENCE, rx: 3.4, rz: 0.9, y: WATER },
        owl: [owl.x, -1.6, owl.z],
        sing: (x, z) => ctx.river?.sing?.(x, z, 0.45),
      };
    let rest = 0,
      ready108 = false;
    return {
      sound,
      update(dt) {
        if ((rest -= dt) > 0) return;
        rest = PACE;
        const wind = ctx.u.uWind.value,
          { water } = ctx.shaker;
        w.wind = ctx.wind.strength;
        w.pushX = -wind.x;
        w.pushZ = -wind.z; // one hears where it comes from
        w.falling = ctx.snow.falling || 0;
        w.stir = Math.min(1, Math.max(ctx.shaker.energy || 0, (water?.thick || 0) * 0.6));
        w.night = ctx.sky.night || 0;
        w.quiet = !ctx.entered || !!ctx.ceremony?.busy;
        w.toMidnight = clock.msToChangeover() / 3.6e6;
        if (!ready108 && w.toMidnight > 0 && w.toMidnight < 0.17 && sound.ready) {
          ready108 = true;
          sound.prepare('bell.108', 'bell.temple');
        }
        sound.update(ctx.camera, w);
      },
      dispose() {
        for (const e of hands) removeEventListener(e, wake, how);
        document.removeEventListener('visibilitychange', see);
        for (const f of off) f?.();
        sound.dispose();
      },
    };
  },
};
