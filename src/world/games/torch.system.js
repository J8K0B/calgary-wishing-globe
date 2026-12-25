// In 1988 the torch was on the road for eighty-eight days before it came to Calgary. In the last eighty-eight minutes of the year somebody runs once more, and one
// torch after the other catches along the walk, until all of them lead to the doors of the Dome.
//
//   ctx.systems.torch.lit        how many burn, 0..88
//   ctx.systems.torch.all(s)     all of them within s seconds, from the glass to the doors
//   ctx.systems.torch.relay()    the whole run at once. Resolves when the last one burns
import { Torches } from './torch/show.js';
import { ALL } from './torch/places.js';

export default {
  id: 'torch',
  order: 56,
  init(ctx) {
    if (!ctx.systems.ground?.path) return { lit: 0, all() {}, relay: async () => false };
    const run = new Torches(ctx),
      { rig, path = run.path } = ctx,
      last = run.spots[ALL - 1],
      narrow = () => ctx.camera.aspect < 0.8,
      mid = path.at(5.9, 0, {}); // between two street lamps

    const runner = ctx.touch.add({
      id: 'torch-runner',
      name: 'A runner with a torch',
      meaning: 'One more torch every minute, until eighty-eight of them burn.',
      at: run.at.toArray(),
      r: 0.2,
      order: 38,
      /** While he runs the camera comes along a little late, so it looks a step ahead of him. */
      focus() {
        const [x, y, z] = runner.at,
          k = run.running ? 0.36 : 0;
        return { dist: 1.7, az: 0.32, el: 0.24, front: 0.02, aim: [x + Math.sin(run.h) * k, y, z + Math.cos(run.h) * k] };
      },
      enabled: () => run.seen,
      act() {
        const n = ALL - run.lit;
        run.greet();
        ctx.audio.play('whoop', { at: runner.at, gain: 0.3 });
        if (!run.busy)
          ctx.say(n > 1 ? `${n} to go. One every minute.` : n ? 'One to go.' : 'All eighty-eight are burning.', {
            who: 'runner',
            seconds: 3.2,
            fresh: 4,
          });
      },
    });
    ctx.touch.add({
      id: 'torches',
      name: 'Eighty-eight torches',
      get meaning() {
        return run.lit
          ? 'One for every day the torch was on the road in 1988.'
          : 'Somebody will come tonight and light them, one every minute until midnight.';
      },
      at: [last.x, last.y + 0.25, last.z],
      r: 0.16,
      order: 39,
      focus: () => ({ dist: 3.4, az: 0.4, el: 0.26, aim: [mid.x, last.y + 0.2, mid.z] }),
      enabled: () => run.up > 0.9,
      act() {
        ctx.audio.play('torch', { at: [last.x, last.y + 0.3, last.z], gain: run.lit ? 0.3 : 0.1 });
      },
    });

    // One sees him come, along the walk, and then the camera runs with him. Before the doors it stays back, so that all of them can be seen
    let along = false;
    run.on = (what) => {
      if (what === 'by' && along) void rig.focusOn(runner);
      if (what === 'doors' && along)
        void rig.flyTo({
          ...(narrow() ? { at: [1.75, last.y + 0.1, 3.7], dist: 11 } : { at: [3.1, last.y + 0.75, 3.35], dist: 8.2 }), // he has to be in the picture
          az: 0.36,
          el: 0.3,
          seconds: 4.2,
          r: 0.2,
        });
      if (what !== 'last') return;
      const at = [last.x, last.y + 0.4, last.z];
      ctx.audio.play('crowd.cheer', { at, gain: 0.6, caption: 'People cheer all along the walk' });
      if (!document.hidden) ctx.discover('eighty-eight', { at });
    };
    let playing = null;
    const play = async () => {
      const { leg } = ctx.walk;
      ctx.ceremony.begin('eighty-eight', 45);
      run.build();
      const { x, z } = path.at(1.35, 0, {});
      runner.at.splice(0, 3, x, ctx.terrain.heightAt(x, z) + 0.26, z);
      const night = Math.max(ctx.sky.night ?? 0, ctx.u.uLamp.value) < 0.8 ? ctx.sky.borrow?.(22.6, 3.2) : null;
      ctx.say('Eighty-eight torches. Better run.', { who: 'narrator', seconds: 3.4, fresh: 3 });
      along = (await rig.flyTo({ at: runner.at, dist: 2.5, az: -1.2, el: 0.15, seconds: 2.6, r: 0.1 })) !== false;
      if (ctx.walk.leg === leg) await run.relay();
      along = false;
      ctx.ceremony.end('eighty-eight');
      night?.back && setTimeout(() => night.back(9), 40e3);
    };
    ctx.eggs.define('eighty-eight', () => (playing ??= play().finally(() => (playing = null))));
    return {
      run,
      get lit() {
        return run.lit;
      },
      all: (seconds) => run.all(seconds),
      relay: () => run.relay(),
      /** Made in idle time on the evening on which they are wanted. */
      ahead() {
        const h = ctx.clock.msToChangeover() / 3.6e6;
        if (h < 24 && h > -9) run.build();
      },
      update(dt, t) {
        run.update(dt, t);
        runner.at[0] = run.at.x;
        runner.at[1] = run.at.y + 0.26;
        runner.at[2] = run.at.z;
      },
      dispose: () => run.dispose(),
    };
  },
};
