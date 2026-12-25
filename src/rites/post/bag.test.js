import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bag } from './bag.js';

const open = () => {},
  ids = (list) => list.map((q) => q.id);

test('letters come before postcards, and otherwise first come, first served', () => {
  const b = new Bag();
  assert.equal(b.put({ id: 'chinook', kind: 'postcard', open }), true);
  assert.equal(b.put({ id: 'look-west', kind: 'postcard', open }), true);
  assert.equal(b.put({ id: 'draw', kind: 'letter', open }), true);
  assert.deepEqual(ids(b.waiting), ['draw', 'chinook', 'look-west']);
  assert.equal(b.shift().id, 'draw');
  assert.deepEqual(ids(b.waiting), ['chinook', 'look-west']);
});

test('the same letter may be handed over on every visit and is brought once', () => {
  const b = new Bag(),
    draw = (o) => b.put({ id: 'draw', kind: 'letter', title: 'About the hat', open, ...o });
  assert.equal(draw(), true);
  assert.equal(draw({ title: 'About the hat, again' }), false);
  assert.deepEqual([b.waiting.length, b.waiting[0].title], [1, 'About the hat, again']);
  // read on another device meanwhile
  assert.equal(draw({ read: true }), false);
  assert.deepEqual([ids(b.waiting), ids(b.kept)], [[], ['draw']]);
  assert.equal(draw({ read: true }), false);
  assert.deepEqual(ids(b.kept), ['draw']);
});

test('a letter that was read before goes straight into the mailbox', () => {
  const b = new Bag();
  assert.equal(b.put({ id: 'draw', kind: 'letter', open, read: true }), false);
  assert.equal(b.waiting.length, 0);
  assert.equal(b.kept[0].open, open);
  assert.ok(!('read' in b.kept[0]));
});

test('when the hat goes round once more the same letter has something new to say, and is brought again', () => {
  const b = new Bag();
  b.put({ id: 'draw', kind: 'letter', open });
  b.keep(b.shift());
  assert.equal(b.put({ id: 'draw', kind: 'letter', open }), true);
  assert.deepEqual([ids(b.waiting), ids(b.kept)], [['draw'], []]);
});

test('what was read last lies on top, and nothing lies there twice', () => {
  const b = new Bag();
  for (const id of ['a', 'b', 'c']) b.keep({ id });
  b.keep({ id: 'a', title: 'again' });
  assert.deepEqual(ids(b.kept), ['c', 'b', 'a']);
  assert.equal(b.kept[2].title, 'again');
  b.drop('b');
  assert.deepEqual(ids(b.kept), ['c', 'a']);
  assert.equal(b.put(null), false);
  assert.equal(b.put({ kind: 'letter' }), false);
});
