import test from 'node:test';
import assert from 'node:assert/strict';
import { Ink } from './ink.js';

/** The atlas without a graphics card: it only notes what it would paint, `again` gets dirty anew each time. */
function atlas(ids, { fontsReady = true, again } = {}) {
  const painted = [];
  return Object.assign(Object.create(Ink.prototype), {
    fontsReady,
    painted,
    dirty: new Set(ids),
    flush(max) {
      for (const id of [...this.dirty].slice(0, max)) {
        this.dirty.delete(id);
        painted.push(id);
        if (id === again) this.dirty.add(id);
      }
    },
  });
}
const signs = Array.from({ length: 43 }, (_, i) => `sign${i}`);

test('every sign is written before the frost melts, with pauses for the page', async () => {
  const ink = atlas(signs);
  let pauses = 0;
  await ink.settle(async () => pauses++);
  assert.deepEqual(ink.painted, signs);
  assert.equal(ink.dirty.size, 0);
  assert.equal(pauses, 6);
});

test('a sign that changes all the time does not keep the door shut', async () => {
  const ink = atlas(signs, { again: 'sign0' });
  await ink.settle(async () => {});
  assert.deepEqual([...new Set(ink.painted)].sort(), [...signs].sort());
  assert.deepEqual([...ink.dirty], ['sign0']);
});

test('without letters there is nothing to wait for', async () => {
  const ink = atlas(signs, { fontsReady: false });
  await ink.settle(() => assert.fail('it must not wait'));
  assert.equal(ink.dirty.size, 43);
});

test('there is room for everything, in whatever order the parts load', () => {
  const sizes = [[640, 576], [416, 576], [640, 256], [480, 316], [512, 288], [512, 184], [448, 208], [640, 128], [384, 204], [384, 176], [256, 256], [256, 256], [640, 96], [640, 96], [416, 128], [512, 128], [64, 512], ...Array(60).fill([192, 72])]; // prettier-ignore
  let seed = 7;
  const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 60; round++) {
    const ink = Object.assign(Object.create(Ink.prototype), {
      size: 2048,
      tall: 2560,
      sky: [{ x: 0, y: 0, w: 2048 }],
      regions: new Map(),
      dirty: new Set(),
    });
    const order = sizes.map((s) => [dice(), s]).sort((a, b) => a[0] - b[0]);
    const got = order.map(([, [w, h]], i) => ink.region(`r${i}`, w, h));
    for (const r of got) {
      assert.ok(r.pw === r.w && r.ph === r.h, 'nobody is kept small');
      assert.ok(r.u0 >= 0 && r.u1 <= 1 && r.v0 >= 0 && r.v1 <= 1);
    }
    for (const [i, a] of got.entries())
      for (const b of got.slice(i + 1))
        assert.ok(a.x + a.pw <= b.x || b.x + b.pw <= a.x || a.y + a.ph <= b.y || b.y + b.ph <= a.y, 'nobody writes over another');
  }
});
