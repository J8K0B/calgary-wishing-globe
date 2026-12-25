import test from 'node:test';
import assert from 'node:assert/strict';
import { RINK } from '../../shape.js';
import { GOAL, Shinny } from './shinny.js';

/** An evening on a machine that draws so many pictures a second. As in uses/hockey.js time comes in small steps, and only the first of a picture means that one was seen. */
function evening(fps, seed = 2004) {
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    lamps = [],
    game = new Shinny(
      random,
      {
        result: (kind, team, i, asked) => kind === 'goal' && lamps.push({ team, asked }),
        // what the board does, once everybody has had a good look
        drop() {
          if (!game.told) return;
          game.told = false;
          game.score = [2, 2];
        },
      },
      { goals: 0, score: [2, 2] },
    ),
    n = Math.ceil(1 / fps / 0.05);
  return {
    game,
    lamps,
    random,
    picture() {
      for (let i = 0; i < n; i++) game.step(1 / fps / n, !i);
    },
  };
}

test('June 5, 2004: however slow the machine, one sees the puck behind the line, then the lamp goes on, and later it is two all again', () => {
  for (const fps of [60, 20, 6, 2, 1]) {
    const { game, lamps, random, picture } = evening(fps);
    for (let round = 1; round <= 8; round++) {
      for (let i = fps * (4 + 9 * random()); i > 0 || game.phase === 'goal'; i--) picture();
      assert.deepEqual(game.score, [2, 2], 'nobody has asked for this goal');
      assert.ok(game.tell());
      let seen = 0,
        time = 0;
      for (; lamps.length < round; time += 1 / fps) {
        assert.ok(time < 14, `${fps} pictures a second: the lamp does not go on`);
        picture();
        if (game.tale && game.puck.z < -GOAL - 0.02) seen++;
      }
      assert.ok(seen >= 3, `${fps} pictures a second: only ${seen} with the puck behind the line`);
      assert.deepEqual(lamps.at(-1), { team: 0, asked: true });
      assert.deepEqual(game.score, [3, 2]);
      for (time = 0; game.told; time += 1 / fps) {
        assert.ok(time < 40, 'and nobody plays on');
        picture();
      }
      assert.deepEqual(game.score, [2, 2]);
    }
  }
});

test('ten minutes of hockey: they stay on the ice, find their benches and come out again', () => {
  const { game, picture } = evening(30);
  let shots = 0;
  game.on.shot = () => shots++;
  for (let i = 0; i < 600 * 30; i++) {
    if (i % 6000 === 5999) game.pause();
    if (game.phase === 'break' && game.empty) game.resume();
    picture();
    for (const p of game.p) {
      assert.ok(Number.isFinite(p.x + p.z + p.h));
      if (p.in >= 1) assert.ok(Math.abs(p.x) <= RINK.x && Math.abs(p.z) <= RINK.z, `number ${p.i} has left the rink`);
    }
  }
  assert.ok(shots > 40, `${shots} shots`);
});
