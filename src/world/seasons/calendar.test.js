import test from 'node:test';
import assert from 'node:assert/strict';
import { due } from './calendar.js';

const id = (year, month, day) => due({ year, month, day })?.id ?? '';

test('the Stampede keeps its own dates', () => {
  for (const [y, d] of [
    [2022, 8],
    [2023, 7],
    [2024, 5],
    [2025, 4],
    [2026, 3],
  ]) {
    // prettier-ignore
    assert.equal(id(y, 7, d), 'stampede', `${y}`);
    assert.equal(id(y, 7, d + 9), 'stampede', `${y}`);
    assert.notEqual(id(y, 7, d - 1), 'stampede', `${y}`);
    assert.notEqual(id(y, 7, d + 10), 'stampede', `${y}`);
  }
});
test('the lights hang over the turn of the year', () => {
  for (const [y, m, d] of [[2026, 12, 25], [2026, 12, 31], [2027, 1, 1], [2027, 1, 6]]) assert.equal(id(y, m, d), 'lights'); // prettier-ignore
  assert.equal(id(2027, 1, 7), '');
});
test('neighbours meet on the third Saturday in June', () => {
  assert.equal(id(2027, 6, 19), 'neighbours');
  assert.equal(id(2027, 6, 20), '');
  assert.equal(id(2027, 6, 13), '');
});
test('one day in September is orange', () => {
  assert.equal(id(2027, 9, 29), 'larches');
  assert.equal(id(2027, 9, 30), 'orange');
  assert.equal(id(2027, 10, 1), 'larches');
});
