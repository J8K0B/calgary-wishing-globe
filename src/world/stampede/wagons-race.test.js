import test from 'node:test';
import assert from 'node:assert/strict';
import { FINISH, Race } from './wagons-race.js';

// Discs along a team, and along a rider: [how far behind the noses, or behind the middle of the horse, and how large].
const TEAM = [[0.05, 0.12], [0.2, 0.145], [0.4, 0.145], [0.62, 0.145], [0.8, 0.145], [0.98, 0.12], [1.1, 0.115], [1.25, 0.115], [1.4, 0.105]], // prettier-ignore
  RIDER = [[-0.3, 0.035], [-0.2, 0.06], [-0.05, 0.075], [0.1, 0.07], [0.18, 0.05]]; // prettier-ignore
const p = { x: 0, z: 0 };
const discs = (race) =>
  race.teams.map(({ track, q, i }) => {
    const r = race.riders[i];
    return [
      TEAM.map(([d, w]) => (track.behind(q, d, p), [p.x, p.z, w])),
      RIDER.map(([d, w]) => (r.track.behind(r.q + 0.4, d + 0.4, p), [p.x, p.z, w])),
    ];
  });

test('three races: nobody touches anybody, everybody wins once, and all come home', () => {
  const race = new Race([0, 1, 2], () => 0.4),
    winners = [];
  for (let n = 0; n < 3; n++) {
    winners.push(race.winner);
    race.begin();
    let last, first;
    while (race.phase !== 'wait') {
      last = discs(race);
      race.step(1 / 30);
      assert.ok(race.t < 50, 'they do not find home');
      if (first == null && race.t >= FINISH) first = race.leader.i;
      const all = discs(race).flat();
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++)
          for (const a of all[i])
            for (const b of all[j]) {
              const gap = Math.hypot(a[0] - b[0], a[1] - b[1]) - a[2] - b[2];
              assert.ok(gap > -0.035, `${i} and ${j} touch by ${gap.toFixed(3)} after ${race.t.toFixed(1)} s`);
            }
    }
    assert.equal(first, winners[n]);
    // the new line begins where the old race has ended
    discs(race).forEach((o, i) =>
      o.forEach((l, j) => l.forEach((d, m) => assert.ok(Math.hypot(d[0] - last[i][j][m][0], d[1] - last[i][j][m][1]) < 0.03))),
    );
  }
  assert.deepEqual([...winners].sort(), [0, 1, 2]);
});
