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
