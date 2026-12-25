import test from 'node:test';
import assert from 'node:assert/strict';
import { fromWall } from '../../core/clock.js';
import { HINTS, WHO, hint, nightOf, whose } from './nights.js';

// Who is out tonight.      node --test src/rites/rota/nights.test.js
const FIRST = nightOf(fromWall(2026, 12, 1, 21)),
  YEARS = 365 * 12;

test('a night begins at noon in Calgary and lasts until the next one', () => {
  const eve = nightOf(fromWall(2026, 12, 28, 21));
  assert.equal(nightOf(fromWall(2026, 12, 28, 12, 0, 0)), eve);
  assert.equal(nightOf(fromWall(2026, 12, 29, 3)), eve, 'the small hours belong to the evening before');
  assert.equal(nightOf(fromWall(2026, 12, 29, 11, 59, 59)), eve);
  assert.equal(nightOf(fromWall(2026, 12, 28, 11, 59, 59)), eve - 1);
  assert.equal(nightOf(fromWall(2026, 12, 29, 12)), eve + 1);
});

test('all six in turn, and nobody two nights running, for twelve years', () => {
  let last = null;
  const nights = Array.from({ length: YEARS }, (_, i) => whose(FIRST + i));
  nights.forEach((id, i) => {
    assert.ok(WHO.includes(id));
    assert.notEqual(id, last, `night ${i}`);
    last = id;
  });
  for (let i = 0; i + 11 <= YEARS; i++)
    assert.equal(new Set(nights.slice(i, i + 11)).size, 6, `nobody waits longer than eleven nights (${i})`);
  assert.deepEqual(
    nights.slice(0, 60),
    Array.from({ length: 60 }, (_, i) => whose(FIRST + i)),
    'the same for everybody, whenever they ask',
  );
});

test('the evenings that are spoken for', () => {
  for (let y = 2026; y < 2040; y++) {
    const on = (m, d) => whose(nightOf(fromWall(y, m, d, 20)));
    assert.equal(on(12, 24), 'train', `${y}`);
    assert.equal(on(12, 31), 'bears', `${y}`);
    assert.equal(on(2, 13), 'bears', `${y}`);
    assert.equal(on(2, 16), 'hound', `${y}`);
  }
});

test('a hint does not give the name away, and the next one is different', () => {
  for (const id of WHO) {
    assert.equal(HINTS[id].length, 2);
    for (const [who, text] of HINTS[id]) {
      assert.ok(who && text.length < 130);
      assert.doesNotMatch(text, /\bbears?\b|hidy|howdy|hound|roper|balloon|coyote/i);
    }
    assert.notEqual(hint(id, FIRST).text, hint(id, FIRST + 6).text);
  }
  assert.equal(hint(null, 1), null);
});
