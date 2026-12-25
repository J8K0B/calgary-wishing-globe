import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { Framing } from './framing.js';
import { Lens } from '../world/globe/glass/lens.js';

const eye = (at, to, aspect = 1.6, fov = 24) => {
  const c = new PerspectiveCamera(fov, aspect, 0.1, 100);
  c.position.set(...at);
  c.lookAt(...to);
  c.updateMatrixWorld();
  return c;
};

test('a framed camera shows the same world, cut out differently', () => {
  const cam = eye([3, -5, 19], [0, -6, 0]),
    f = new Framing(),
    p = new Vector3(1.5, -2, 4),
    before = p.clone().project(cam),
    own = cam.projectionMatrix.clone();
  assert.equal(f.set([-0.1, 0.3, 1.1, 1.4], 1440, 900), true);
  f.lend(cam);
  const q = p.clone().project(cam);
  f.giveBack(cam);
  const [x, y] = f.at(before.x / 2 + 0.5, before.y / 2 + 0.5); // where the glass will look for that point
  assert.ok(Math.abs(x - ((q.x / 2 + 0.5) * f.w) / 1440) < 1e-6 && Math.abs(y - ((q.y / 2 + 0.5) * f.h) / 900) < 1e-6);
  assert.ok(Math.abs(q.z - before.z) < 1e-6);
  assert.deepEqual(cam.projectionMatrix, own);
  f.set(null, 1440, 900);
  assert.deepEqual(f.at(0.3, 0.7), [0.3, 0.7]);
});

test('the frame holds everything the glass shows', () => {
  let framed = 0;
  for (const [at, to] of [
    [
      [0, -4.8, 19.2],
      [0, -6.4, 10],
    ],
    [
      [15.9, -8, 0.3],
      [11, -8.6, 0],
    ],
    [
      [-6, -5, -17],
      [0, -7, -9],
    ],
    [
      [0, 12, 20],
      [0, 14, 0],
    ],
    [
      [-20, 3, 4],
      [-9, 1, 12],
    ],
    [
      [-7, 4, 45],
      [0, -1, 0],
    ],
  ])
    for (const aspect of [0.46, 1.6]) {
      const cam = eye(at, to, aspect),
        lens = new Lens(cam),
        box = lens.reach([0, 0, 1, 1]) || [0, 0, 1, 1];
      if (lens.reach([0, 0, 1, 1])) framed++;
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 40; j++) {
          const u = i / 40,
            v = j / 40,
            [x, y] = lens.bend(u, v);
          if (x === u && y === v) continue; // beside the glass
          assert.ok(
            x > box[0] - 0.03 && y > box[1] - 0.03 && x < box[2] + 0.03 && y < box[3] + 0.03,
            `${at} ${aspect}: ${u}, ${v} shows ${x.toFixed(3)}, ${y.toFixed(3)}, the frame is ${box.map((n) => n.toFixed(3))}`,
          );
        }
    }
  assert.ok(framed >= 4, `${framed} views were framed`);
});
